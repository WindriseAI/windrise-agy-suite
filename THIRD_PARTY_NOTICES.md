# Third-Party Notices & Open-Source Attributions

**Windrise AGY Suite** (`WindriseAI/windrise-agy-suite`) is licensed under the MIT License (`Copyright (c) 2026 Windrise AI`).

## 1. Derivative Architecture Attributions

The core orchestration framework, local control-center architecture, and bundled offline document-preview architecture in Windrise AGY Suite are derived from and respectfully acknowledge the following MIT-licensed open-source projects:

| Project | Upstream Repository | License |
| :--- | :--- | :--- |
| **AGY Boost Kit** (Core Orchestration & Local Control Center) | https://github.com/stellisle-app/agy-boost-kit | MIT |
| **AGY Doc Lens** (Offline Word/PDF Sidecar Viewer Architecture) | https://github.com/stellisle-app/agy-doc-lens | MIT |

## 2. Curated Upstream Components (17 MIT Projects)

Except for the bundled offline `windrise-doc-lens` module inside `packages/doc-lens/`, Windrise AGY Suite installs and manages the following curated open-source components directly from their upstream GitHub repositories and Releases. Each project remains licensed under its respective MIT License.

| # | Component ID | Category | Upstream Repository | License |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `agy-fast` | `core` | https://github.com/INK-Q/agy-fast | MIT |
| 2 | `agy-memory` | `core` | https://github.com/maxLWS/agy-memory | MIT |
| 3 | `context-mode` | `core` | https://github.com/Domush/antigravity-plugin-context-mode | MIT |
| 4 | `windrise-doc-lens` | `sidecar` | https://github.com/WindriseAI/windrise-agy-suite (derived from `stellisle-app/agy-doc-lens`) | MIT |
| 5 | `agy-vitals` | `telemetry` | https://github.com/2fa0/agy-vitals | MIT |
| 6 | `context-intelligence` | `telemetry` | https://github.com/souhhcong/antigravity-context-intelligence | MIT |
| 7 | `agy-capsule` | `telemetry` | https://github.com/Lumidarin/agy-capsule | MIT |
| 8 | `agy-powertools` | `appearance` | https://github.com/WhiteBr1ck/agy-powertools | MIT |
| 9 | `codex-theme` | `appearance` | https://github.com/nkjDSLcvanv/antigravity-codex-theme | MIT |
| 10 | `sidecar-studio` | `sidecar` | https://github.com/burnerous/antigravity-sidecar-studio | MIT |
| 11 | `agy-pin-projects` | `sidecar` | https://github.com/biTQ-m/agy-pin-projects | MIT |
| 12 | `agy-postman` | `sidecar` | https://github.com/biTQ-m/agy-postman | MIT |
| 13 | `finder-explorer` | `sidecar` | https://github.com/jinxingtaire/finder-explorer | MIT |
| 14 | `action-launchpad` | `sidecar` | https://github.com/404kidwiz/antigravity-action-launchpad | MIT |
| 15 | `superpowers` | `workflow` | https://github.com/roundpilot/superpowers-antigravity | MIT |
| 16 | `humanizer` | `workflow` | https://github.com/blader/humanizer | MIT |
| 17 | `everything-antigravity` | `security` | https://github.com/purvanshbhatt/everything-antigravity | MIT |

## 3. Bundled Offline Frontend Libraries (`packages/doc-lens/sidecars/viewer/vendor/`)

To enable 100% offline PDF and Word rendering inside `Windrise Doc Lens`, the following open-source frontend libraries are bundled under `packages/doc-lens/sidecars/viewer/vendor/`:

| Library | Purpose | Upstream Project | License |
| :--- | :--- | :--- | :--- |
| `pdfjs-dist` (+ `cmaps/`) | Offline PDF rendering & CJK character maps | https://github.com/mozilla/pdf.js | Apache-2.0 |
| `docx-preview` | Offline `.docx` layout rendering | https://github.com/VolodymyrBaydalka/docxjs | MIT |
| `jszip` | In-browser ZIP/OOXML unpacking for `.docx` | https://github.com/Stuk/jszip | MIT |
| `dompurify` | HTML sanitization for rendered documents | https://github.com/cure53/DOMPurify | Apache-2.0 / MPL-2.0 |

## 4. License Texts

### MIT License

```text
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### Apache License 2.0

Components licensed under the Apache License, Version 2.0 (`pdfjs-dist`, `dompurify`) are distributed under the terms of the Apache License 2.0: https://www.apache.org/licenses/LICENSE-2.0.
