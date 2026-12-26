/**
 * Declarative 17-component catalog, 6 categories, installation profiles,
 * and conflict resolver for Windrise AGY Suite.
 */

export const CATEGORIES = Object.freeze({
  core: Object.freeze({
    id: 'core',
    title: 'Core Acceleration & Context Guard',
    titleEn: 'Core Acceleration & Context Guard',
    titleZh: '核心加速与上下文防爆',
    description: 'High-frequency batch tools, persistent cross-session memory, and context budget protection.',
    descriptionEn: 'High-frequency batch tools, persistent cross-session memory, and context budget protection.',
    descriptionZh: '高频本地批处理工具、跨会话持久化记忆与上下文防爆压缩。',
  }),
  telemetry: Object.freeze({
    id: 'telemetry',
    title: 'Telemetry & Cache Analytics',
    titleEn: 'Telemetry & Cache Analytics',
    titleZh: '遥测监控与缓存分析',
    description: 'Real-time model quota HUD, context token telemetry, and cache intelligence.',
    descriptionEn: 'Real-time model quota HUD, context token telemetry, and cache intelligence.',
    descriptionZh: '实时模型额度状态栏、上下文体积监控与缓存命中分析。',
  }),
  sidecar: Object.freeze({
    id: 'sidecar',
    title: 'Sidecar Workbenches & Offline Viewers',
    titleEn: 'Sidecar Workbenches & Offline Viewers',
    titleZh: '侧边栏工作台与离线预览',
    description: '100% offline Word/PDF viewer (Windrise Doc Lens), API debugger, project pinboard, and file cards.',
    descriptionEn: '100% offline Word/PDF viewer (Windrise Doc Lens), API debugger, project pinboard, and file cards.',
    descriptionZh: '内置零联网 Word/PDF 预览（Windrise Doc Lens）、接口调试、项目置顶与产物卡片。',
  }),
  appearance: Object.freeze({
    id: 'appearance',
    title: 'Appearance & Native UI Enhancements',
    titleEn: 'Appearance & Native UI Enhancements',
    titleZh: '外观主题与原生界面增强',
    description: 'Native powertools, light/dark themes, localization, and UI refinements.',
    descriptionEn: 'Native powertools, light/dark themes, localization, and UI refinements.',
    descriptionZh: '原生界面增强工具箱、明暗主题定制、汉化与快捷键优化。',
  }),
  workflow: Object.freeze({
    id: 'workflow',
    title: 'Engineering Workflows & Writing · On-Demand',
    titleEn: 'Engineering Workflows & Writing · On-Demand',
    titleZh: '工程工作流与写作规范 · 按需',
    description: 'Structured software engineering loops and natural prose editing skills (enable on demand).',
    descriptionEn: 'Structured software engineering loops and natural prose editing skills (enable on demand).',
    descriptionZh: '系统化软件工程研发闭环与自然去 AI 腔写作技能（按需启用以省额度）。',
  }),
  security: Object.freeze({
    id: 'security',
    title: 'Security Sandbox & Audit Guard',
    titleEn: 'Security Sandbox & Audit Guard',
    titleZh: '安全沙箱与审计防护',
    description: 'Security guardrails, prompt audit rules, and comprehensive workspace protection.',
    descriptionEn: 'Security guardrails, prompt audit rules, and comprehensive workspace protection.',
    descriptionZh: '安全边界守卫、提示词与命令审计防护（按需启用）。',
  }),
});

