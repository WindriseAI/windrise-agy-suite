<div align="center">
  <img src="assets/logo.svg" alt="Windrise AGY Suite" width="72" height="72" />
  <h1>Windrise AGY Suite · 风起反重力全栈增效套件</h1>
  <p>面向 Antigravity 的零依赖 Node.js CLI + 本地 Web 控制台 + 17 款精选 MIT 增效组件矩阵 + 100% 离线 Word/PDF 预览插件</p>
  <p>
    <a href="README.md">English</a> ·
    <a href="#17-款精选组件矩阵">17 款组件矩阵</a> ·
    <a href="#快速开始">快速开始</a> ·
    <a href="#命令行大全">命令行大全</a> ·
    <a href="THIRD_PARTY_NOTICES.md">开源致谢</a>
  </p>
</div>

**Windrise AGY Suite（风起反重力全栈增效套件）** 是一个零运行时依赖的本地编排与运维套件（要求 `Node.js >= 20.0.0`），帮你一键安装、更新、体检、备份并安全管理 17 款精选 MIT 开源 Antigravity 增效组件，同时原生内置 100% 离线可用的文档预览插件 **Windrise Doc Lens**。

## 核心特性

- **零运行时依赖**：纯原生 Node.js ESM + 浅色本地 Web 控制台（仅监听 `127.0.0.1` + CSRF Token 保护），无需 `npm install` 即可直接运行。
- **17 款精选 MIT 增效组件**：覆盖核心加速、遥测监控、侧边工作台、外观主题、按需工作流与安全防护 6 大分类，新增 `context-mode`、`context-intelligence`、`agy-capsule`、`agy-powertools`、`everything-antigravity` 五款精选开源组件。
- **原生内置 100% 离线文档预览（Windrise Doc Lens）**：直接打包在仓库 `packages/doc-lens/` 中，内置 `pdfjs-dist`（含 `cmaps` 中文字体映射）、`docx-preview`、`jszip`、`dompurify`，断网环境也能打开 `.pdf`、`.docx` 及老式 `.doc` 文件（协议：`sidecar://windrise-doc-lens/viewer/?file=<encodedPath>`）。
- **20K 规则 Token 体检与冲突自动避让**：安装前自动计算全局规则字节与上下文开销，自动识别重叠组件并安全降级冲突模块。
- **快照备份与一键回滚**：状态与配置快照统一持久化在 `~/.gemini/windrise-agy/`（支持只读检测旧版 `~/.gemini/agy-boost/` 状态，写入统一落新目录）。
- **国内镜像加速与无 Git ZIP 降级**：内置 `https://ghfast.top/`、`https://gh-proxy.com/` 快捷镜像前缀；未安装 `git` 的机器自动降级为 GitHub Archive ZIP 下载。

## 快速开始

### 1. 双击启动本地 Web 控制台（推荐）

克隆或下载仓库后直接双击启动脚本，自动拉起本地浅色 Web 控制台并在浏览器打开：

```bash
git clone https://github.com/WindriseAI/windrise-agy-suite.git
cd windrise-agy-suite
```

- **Windows**：双击 `start.bat`（或运行 `.\install.ps1`）
- **macOS / Linux**：双击 `start.command`（或运行 `bash ./install.sh`）

### 2. 直接通过命令行安装

```bash
# 安装全栈推荐版（full）
node bin/windrise-agy.mjs install --profile full

# 安装轻量省额版（lite）
node bin/windrise-agy.mjs install --profile lite

# 配合国内镜像加速安装
node bin/windrise-agy.mjs install --profile full --mirror https://ghfast.top/

# 启动本地 Web 控制台
node bin/windrise-agy.mjs ui
```

全局链接后可直接使用 `windrise-agy`（或兼容别名 `agy-boost`）：

```bash
npm link
windrise-agy ui
```

## 17 款精选组件矩阵

所有 17 款组件均采用 MIT 许可证。预设方案分为 **轻量省额版 (`lite`)**、**全栈推荐版 (`full`)** 与 **自由定制 (`custom`)**。

