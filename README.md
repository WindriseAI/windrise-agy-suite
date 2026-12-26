<div align="center">
  <img src="assets/logo.svg" alt="Windrise AGY Suite" width="72" height="72" />
  <h1>Windrise AGY Suite</h1>
  <p>Zero-dependency Node.js CLI + Local Web Control Center + 17 Curated MIT Components + 100% Offline Word/PDF Preview for Antigravity</p>
  <p>
    <a href="README.zh-CN.md">简体中文</a> ·
    <a href="#17-curated-components">17 Components</a> ·
    <a href="#quick-start">Quick Start</a> ·
    <a href="#cli-reference">CLI Reference</a> ·
    <a href="THIRD_PARTY_NOTICES.md">Third-Party Notices</a>
  </p>
</div>

**Windrise AGY Suite** is a zero-dependency local orchestration and operations toolkit (`Node.js >= 20.0.0`) for Antigravity. It installs, updates, audits, snapshots, and manages 17 curated MIT-licensed productivity components while bundling a 100% offline Word/PDF viewer plugin (**Windrise Doc Lens**) directly in the repository.

## Key Capabilities

- **Zero Runtime Dependencies**: Pure Node.js ESM + light-mode local Web Control Center bound strictly to `127.0.0.1` with CSRF token authentication and zero CDN assets.
- **17 Curated MIT Components**: Organized across 6 categories (`core`, `telemetry`, `sidecar`, `appearance`, `workflow`, `security`), including 5 newly integrated MIT repositories (`context-mode`, `context-intelligence`, `agy-capsule`, `agy-powertools`, `everything-antigravity`).
- **Bundled 100% Offline Document Viewer (`Windrise Doc Lens`)**: Shipped inside `packages/doc-lens/` with bundled `pdfjs-dist` (plus CJK `cmaps/`), `docx-preview`, `jszip`, and `dompurify`. Opens `.pdf`, `.docx`, and legacy `.doc` files completely offline via `sidecar://windrise-doc-lens/viewer/?file=<encodedPath>`.
- **20K Rule Token Budget & Automatic Conflict Guard**: Calculates rule/context footprint before installation and automatically mitigates overlapping modules.
- **Snapshots & One-Click Rollback**: Persists state and snapshots under `~/.gemini/windrise-agy/` (with read-only detection of legacy `~/.gemini/agy-boost/` state while writing exclusively to the new directory).
- **China Mirror Acceleration & Git-Free ZIP Fallback**: One-click mirror presets (`https://ghfast.top/`, `https://gh-proxy.com/`, or direct) plus automatic GitHub archive ZIP fallback when `git` is unavailable.

## Quick Start

### 1. Launch the Local Web Control Center

```bash
git clone https://github.com/WindriseAI/windrise-agy-suite.git
cd windrise-agy-suite
```

- **Windows**: Double-click `start.bat` (or run `.\install.ps1`)
- **macOS / Linux**: Double-click `start.command` (or run `bash ./install.sh`)

### 2. CLI Installation

```bash
# Install the full recommended stack
node bin/windrise-agy.mjs install --profile full

# Install the lightweight quota-saver stack
node bin/windrise-agy.mjs install --profile lite

# Install with a mirror prefix
node bin/windrise-agy.mjs install --profile full --mirror https://ghfast.top/

# Start the local Web Control Center
node bin/windrise-agy.mjs ui
```

After `npm link`, you can run `windrise-agy` (or the compatibility alias `agy-boost`).

## 17 Curated Components

All 17 components are MIT-licensed and grouped under `lite`, `full`, or `custom` (on-demand) profiles.