const RAW_CATALOG = [
  {
    id: 'agy-fast',
    pluginDirName: 'agy-fast',
    name: 'AGY Fast',
    nameZh: 'AGY Fast 批处理加速',
    displayName: 'AGY Fast',
    category: 'core',
    upstreamRepo: 'INK-Q/agy-fast',
    license: 'MIT',
    platforms: ['darwin', 'win32', 'linux'],
    strategy: 'script-node',
    profiles: ['lite', 'full'],
    experimental: false,
    onDemand: false,
    quotaImpact: 'saves-steps',
    estimatedRuleBytes: 8466,
    descriptionZh: '本地批处理 MCP 工具套件（并行搜索、多文件原子编辑、快速大纲、并行检查与启动快照），显著减少轮次与额度消耗。',
    descriptionEn: 'Local batch MCP tool suite (parallel search, atomic multi-file edits, quick outlines, parallel checks, and startup snapshot) that saves agent steps.',
  },
  {
    id: 'agy-memory',
    pluginDirName: 'agy-memory',
    name: 'AGY Memory',
    nameZh: 'AGY Memory 跨会话记忆',
    displayName: 'AGY Memory',
    category: 'core',
    upstreamRepo: 'maxLWS/agy-memory',
    license: 'MIT',
    platforms: ['darwin', 'win32', 'linux'],
    strategy: 'script-node',
    profiles: ['lite', 'full'],
    experimental: false,
    onDemand: false,
    estimatedRuleBytes: 1361,
    descriptionZh: '本地项目/全局黑板与历史对话、文件变更、排障记录跨会话检索，保持长期上下文连续性。',
    descriptionEn: 'Local project/global blackboard plus cross-session search across transcripts, file history, and past errors.',
  },
  {
    id: 'context-mode',
    pluginDirName: 'context-mode',
    name: 'Context Mode',
    nameZh: 'Context Mode 上下文防爆',
    displayName: 'Context Mode',
    category: 'core',
    upstreamRepo: 'Domush/antigravity-plugin-context-mode',
    license: 'MIT',
    platforms: ['darwin', 'win32', 'linux'],
    strategy: 'plugin-copy',
    profiles: ['lite', 'full'],
    experimental: false,
    onDemand: false,
    quotaImpact: 'saves-steps',
    estimatedRuleBytes: 2473,
    descriptionZh: '智能隔离长日志与大工具输出，按需摘要回传关键片段，防止单轮大输出撑爆上下文窗口。',
    descriptionEn: 'Isolates large command logs and verbose tool outputs into compact summaries to prevent context window bloat and save steps.',
  },
  {
    id: 'windrise-doc-lens',
    pluginDirName: 'windrise-doc-lens',
    name: 'Windrise Doc Lens',
    nameZh: 'Windrise Doc Lens 离线文档透镜',
    displayName: 'Windrise Doc Lens',
    category: 'sidecar',
    upstreamRepo: 'WindriseAI/windrise-agy-suite',
    license: 'MIT',
    platforms: ['darwin', 'win32', 'linux'],
    strategy: 'bundled-plugin',
    profiles: ['lite', 'full'],
    bundled: true,
    bundledPath: 'packages/doc-lens',
    experimental: false,
    onDemand: false,
    estimatedRuleBytes: 423,
    descriptionZh: '套件内置 100% 离线 Word（.docx/.doc）与 PDF（含 CJK 字库）高保真预览侧边栏，支持全文检索、缩放与划词引用，无需联网或安装 Office。',
    descriptionEn: 'Bundled 100% offline Word (.docx/.doc) & CJK-ready PDF sidecar viewer with search, zoom, and Quote-to-AI — zero network or Office dependency.',
  },
  {
    id: 'agy-vitals',
    pluginDirName: 'agy-desktop-status',
    name: 'AGY Vitals',
    nameZh: 'AGY Vitals 实时遥测状态栏',
    displayName: 'AGY Vitals (HUD + Panel + CLI)',
    category: 'telemetry',
    upstreamRepo: '2fa0/agy-vitals',
    license: 'MIT',
    platforms: ['darwin', 'win32', 'linux'],
    strategy: 'agy-vitals',
    profiles: ['lite', 'full'],
    experimental: false,
    onDemand: false,
    estimatedRuleBytes: 0,
    descriptionZh: '实时遥测状态栏与桌面状态面板（模型额度、上下文占用、生成速率与 CLI statusLine 集成）。',
    descriptionEn: 'Real-time telemetry HUD, desktop status panel, and CLI statusLine integration for quota, context, and token speed.',
  },
  {
    id: 'context-intelligence',
    pluginDirName: 'context-intelligence',
    name: 'Context Intelligence',
    nameZh: 'Context Intelligence 上下文透视',
    displayName: 'Context Intelligence',
    category: 'telemetry',
    upstreamRepo: 'souhhcong/antigravity-context-intelligence',
    license: 'MIT',
    platforms: ['darwin', 'win32', 'linux'],
    strategy: 'plugin-copy',
    profiles: ['full'],
    experimental: false,
    onDemand: false,
    estimatedRuleBytes: 0,
    descriptionZh: '深度分析会话上下文构成、Prompt 缓存命中率与文件注入占比，定位隐性 Token 消耗源。',
    descriptionEn: 'Deep analytics for prompt composition, cache hit efficiency, and per-source context token distribution.',
  },
  {
    id: 'agy-capsule',
    pluginDirName: 'agy-capsule',
    name: 'AGY Capsule',
    nameZh: 'AGY Capsule 胶囊遥测栏',
    displayName: 'AGY Capsule',
    category: 'telemetry',
    upstreamRepo: 'Lumidarin/agy-capsule',
    license: 'MIT',
    platforms: ['darwin', 'win32', 'linux'],
    strategy: 'plugin-copy',
    pluginSubdir: 'agy-capsule',
    profiles: [],
    experimental: false,
    onDemand: false,
    estimatedRuleBytes: 0,
    descriptionZh: '轻量输入框悬浮胶囊状态指示器，紧凑展示当前会话模型、额度余量与速率状态。',
    descriptionEn: 'Compact floating capsule HUD near the chat input bar showing active model, quota balance, and speed.',
  },
  {
    id: 'agy-powertools',
    pluginDirName: 'agy-powertools',
    name: 'AGY Powertools',
    nameZh: 'AGY Powertools 原生增强工具箱',
    displayName: 'AGY Powertools',
    category: 'appearance',
    upstreamRepo: 'WhiteBr1ck/agy-powertools',
    license: 'MIT',
    platforms: ['darwin', 'win32', 'linux'],
    strategy: 'plugin-copy',
    profiles: ['full'],
    experimental: false,
    onDemand: false,
    estimatedRuleBytes: 0,
    descriptionZh: 'Antigravity 桌面原生增强套件，提供快捷面板、界面微调、会话效率开关与交互优化。',
    descriptionEn: 'Native desktop enhancement toolkit adding quick toggles, UI refinements, and session productivity shortcuts.',
  },
  {
    id: 'codex-theme',
    pluginDirName: null,
    name: 'Codex Theme & Chinese UI',
    nameZh: 'Codex 主题与中文界面',
    displayName: 'Codex Theme & Chinese UI',
    category: 'appearance',
    upstreamRepo: 'nkjDSLcvanv/antigravity-codex-theme',
    license: 'MIT',
    platforms: ['darwin', 'win32', 'linux'],
    strategy: 'codex-theme',
    profiles: [],
    experimental: false,
    onDemand: false,
    estimatedRuleBytes: 0,
    descriptionZh: '零补丁 CDP 明暗主题与中文化模块（默认不与 agy-powertools 同装，同选时自动避让遥测冲突）。',
    descriptionEn: 'Zero-patch CDP light/dark theme, Chinese UI localization, and shortcuts (auto-disables metrics when paired with telemetry HUDs).',
  },
  {
    id: 'sidecar-studio',
    pluginDirName: 'antigravity-sidecar-studio',
    name: 'Sidecar Studio',
    nameZh: 'Sidecar Studio 综合工作台',
    displayName: 'Sidecar Studio',
    category: 'sidecar',
    upstreamRepo: 'burnerous/antigravity-sidecar-studio',
    license: 'MIT',
    platforms: ['darwin', 'win32', 'linux'],
    strategy: 'release-zip',
    profiles: ['full'],
    experimental: false,
    onDemand: false,
    pinnedReleaseTag: 'v1.5.2',
    pinnedAsset: 'antigravity-sidecar-studio-v1.5.2-offline.zip',
    estimatedRuleBytes: 1090,
    descriptionZh: '综合侧边栏工作台：文件树、Excel/PPT/Markdown 预览与对话轨迹查看器，与 Windrise Doc Lens 互补共存。',
    descriptionEn: 'All-in-one sidecar workbench with file tree, Excel/PPT/Markdown preview, and trajectory viewer; complements Windrise Doc Lens.',
  },
  {
    id: 'agy-pin-projects',
    pluginDirName: 'agy-pin-projects',
    name: 'Project Pinboard',
    nameZh: 'Project Pinboard 项目置顶板',
    displayName: 'Project Pinboard',
    category: 'sidecar',
    upstreamRepo: 'biTQ-m/agy-pin-projects',
    license: 'MIT',
    platforms: ['darwin', 'win32', 'linux'],
    strategy: 'plugin-copy',
    profiles: ['full'],
    experimental: false,
    onDemand: false,
    estimatedRuleBytes: 0,
    descriptionZh: '常驻项目置顶面板，支持分组折叠、自定义图标与多工作区一键切换。',
    descriptionEn: 'Persistent project pinboard side panel with collapsible groups, custom icons, and instant workspace switching.',
  },
  {
    id: 'agy-postman',
    pluginDirName: 'agy-postman',
    name: 'AGY Postman',
    nameZh: 'AGY Postman 接口调试台',
    displayName: 'AGY Postman',
    category: 'sidecar',
    upstreamRepo: 'biTQ-m/agy-postman',
    license: 'MIT',
    platforms: ['darwin', 'win32', 'linux'],
    strategy: 'plugin-copy',
    profiles: ['full'],
    experimental: false,
    onDemand: false,
    estimatedRuleBytes: 0,
    descriptionZh: '内置可视化 HTTP/REST/SSE 接口调试侧边栏，支持压测、cURL 解析与 Postman 集合导入导出。',
    descriptionEn: 'Built-in visual HTTP/REST/SSE API debugger side panel with benchmarking, cURL import, and Postman collection support.',
  },
  {
    id: 'finder-explorer',
    pluginDirName: 'finder-explorer',
    name: 'Finder Explorer',
    nameZh: 'Finder Explorer 访达定位卡',
    displayName: 'Finder Explorer',
    category: 'sidecar',
    upstreamRepo: 'jinxingtaire/finder-explorer',
    license: 'MIT',
    platforms: ['darwin'],
    strategy: 'plugin-copy',
    profiles: ['full'],
    experimental: false,
    onDemand: false,
    estimatedRuleBytes: 1037,
    descriptionZh: '仅支持 macOS：在消息流中展示产物卡片并一键在访达（Finder）中定位打开。',
    descriptionEn: 'macOS only: inline artifact file cards with one-click Reveal in Finder and system open actions.',
  },
  {
    id: 'action-launchpad',
    pluginDirName: 'antigravity-action-launchpad',
    name: 'Action Launchpad',
    nameZh: 'Action Launchpad 快捷按钮台',
    displayName: 'Action Launchpad',
    category: 'sidecar',
    upstreamRepo: '404kidwiz/antigravity-action-launchpad',
    license: 'MIT',
    platforms: ['darwin', 'win32', 'linux'],
    strategy: 'plugin-copy',
    profiles: [],
    experimental: true,
    onDemand: false,
    estimatedRuleBytes: 3422,
    descriptionZh: '实验性组件：在对话内渲染快捷操作按钮（依赖 Antigravity 桌面端内联 MCP UI iframe 支持）。',
    descriptionEn: 'Experimental: renders inline action buttons in chat (requires Antigravity Desktop io.modelcontextprotocol/ui iframe support).',
  },
  {
    id: 'superpowers',
    pluginDirName: 'superpowers',
    name: 'Superpowers',
    nameZh: 'Superpowers 工程工作流',
    displayName: 'Superpowers',
    category: 'workflow',
    upstreamRepo: 'roundpilot/superpowers-antigravity',
    license: 'MIT',
    platforms: ['darwin', 'win32', 'linux'],
    strategy: 'plugin-copy',
    profiles: [],
    experimental: false,
    onDemand: true,
    quotaImpact: 'high',
    estimatedRuleBytes: 3371,
    estimatedContextBytes: 10592,
    descriptionZh: '系统化工程工作流技能集（架构规划、TDD、根因排障、代码审查与交付验证）。按需启用以节省日常额度。',
    descriptionEn: 'Structured engineering workflow skills (planning, TDD, root-cause debugging, code review, and verification). Enable on demand.',
  },
  {
    id: 'humanizer',
    pluginDirName: 'humanizer',
    name: 'Humanizer',
    nameZh: 'Humanizer 自然写作润色',
    displayName: 'Humanizer',
    category: 'workflow',
    upstreamRepo: 'blader/humanizer',
    license: 'MIT',
    platforms: ['darwin', 'win32', 'linux'],
    strategy: 'plugin-copy',
    profiles: [],
    experimental: false,
    onDemand: true,
    quotaImpact: 'high',
    estimatedRuleBytes: 2873,
    estimatedContextBytes: 2873,
    descriptionZh: '去除 AI 模板腔的自然写作规范与 /humanizer 润色技能。建议在长文创作或文档润色时按需启用。',
    descriptionEn: 'Natural prose guidelines and /humanizer editing skill that remove predictable AI phrasing. Enable on demand for writing tasks.',
  },
  {
    id: 'everything-antigravity',
    pluginDirName: 'everything-antigravity',
    name: 'Everything Antigravity',
    nameZh: 'Everything Antigravity 安全与全能库',
    displayName: 'Everything Antigravity',
    category: 'security',
    upstreamRepo: 'purvanshbhatt/everything-antigravity',
    license: 'MIT',
    platforms: ['darwin', 'win32', 'linux'],
    strategy: 'plugin-copy',
    profiles: [],
    experimental: false,
    onDemand: true,
    estimatedRuleBytes: 0,
    descriptionZh: '安全审计规则、沙箱守卫指令与精选角色模板合集，零常驻规则开销，支持按需调用。',
    descriptionEn: 'Curated security guardrails, audit prompts, and specialist agent templates with zero always-on rule footprint.',
  },
];