| # | 组件 ID | 分类 | 上游仓库 | 安装策略 | 预设方案 | 说明与关键特性 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `agy-fast` | `core` | `INK-Q/agy-fast` | `script-node` | `lite`, `full` | 核心响应加速与步骤节省（约 8,466 B 规则） |
| 2 | `agy-memory` | `core` | `maxLWS/agy-memory` | `script-node` | `lite`, `full` | 跨会话持久化记忆与上下文召回（约 1,361 B 规则） |
| 3 | `context-mode` | `core` | `Domush/antigravity-plugin-context-mode` | `plugin-copy` | `lite`, `full` | 上下文防爆与精简注入模式，节省步数（约 2,473 B 规则） |
| 4 | `windrise-doc-lens` | `sidecar` | `WindriseAI/windrise-agy-suite` | `bundled-plugin` | `lite`, `full` | **内置离线**：100% 离线 PDF/DOCX/老式 `.doc` 侧边栏预览（`packages/doc-lens`） |
| 5 | `agy-vitals` | `telemetry` | `2fa0/agy-vitals` | `agy-vitals` | `lite`, `full` | 桌面状态栏遥测、配额仪表与 CLI StatusLine |
| 6 | `context-intelligence` | `telemetry` | `souhhcong/antigravity-context-intelligence` | `plugin-copy` | `full` | 上下文占用与提示词缓存智能分析面板 |
| 7 | `agy-capsule` | `telemetry` | `Lumidarin/agy-capsule` | `plugin-copy` | 按需 | 输入框胶囊遥测 HUD（子目录 `agy-capsule`） |
| 8 | `agy-powertools` | `appearance` | `WhiteBr1ck/agy-powertools` | `plugin-copy` | `full` | 原生桌面增强工具箱与界面效率优化 |
| 9 | `codex-theme` | `appearance` | `nkjDSLcvanv/antigravity-codex-theme` | `codex-theme` | 按需 | Codex 风格外观主题与中文界面补丁（默认不与 `agy-powertools` 同装） |
| 10 | `sidecar-studio` | `sidecar` | `burnerous/antigravity-sidecar-studio` | `release-zip` | `full` | 多功能侧边栏工作台（锁定 `v1.5.2` 离线包，约 1,090 B 规则） |
| 11 | `agy-pin-projects` | `sidecar` | `biTQ-m/agy-pin-projects` | `plugin-copy` | `full` | 常用项目置顶与快速切换面板 |
| 12 | `agy-postman` | `sidecar` | `biTQ-m/agy-postman` | `plugin-copy` | `full` | 侧边栏轻量 API 调试器 |
| 13 | `finder-explorer` | `sidecar` | `jinxingtaire/finder-explorer` | `plugin-copy` | `full` | macOS 原生访达文件浏览器（仅 `darwin`，非 macOS 自动跳过） |
| 14 | `action-launchpad` | `sidecar` | `404kidwiz/antigravity-action-launchpad` | `plugin-copy` | 按需 | 快捷动作启动台（`experimental` 实验性组件，约 3,422 B 规则） |
| 15 | `superpowers` | `workflow` | `roundpilot/superpowers-antigravity` | `plugin-copy` | 按需 | 工程工作流增强套件（高耗额按需，规则 3,371 B / 上下文 10,592 B） |
| 16 | `humanizer` | `workflow` | `blader/humanizer` | `plugin-copy` | 按需 | 去 AI 味自然语言写作规范（高耗额按需，约 2,873 B） |
| 17 | `everything-antigravity` | `security` | `purvanshbhatt/everything-antigravity` | `plugin-copy` | 按需 | 安全沙箱约束、护栏与审计防护规则集 |

## 冲突避让与配额护栏机制

`resolveSelection` 与 `doctor` 内置了自动冲突避让规则，安装前即给出清晰解释：

1. **`codex-theme` 遥测自动避让**：当 `codex-theme` 与 `agy-vitals`、`agy-powertools` 或 `agy-capsule` 同选或已安装时，自动关闭 `codex-theme` 的 `metrics` 模块（保留 `['theme', 'i18n', 'fixes']`）并输出告警。
2. **外观层叠提醒**：`agy-powertools` 与 `codex-theme` 同时选中或已装时，提示界面/汉化层叠风险，建议二选一。
3. **输入框遥测重叠提醒**：`agy-capsule` 与 `agy-vitals` 或 `agy-powertools` 同选或已装时，提示输入框 HUD 重叠。
4. **文档插件互补说明**：`windrise-doc-lens` 与 `sidecar-studio` 可安全共存，前者专注 100% 离线 Word/PDF（含 `.doc`）渲染。
5. **高耗额与实验性提示**：选中 `action-launchpad`（实验性）或 `superpowers` / `humanizer`（高耗额按需）时，实时提醒并计入 20K Token 规则预算条。

## 命令行大全

```bash
# 查看帮助与版本
windrise-agy --help
windrise-agy --version

# 预览安装计划（不修改任何文件）
windrise-agy install --profile full --dry-run --yes

# 按需安装指定组件（跳过部分组件）
windrise-agy install --profile full --skip agy-postman
windrise-agy install --profile custom --only windrise-doc-lens,context-mode,agy-vitals

# 更新 / 卸载 / 启停组件
windrise-agy update --mirror https://ghfast.top/
windrise-agy enable superpowers
windrise-agy disable superpowers
windrise-agy uninstall --only agy-capsule --yes
windrise-agy uninstall --all --yes

# 体检与快照回滚
windrise-agy doctor
windrise-agy doctor --json
windrise-agy backup
windrise-agy restore <backupId>

# 启动本地 Web 控制台（不自动打开浏览器）
windrise-agy ui --no-open
```

支持通过环境变量预设国内镜像：

```bash
export AGY_BOOST_MIRROR="https://ghfast.top/"
```

## 离线使用说明

- **内置离线插件**：`windrise-doc-lens` 随仓库完整打包在 `packages/doc-lens/`，执行 `windrise-agy install --profile custom --only windrise-doc-lens` 无需联网即可直接安装到 Antigravity 插件目录，并通过 `sidecar://windrise-doc-lens/viewer/?file=<encodedPath>` 离线打开文档。
- **本地 Web 控制台**：`web/` 下所有 HTML/CSS/JS 均为原生离线静态资源，零外部 CDN 请求。

## 测试与开发

```bash
# 运行全部零依赖测试套件
node --test test/*.test.mjs
```

## 开源协议与致谢

本项目采用 [MIT License](LICENSE)（`Copyright (c) 2026 Windrise AI`）。完整上游组件列表、衍生来源与内置离线前端库许可证声明详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