| # | Component ID | Category | Upstream Repository | Strategy | Profiles | Highlights |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `agy-fast` | `core` | `INK-Q/agy-fast` | `script-node` | `lite`, `full` | Core speed optimization & step savings (~8,466 B rules) |
| 2 | `agy-memory` | `core` | `maxLWS/agy-memory` | `script-node` | `lite`, `full` | Persistent cross-session memory (~1,361 B rules) |
| 3 | `context-mode` | `core` | `Domush/antigravity-plugin-context-mode` | `plugin-copy` | `lite`, `full` | Context-window protection & step savings (~2,473 B rules) |
| 4 | `windrise-doc-lens` | `sidecar` | `WindriseAI/windrise-agy-suite` | `bundled-plugin` | `lite`, `full` | **Bundled Offline**: 100% offline PDF/DOCX/legacy `.doc` viewer (`packages/doc-lens`) |
| 5 | `agy-vitals` | `telemetry` | `2fa0/agy-vitals` | `agy-vitals` | `lite`, `full` | Desktop telemetry HUD, quota panel & CLI statusLine |
| 6 | `context-intelligence` | `telemetry` | `souhhcong/antigravity-context-intelligence` | `plugin-copy` | `full` | Context & prompt cache analytics |
| 7 | `agy-capsule` | `telemetry` | `Lumidarin/agy-capsule` | `plugin-copy` | on-demand | Compact input-bar telemetry capsule (`pluginSubdir: agy-capsule`) |
| 8 | `agy-powertools` | `appearance` | `WhiteBr1ck/agy-powertools` | `plugin-copy` | `full` | Native desktop UI & productivity powertools |
| 9 | `codex-theme` | `appearance` | `nkjDSLcvanv/antigravity-codex-theme` | `codex-theme` | on-demand | Codex theme & Chinese UI patch (avoid pairing with `agy-powertools` by default) |
| 10 | `sidecar-studio` | `sidecar` | `burnerous/antigravity-sidecar-studio` | `release-zip` | `full` | Multi-pane sidecar workbench (pinned `v1.5.2` offline zip, ~1,090 B rules) |
| 11 | `agy-pin-projects` | `sidecar` | `biTQ-m/agy-pin-projects` | `plugin-copy` | `full` | Pinned projects sidebar |
| 12 | `agy-postman` | `sidecar` | `biTQ-m/agy-postman` | `plugin-copy` | `full` | Lightweight sidecar API client |
| 13 | `finder-explorer` | `sidecar` | `jinxingtaire/finder-explorer` | `plugin-copy` | `full` | Native macOS Finder sidecar (`darwin` only; auto-skipped on Windows/Linux) |
| 14 | `action-launchpad` | `sidecar` | `404kidwiz/antigravity-action-launchpad` | `plugin-copy` | on-demand | Quick action launcher (`experimental`, ~3,422 B rules) |
| 15 | `superpowers` | `workflow` | `roundpilot/superpowers-antigravity` | `plugin-copy` | on-demand | Engineering workflow skills (`onDemand`, `high` quota impact: 3,371 B rules / 10,592 B context) |
| 16 | `humanizer` | `workflow` | `blader/humanizer` | `plugin-copy` | on-demand | Natural prose writing rules (`onDemand`, `high` quota impact: ~2,873 B) |
| 17 | `everything-antigravity` | `security` | `purvanshbhatt/everything-antigravity` | `plugin-copy` | on-demand | Security sandbox guardrails & audit toolkit |

## Conflict Guard & Quota Protection

`resolveSelection` and `doctor` enforce automatic conflict avoidance:

1. **`codex-theme` metrics auto-disable**: Whenever `codex-theme` is paired with `agy-vitals`, `agy-powertools`, or `agy-capsule` (selected or already installed), `codex-theme`'s `metrics` module is automatically disabled (`['theme', 'i18n', 'fixes']`) with an explicit warning.
2. **UI/i18n layering warning**: Pairing `agy-powertools` with `codex-theme` emits an appearance overlap warning recommending one or the other.
3. **Input HUD overlap notice**: Pairing `agy-capsule` with `agy-vitals` or `agy-powertools` emits an input telemetry HUD overlap notice.
4. **Sidecar complementarity note**: Selecting `windrise-doc-lens` alongside `sidecar-studio` notes their clean coexistence (offline Word/PDF including legacy `.doc` vs. general sidecar workbench).
5. **Experimental & High-Quota alerts**: Selecting `action-launchpad`, `superpowers`, or `humanizer` emits explicit warnings and updates the live 20K token rule budget bar.

## CLI Reference

```bash
windrise-agy --help
windrise-agy --version
windrise-agy install --profile full --dry-run --yes
windrise-agy install --profile custom --only windrise-doc-lens,context-mode,agy-vitals
windrise-agy update --mirror https://ghfast.top/
windrise-agy enable superpowers
windrise-agy disable superpowers
windrise-agy uninstall --only agy-capsule --yes
windrise-agy doctor --json
windrise-agy backup
windrise-agy restore <backupId>
windrise-agy ui --no-open
```

## Offline Usage

- **`windrise-doc-lens`** is bundled directly in `packages/doc-lens/` and installs with zero network access (`windrise-agy install --profile custom --only windrise-doc-lens`).
- The local Web Control Center (`web/`) has zero external CDN dependencies.

## Testing

```bash
node --test test/*.test.mjs
```

## License & Attribution

Licensed under the [MIT License](LICENSE) (`Copyright (c) 2026 Windrise AI`). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for upstream attributions, derivative origin notices, and bundled frontend library licenses.
