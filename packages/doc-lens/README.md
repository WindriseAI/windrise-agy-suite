# Windrise Doc Lens (`windrise-doc-lens`)

[中文文档](./README.zh-CN.md) | [Third-Party Notices](./THIRD_PARTY_NOTICES.md)

**100% offline cross-platform (`macOS` / `Windows` / `Linux`) Word (`.docx` / `.doc`) and `.pdf` preview Sidecar plugin bundled with [Windrise AGY Suite](https://github.com/WindriseAI/windrise-agy-suite).**

Google Antigravity does not natively preview Word or PDF files inside its built-in editor pane. **Windrise Doc Lens** provides a crisp light-workbench Sidecar viewer (`Windrise Doc Lens`) that renders documents completely offline alongside your active conversation and responds to clickable `sidecar://windrise-doc-lens/viewer/?file=<encodedPath>` deep links.

## Key Capabilities

- **100% Offline High-Fidelity Rendering**: Pre-bundles `pdfjs-dist` v3.11.174 (including all 168+ CJK `cmaps/` character maps), `docx-preview` v0.4.1, `jszip` v3.10.2, and `dompurify` v3.4.18 inside `sidecars/viewer/vendor/`. Zero `npm install`, zero CDN calls, and zero local Office installation required for `.pdf` and `.docx`.
- **Legacy `.doc` Support**: Converts binary `.doc` via built-in `textutil` on macOS (with HTML sanitization), or headless LibreOffice (`soffice`) / 1-click default system app fallback on Windows and Linux.
- **Complete Reading & AI Collaboration Controls**: Outline/TOC drawer, page navigation, zoom (`Fit Width`, `75%`–`200%`), full-text PDF search, deep-link copy, and **Quote to AI** (`/_sidecar/send-message` & Sidecar bridge).
- **Workspace Auto-Scan & 2-Second Hot Reload**: Automatically discovers `.docx`, `.doc`, and `.pdf` documents in active workspaces and `.gemini/antigravity/brain` artifacts, refreshes within ~2 seconds on save, and supports local file drag-and-drop.
- **Strict Path & `.gemini` Isolation + Token Approval**: `GET` endpoints strictly confine reads to active workspace roots and Antigravity `brain`/`scratch` directories (blocking sensitive `.gemini` config/state paths and external files). External paths require explicit user confirmation backed by a per-file cryptographic token on `POST /api/approve-external`.
- **Compact Always-On Agent Rule**: Ships `rules/AGENTS.md` (`<= 600` bytes) and `skills/doc-lens/SKILL.md` using `sidecar://windrise-doc-lens/viewer/?file=<encodedPath>`.

## Installation

### Via Windrise AGY Suite (Recommended — Zero Network Required)

```bash
windrise-agy install --profile custom --only windrise-doc-lens
```

### Standalone Module Install

```bash
node ./scripts/install.mjs install
```

## Verification

```bash
node --test
```

## License

MIT License — Copyright (c) 2026 Windrise AI. See [LICENSE](./LICENSE) and [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