export const CATALOG = Object.freeze(
  RAW_CATALOG.map((item) =>
    Object.freeze({
      platforms: ['darwin', 'win32', 'linux'],
      experimental: false,
      onDemand: false,
      bundled: false,
      quotaImpact: 'low',
      estimatedContextBytes: 0,
      ...item,
      name: item.name ?? item.displayName ?? item.id,
      nameZh: item.nameZh ?? item.name ?? item.displayName ?? item.id,
      displayName: item.displayName ?? item.name ?? item.id,
      description: item.descriptionEn ?? item.description ?? '',
      descriptionEn: item.descriptionEn ?? item.description ?? '',
      descriptionZh: item.descriptionZh ?? item.descriptionEn ?? '',
      platforms: Object.freeze([...(item.platforms ?? ['darwin', 'win32', 'linux'])]),
      profiles: Object.freeze([...(item.profiles ?? [])]),
    }),
  ),
);

const COMPONENT_BY_ID = new Map(CATALOG.map((comp) => [comp.id, comp]));

export const PROFILES = Object.freeze({
  lite: Object.freeze(CATALOG.filter((c) => c.profiles.includes('lite')).map((c) => c.id)),
  full: Object.freeze(CATALOG.filter((c) => c.profiles.includes('full')).map((c) => c.id)),
});

