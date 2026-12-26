# Third-Party Notices — Windrise Doc Lens

`windrise-doc-lens` (part of **Windrise AGY Suite**) builds upon open-source Sidecar viewer architecture and bundles prebuilt offline browser libraries inside `sidecars/viewer/vendor/` so Word and PDF previews run 100% offline with zero external CDN access or `npm install` at runtime.

## 1. Upstream Open-Source Attribution

- **agy-doc-lens** — https://github.com/stellisle-app/agy-doc-lens
  - License: MIT License
  - Attribution: Original offline Word/PDF Sidecar viewer foundation adapted, hardened, and re-engineered for Windrise AGY Suite.

## 2. Bundled Offline Browser Libraries (`sidecars/viewer/vendor/`)

1. **PDF.js (`pdfjs-dist` v3.11.174)**
   - Repository: https://github.com/mozilla/pdf.js
   - License: Apache-2.0 (`pdf.min.js`, `pdf.worker.min.js`, `pdf_viewer.css`, `cmaps/*.bcmap`, `cmaps/LICENSE`)

2. **docx-preview (`docx-preview` v0.4.1)**
   - Repository: https://github.com/VolodymyrBaydalka/docxjs
   - License: Apache-2.0 (`docx-preview.min.js`)

3. **JSZip (`jszip` v3.10.2)**
   - Repository: https://github.com/Stuk/jszip
   - License: MIT (dual-licensed `MIT OR GPL-3.0-or-later`; `jszip.min.js`)

4. **DOMPurify (`dompurify` v3.4.18)**
   - Repository: https://github.com/cure53/DOMPurify
   - License: Apache-2.0 (dual-licensed `MPL-2.0 OR Apache-2.0`; `purify.min.js`)
