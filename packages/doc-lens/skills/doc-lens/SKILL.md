---
name: doc-lens
description: Open and preview Word (.docx, .doc) and PDF (.pdf) documents offline inside Antigravity's Windrise Doc Lens sidecar viewer using deep links. Use when the user asks to preview, inspect, or open a Word or PDF file.
---

# Windrise Doc Lens (Offline Word & PDF Viewer)

`windrise-doc-lens` provides a 100% offline Word (`.docx` / `.doc`) and `.pdf` viewer in Antigravity's auxiliary sidecar pane (`SIDECAR_UI_ENTRYPOINT_AUX_PANE`).

## Deep-Link Format

- Open the panel:
  `[Open Windrise Doc Lens](sidecar://windrise-doc-lens/viewer/)`
- Open a specific `.docx`, `.doc`, or `.pdf` file:
  `[Preview <filename> in Windrise Doc Lens](sidecar://windrise-doc-lens/viewer/?file=<encodedPath>)`

Use forward slashes `/` (e.g. `D:/work/report.docx`) and percent-encode spaces, parentheses, `#`, and non-ASCII characters when building `<encodedPath>`.