/**
 * Non-throwing lookup helper for internal filtering.
 * @param {string} id
 */
export function findComponent(id) {
  return COMPONENT_BY_ID.get(id) ?? null;
}

/**
 * Look up a component definition by its catalog ID.
 * Throws a descriptive Error if the component ID is unknown.
 *
 * @param {string} id
 */
export function getComponent(id) {
  const found = COMPONENT_BY_ID.get(id);
  if (!found) {
    throw new Error(`Unknown component not found in Windrise AGY Suite catalog: "${id}"`);
  }
  return found;
}

/**
 * Resolve the effective component set, platform filters, conflict guards,
 * codex-theme module list, and estimated rule/context footprint.
 *
 * @param {object} [options]
 * @param {'lite'|'full'|'custom'} [options.profile]
 * @param {string[]} [options.only]
 * @param {string[]} [options.skip]
 * @param {string} [options.platform]
 * @param {string[]} [options.installedIds]
 * @param {boolean} [options.noCodexMetrics]
 */
export function resolveSelection({
  profile,
  only,
  skip = [],
  platform = process.platform,
  installedIds = [],
  noCodexMetrics = false,
} = {}) {
  const effectiveProfile = profile ?? (Array.isArray(only) ? 'custom' : 'full');
  if (
    effectiveProfile !== 'lite' &&
    effectiveProfile !== 'full' &&
    effectiveProfile !== 'custom'
  ) {
    throw new Error(`Unknown profile "${effectiveProfile}": expected lite, full, or custom`);
  }

  const skipSet = new Set();
  for (const id of skip) {
    getComponent(id);
    skipSet.add(id);
  }

  let candidateIds;
  if (Array.isArray(only) && only.length > 0) {
    const seen = new Set();
    candidateIds = [];
    for (const id of only) {
      getComponent(id);
      if (!seen.has(id)) {
        seen.add(id);
        candidateIds.push(id);
      }
    }
  } else if (Array.isArray(only) && only.length === 0 && effectiveProfile === 'custom') {
    candidateIds = [];
  } else if (effectiveProfile === 'custom') {
    candidateIds = [];
  } else {
    candidateIds = [...PROFILES[effectiveProfile]];
  }

  const selected = [];
  const skipped = [];
  const warnings = [];

  for (const id of candidateIds) {
    if (skipSet.has(id)) {
      skipped.push({ id, reason: 'Skipped by user (--skip)' });
      continue;
    }

    const comp = getComponent(id);
    if (!comp.platforms.includes(platform)) {
      const reason =
        comp.platforms.length === 1 && comp.platforms[0] === 'darwin'
          ? `macOS only (not supported on ${platform})`
          : `Unsupported platform: ${platform} (requires ${comp.platforms.join(', ')})`;
      skipped.push({ id, reason });
      continue;
    }

    selected.push(comp);
  }

  const selectedIds = new Set(selected.map((c) => c.id));
  const installedSet = new Set(installedIds);
  const has = (id) => selectedIds.has(id) || installedSet.has(id);

  // Rule 1: codex-theme + (agy-vitals | agy-powertools | agy-capsule) -> auto-disable codex-theme metrics
  const codexTelemetryPartners = ['agy-vitals', 'agy-powertools', 'agy-capsule'].filter((id) =>
    has(id),
  );
  let codexModules = [];
  if (selectedIds.has('codex-theme')) {
    if (noCodexMetrics || codexTelemetryPartners.length > 0) {
      codexModules = ['theme', 'i18n', 'fixes'];
    } else {
      codexModules = ['theme', 'i18n', 'metrics', 'fixes'];
    }
  }
  if (has('codex-theme') && codexTelemetryPartners.length > 0) {
    warnings.push(
      `codex-theme metrics module auto-disabled (['theme', 'i18n', 'fixes']) to avoid telemetry overlap with ${codexTelemetryPartners.join(', ')}.`,
    );
  }

  // Rule 2: agy-powertools + codex-theme -> UI/i18n layering warning
  if (has('agy-powertools') && has('codex-theme')) {
    warnings.push(
      'Appearance/i18n layering warning: agy-powertools and codex-theme both modify desktop UI appearance; consider choosing one.',
    );
  }

  // Rule 3: agy-capsule + (agy-vitals | agy-powertools) -> input-bar telemetry HUD overlap notice
  const capsulePartners = ['agy-vitals', 'agy-powertools'].filter((id) => has(id));
  if (has('agy-capsule') && capsulePartners.length > 0) {
    warnings.push(
      `Telemetry HUD overlap warning: agy-capsule overlaps with ${capsulePartners.join(', ')} status bar telemetry.`,
    );
  }

  // Rule 4: windrise-doc-lens + sidecar-studio -> complementary coexistence note
  if (selectedIds.has('windrise-doc-lens') && has('sidecar-studio')) {
    warnings.push(
      'Complementary note: windrise-doc-lens focuses on 100% offline Word/PDF preview (including legacy .doc) and can coexist with sidecar-studio.',
    );
  }

  // Rule 5: experimental & high-quota on-demand warnings
  for (const comp of selected) {
    if (comp.experimental) {
      warnings.push(
        `${comp.id} is experimental: requires Antigravity Desktop support for inline io.modelcontextprotocol/ui iframes; create a backup snapshot first.`,
      );
    }
    if (comp.onDemand && comp.quotaImpact === 'high') {
      const ctxBytes = comp.estimatedContextBytes || comp.estimatedRuleBytes || 0;
      warnings.push(
        `${comp.id} has high quota/context impact (~${Math.ceil(ctxBytes / 4)} fixed tokens / ${ctxBytes} B): enable on demand and run "windrise-agy disable ${comp.id}" when finished.`,
      );
    }
  }

  const estimatedRuleBytes = selected.reduce((sum, comp) => sum + comp.estimatedRuleBytes, 0);
  const estimatedRuleTokens = Math.ceil(estimatedRuleBytes / 4);
  const estimatedContextBytes = selected.reduce(
    (sum, comp) => sum + comp.estimatedRuleBytes + (comp.estimatedContextBytes || 0),
    0,
  );
  const estimatedContextTokens = Math.ceil(estimatedContextBytes / 4);

  return {
    profile: effectiveProfile,
    components: selected,
    selected,
    skipped,
    warnings,
    codexModules,
    estimatedRuleBytes,
    estimatedRuleTokens,
    estimatedContextBytes,
    estimatedContextTokens,
  };
}
