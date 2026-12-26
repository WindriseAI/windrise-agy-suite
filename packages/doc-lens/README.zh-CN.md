# Windrise Doc Lens（风起离线文档透镜 `windrise-doc-lens`）

[English](./README.md) | [第三方开源声明](./THIRD_PARTY_NOTICES.md)

**[Windrise AGY Suite（风起反重力全栈增效套件）](https://github.com/WindriseAI/windrise-agy-suite) 原生内置的跨平台（`macOS` / `Windows` / `Linux`）100% 离线 Word（`.docx` / `.doc`）与 `.pdf` 侧边栏预览插件。**

针对 Google Antigravity 原生无法在侧边栏直接预览 Word 与 PDF 的痛点，**Windrise Doc Lens** 采用清爽浅色工作台视觉，零联网即可在对话旁高保真对照阅读文档，并支持 `sidecar://windrise-doc-lens/viewer/?file=<encodedPath>` 深度链接直达。

## 核心能力

- **100% 离线零依赖渲染**：`sidecars/viewer/vendor/` 完整内置 `pdfjs-dist` v3.11.174（含完整中文/日韩 CJK `cmaps/` 字体映射）、`docx-preview` v0.4.1、`jszip` v3.10.2 与 `dompurify` v3.4.18，无需 `npm install`、无需外部网络、无需本机安装 Office/WPS 即可渲染 `.pdf` 与 `.docx`。
- **老式 `.doc` 兼容兜底**：macOS 自动通过 `textutil` 安全转码并净化 HTML；Windows / Linux 自动检测 LibreOffice（`soffice`）转码或提供一键系统默认程序打开。
- **完整阅读与划词引用**：支持 PDF 目录大纲抽屉、页码跳转、缩放（适合宽度 / `75%`–`200%`）、全文搜索高亮、一键复制深链，以及划词 **「引用发给 AI」**（`/_sidecar/send-message`）。
- **工作区自动扫描与 2 秒热刷新**：自动发现工作区与 `.gemini/antigravity/brain` 产物目录文档，文件变更后约 2 秒自动热更新，支持拖拽或选择本地文档即开即看。
- **严格工作区与 `.gemini` 隔离 + Token 授权放行**：默认拒绝读取工作区外路径及 `.gemini` 敏感配置目录；外部文档必须由用户在界面点击确认、携带服务端签发的单文件 HMAC Token 调用 `POST /api/approve-external` 方可放行。
- **超精简规则联动**：内置 `<= 600` 字节的 `rules/AGENTS.md` 与 `skills/doc-lens/SKILL.md`，统一使用 `sidecar://windrise-doc-lens/viewer/?file=<encodedPath>`。

## 安装与测试

```bash
# 通过套件离线安装
windrise-agy install --profile custom --only windrise-doc-lens

# 或独立模块安装
node ./scripts/install.mjs install

# 运行单测
node --test
```

## 开源协议

MIT License — Copyright (c) 2026 Windrise AI。详见 [LICENSE](./LICENSE) 与 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
