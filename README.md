# Integreat Plakate

Web tool for Integreat customers to download Integreat posters with their own logo. Users pick a poster, upload
their logo, check the preview and download the PDF. Everything runs in the browser with
[pdfme](https://github.com/pdfme/pdfme): uploaded logos are never sent to a server.

Deployed to https://plakate.integreat-app.de by the `plakate` state in
[df-salt](https://github.com/digitalfabrik/df-salt).

## Development

```bash
npm install
npm run dev     # development server
npm run build   # static build in dist/
```

## Adding a poster

1. Put the poster PDF (and optionally a preview image, e.g. a PNG of the first page) into `public/templates/`.
2. Add an entry to `public/templates/templates.json`:

   ```json
   {
     "id": "willkommen-a3",
     "name": "Willkommensplakat A3",
     "description": "Optional short text shown in the gallery",
     "file": "willkommen-a3.pdf",
     "preview": "willkommen-a3.png",
     "logo": { "page": 1, "x": 20, "y": 20, "width": 60, "height": 30 }
   }
   ```

   - `id` is used in the URL (`/#/willkommen-a3`) and as the download file name. Do not change it once published.
   - `label` is optional and names the uploaded image in the UI, e.g. `"QR-Code"`. Defaults to `"Logo"`.
   - `logo` is the box for the logo in **millimeters from the top left corner** of the page. `page` is optional and
     defaults to 1. The logo is scaled to fit into the box while keeping its aspect ratio, and centered.

3. Check the result with `npm run dev` and push to `main`. Renovate then opens a pull request in df-salt; the server
   deploys it the night after it is merged.

Logos can be PNG, JPEG, SVG or WebP. They are converted to PNG with at most 3000 px on the longest edge.
