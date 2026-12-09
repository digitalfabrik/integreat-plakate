import type { Template } from '@pdfme/common'
import { generate } from '@pdfme/generator'
import { image } from '@pdfme/schemas'
import { Form } from '@pdfme/ui'
import './style.css'

// All coordinates are in millimeters from the top left corner of the page, as used by pdfme
type PosterConfig = {
  id: string
  name: string
  description?: string
  file: string
  preview?: string
  // What the uploaded image is called in the UI, e.g. "QR-Code"
  label?: string
  logo: { page?: number; x: number; y: number; width: number; height: number }
}

const TEMPLATE_DIR = `${import.meta.env.BASE_URL}templates/`
const LOGO_FIELD = 'logo'
// Logos are re-encoded as PNG with at most this many pixels on the longest edge, which is enough for print
const MAX_LOGO_EDGE_PX = 3000

const app = document.querySelector<HTMLElement>('#app')!
let form: Form | null = null

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] => {
  const element = Object.assign(document.createElement(tag), props)
  element.append(...children)
  return element
}

const loadPosters = async (): Promise<PosterConfig[]> => {
  const response = await fetch(`${TEMPLATE_DIR}templates.json`, { cache: 'no-cache' })
  if (!response.ok) {
    throw new Error(`Vorlagen konnten nicht geladen werden (${response.status})`)
  }
  return response.json()
}

const buildTemplate = async (poster: PosterConfig): Promise<Template> => {
  const response = await fetch(`${TEMPLATE_DIR}${poster.file}`)
  if (!response.ok) {
    throw new Error(`Plakat konnte nicht geladen werden (${response.status})`)
  }
  const basePdf = await response.arrayBuffer()
  const { page = 1, x, y, width, height } = poster.logo
  const schemas: Template['schemas'] = Array.from({ length: page }, () => [])
  schemas[page - 1] = [{ name: LOGO_FIELD, type: 'image', position: { x, y }, width, height }]
  return { basePdf, schemas }
}

// Draws the uploaded file on a canvas, which accepts every format the browser can display (including SVG and WebP)
// and strips metadata. pdfme only supports PNG and JPEG.
const normalizeLogo = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const naturalWidth = img.naturalWidth || MAX_LOGO_EDGE_PX
      const naturalHeight = img.naturalHeight || MAX_LOGO_EDGE_PX
      // Vector graphics are rasterized at full resolution, raster graphics are only scaled down
      const isVector = file.type === 'image/svg+xml'
      const scale = isVector
        ? MAX_LOGO_EDGE_PX / Math.max(naturalWidth, naturalHeight)
        : Math.min(1, MAX_LOGO_EDGE_PX / Math.max(naturalWidth, naturalHeight))
      const canvas = el('canvas', {
        width: Math.round(naturalWidth * scale),
        height: Math.round(naturalHeight * scale),
      })
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
      resolve(canvas.toDataURL('image/png'))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Die Datei konnte nicht als Bild gelesen werden.'))
    }
    img.src = url
  })

const showError = (target: HTMLElement, error: unknown) => {
  target.replaceChildren(el('p', { className: 'error' }, error instanceof Error ? error.message : String(error)))
}

const renderGallery = (posters: PosterConfig[]) => {
  if (posters.length === 0) {
    app.replaceChildren(el('p', {}, 'Es sind noch keine Plakate verfügbar.'))
    return
  }
  const cards = posters.map(poster =>
    el(
      'li',
      {},
      el(
        'a',
        { className: 'card', href: `#/${encodeURIComponent(poster.id)}` },
        poster.preview
          ? el('img', { src: `${TEMPLATE_DIR}${poster.preview}`, alt: '', loading: 'lazy' })
          : el('div', { className: 'card-placeholder' }, 'PDF'),
        el('h2', {}, poster.name),
        ...(poster.description ? [el('p', {}, poster.description)] : []),
      ),
    ),
  )
  app.replaceChildren(
    el('h1', {}, '1. Plakat auswählen'),
    el('p', {}, 'Wählen Sie ein Plakat aus. Im nächsten Schritt fügen Sie Ihr Logo oder Ihren QR-Code ein.'),
    el('ul', { className: 'gallery' }, ...cards),
  )
}

const renderEditor = async (poster: PosterConfig) => {
  const preview = el('div', { className: 'preview' }, el('p', {}, 'Plakat wird geladen …'))
  const status = el('p', { className: 'status', role: 'status' })
  const fileInput = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/svg+xml,image/webp', id: 'logo' })
  const downloadButton = el('button', { type: 'button', disabled: true }, 'PDF herunterladen')

  const label = poster.label ?? 'Logo'

  app.replaceChildren(
    el('p', {}, el('a', { href: '#/' }, '← Anderes Plakat auswählen')),
    el('h1', {}, `2. ${label} einfügen: ${poster.name}`),
    el(
      'div',
      { className: 'controls' },
      el('label', { htmlFor: 'logo' }, `${label} (PNG, JPG oder SVG)`),
      fileInput,
      downloadButton,
      status,
    ),
    preview,
  )

  let template: Template
  try {
    template = await buildTemplate(poster)
  } catch (error) {
    showError(preview, error)
    return
  }
  preview.replaceChildren()
  form = new Form({
    domContainer: preview,
    template,
    inputs: [{ [LOGO_FIELD]: '' }],
    plugins: { image },
    options: { lang: 'de' },
  })
  // The logo can also be uploaded or removed directly in the preview
  form.onChangeInput(({ value }) => {
    downloadButton.disabled = !value
  })

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0]
    if (!file || !form) {
      return
    }
    status.textContent = 'Bild wird verarbeitet …'
    try {
      form.setInputs([{ [LOGO_FIELD]: await normalizeLogo(file) }])
      downloadButton.disabled = false
      status.textContent = 'Prüfen Sie die Vorschau und laden Sie dann das PDF herunter.'
    } catch (error) {
      downloadButton.disabled = true
      status.textContent = error instanceof Error ? error.message : String(error)
    }
  })

  downloadButton.addEventListener('click', async () => {
    if (!form) {
      return
    }
    downloadButton.disabled = true
    status.textContent = 'PDF wird erstellt …'
    try {
      const pdf = await generate({ template, inputs: form.getInputs(), plugins: { image } })
      const url = URL.createObjectURL(new Blob([pdf.slice().buffer], { type: 'application/pdf' }))
      el('a', { href: url, download: `${poster.id}.pdf` }).click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
      status.textContent = 'Das PDF wurde heruntergeladen.'
    } catch (error) {
      status.textContent = `Das PDF konnte nicht erstellt werden: ${error instanceof Error ? error.message : error}`
    } finally {
      downloadButton.disabled = false
    }
  })
}

const route = async () => {
  form?.destroy()
  form = null
  let posters: PosterConfig[]
  try {
    posters = await loadPosters()
  } catch (error) {
    showError(app, error)
    return
  }
  const id = decodeURIComponent(window.location.hash.replace(/^#\/?/, ''))
  const poster = posters.find(p => p.id === id)
  if (poster) {
    await renderEditor(poster)
  } else {
    renderGallery(posters)
  }
  window.scrollTo(0, 0)
}

window.addEventListener('hashchange', route)
route()
