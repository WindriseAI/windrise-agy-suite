const RULE_TOKEN_LIMIT = 20000;
const BYTES_PER_TOKEN = 4;

const I18N = {
  zh: {
    subtitle: '风起反重力全栈增效套件 · 本地零依赖控制台',
    profileHeading: '预设方案与组件选择',
    profileHint: '一键切换推荐组合，或勾选任意组件进入自由定制模式。',
    profileLite: '轻量省额版 (lite)',
    profileFull: '全栈推荐版 (full)',
    profileCustom: '自由定制 (custom)',
    mirrorLabel: '国内镜像加速',
    mirrorPlaceholder: '留空表示直连 GitHub，例如 https://ghfast.top/',
    mirrorDirect: '直连',
    noCodexMetricsLabel: '强制关闭 codex-theme 遥测模块',
    budgetTitle: '全局规则 Token 预算（20K 上限警戒线）',
    btnInstall: '安装所选组件',
    btnUpdate: '更新已装组件',
    btnUninstall: '卸载所选',
    btnDoctor: '一键体检',
    btnBackup: '创建快照',
    btnRefresh: '刷新状态',
    conflictHeading: '冲突避让与配额提醒',
    conflictEmpty: '当前所选组合无冲突告警。',
    catalogHeading: '17 款精选组件矩阵',
    catAll: '全部',
    catCore: '核心加速',
    catTelemetry: '遥测监控',
    catSidecar: '侧边工作台',
    catAppearance: '外观主题',
    catWorkflow: '工作流 · 按需',
    catSecurity: '安全防护',
    doctorHeading: '环境与规则体检',
    doctorIdle: '待体检',
    doctorOk: '健康',
    doctorWarn: '有提醒',
    doctorError: '异常',
    doctorHint: '点击「一键体检」扫描本地插件、规则预算与潜在重叠冲突。',
    backupHeading: '配置快照与一键回滚',
    backupHint: '状态与快照统一保存在 ~/.gemini/windrise-agy/backups/。',
    backupEmpty: '暂无快照记录。',
    backupRestore: '回滚',
    logHeading: '实时任务日志',
    jobIdle: '空闲',
    jobRunning: '执行中',
    jobDone: '已完成',
    jobError: '失败',
    btnClearLog: '清空',
    badgeBundled: '内置离线',
    badgeInstalled: '已安装',
    badgeDisabled: '已禁用',
    badgeHighQuota: '按需 · 高耗额',
    badgeExperimental: '实验性',
    badgeMacOnly: '仅 macOS',
    toggleEnable: '启用',
    toggleDisable: '禁用',
    selectedSummary: (n, total) => `已选择 ${n} / ${total} 款组件`,
    budgetCaptionOk: '规则体量健康，不会挤压 Antigravity 全局规则配额。',
    budgetCaptionWarn: '规则体量接近 20K 警戒线，建议按需启用高耗额工作流组件。',
    budgetCaptionDanger: '已超出 20K 规则预算警戒线，请精简部分组件。',
    noSelectionAlert: '请先至少选择 1 款组件。',
    confirmUninstall: (ids) => `确认卸载以下 ${ids.length} 款组件？\n${ids.join(', ')}`,
    confirmRestore: (id) => `确认回滚到快照 ${id}？当前配置会被覆盖（回滚前会自动保留安全备份）。`,
  },
  en: {
    subtitle: 'Windrise Antigravity Full-Stack Productivity Suite · Local Zero-Dep Console',
    profileHeading: 'Profiles & Component Selection',
    profileHint: 'Switch presets in one click or toggle any component to enter custom mode.',
    profileLite: 'Lite Quota-Saver (lite)',
    profileFull: 'Full Recommended (full)',
    profileCustom: 'Custom (custom)',
    mirrorLabel: 'China Mirror Accelerator',
    mirrorPlaceholder: 'Leave empty for direct GitHub, e.g. https://ghfast.top/',
    mirrorDirect: 'Direct',
    noCodexMetricsLabel: 'Force-disable codex-theme metrics module',
    budgetTitle: 'Global Rule Token Budget (20K Threshold)',
    btnInstall: 'Install Selected',
    btnUpdate: 'Update Installed',
    btnUninstall: 'Uninstall Selected',
    btnDoctor: 'Run Doctor',
    btnBackup: 'Create Snapshot',
    btnRefresh: 'Refresh',
    conflictHeading: 'Conflict Guard & Quota Notices',
    conflictEmpty: 'No conflict warnings for the current selection.',
    catalogHeading: '17 Curated Components',
    catAll: 'All',
    catCore: 'Core',
    catTelemetry: 'Telemetry',
    catSidecar: 'Sidecar',
    catAppearance: 'Appearance',
    catWorkflow: 'Workflow · On-Demand',
    catSecurity: 'Security',
    doctorHeading: 'Environment & Rule Doctor',
    doctorIdle: 'Idle',
    doctorOk: 'Healthy',
    doctorWarn: 'Warnings',
    doctorError: 'Issues',
    doctorHint: 'Click "Run Doctor" to audit installed plugins, rule budget, and overlap conflicts.',
    backupHeading: 'Snapshots & One-Click Restore',
    backupHint: 'State and snapshots are stored under ~/.gemini/windrise-agy/backups/.',
    backupEmpty: 'No snapshots yet.',
    backupRestore: 'Restore',
    logHeading: 'Live Task Output',
    jobIdle: 'Idle',
    jobRunning: 'Running',
    jobDone: 'Done',
    jobError: 'Error',
    btnClearLog: 'Clear',
    badgeBundled: 'Bundled Offline',
    badgeInstalled: 'Installed',
    badgeDisabled: 'Disabled',
    badgeHighQuota: 'On-Demand · High Quota',
    badgeExperimental: 'Experimental',
    badgeMacOnly: 'macOS Only',
    toggleEnable: 'Enable',
    toggleDisable: 'Disable',
    selectedSummary: (n, total) => `${n} / ${total} components selected`,
    budgetCaptionOk: 'Rule footprint is well within the 20K token budget.',
    budgetCaptionWarn: 'Approaching the 20K token threshold; keep high-quota workflows on-demand.',
    budgetCaptionDanger: 'Rule footprint exceeds the 20K token threshold; consider trimming components.',
    noSelectionAlert: 'Select at least one component first.',
    confirmUninstall: (ids) => `Uninstall these ${ids.length} component(s)?\n${ids.join(', ')}`,
    confirmRestore: (id) => `Restore snapshot ${id}? Current configuration will be replaced.`,
  },
};

const CATEGORY_KEY_MAP = {
  core: 'catCore',
  telemetry: 'catTelemetry',
  sidecar: 'catSidecar',
  appearance: 'catAppearance',
  workflow: 'catWorkflow',
  security: 'catSecurity',
};

const state = {
  lang: localStorage.getItem('windrise_agy_lang') === 'en' ? 'en' : 'zh',
  csrfToken: new URLSearchParams(window.location.search).get('token') || '',
  apiMode: 'v2', // 'v2' (/api/status) or 'legacy' (/api/state)
  env: null,
  catalog: [],
  profiles: {},
  installedIds: new Set(),
  disabledIds: new Set(),
  backups: [],
  activeProfile: 'full',
  activeCategory: 'all',
  selectedIds: new Set(),
  planWarnings: [],
  busy: false,
  activeEventSource: null,
};

const $ = (id) => document.getElementById(id);

function t(key, ...args) {
  const dict = I18N[state.lang] || I18N.zh;
  const val = dict[key];
  return typeof val === 'function' ? val(...args) : (val ?? key);
}

function appendLog(line) {
  const el = $('log-output');
  if (!el) return;
  const ts = new Date().toLocaleTimeString();
  el.textContent += `[${ts}] ${line}\n`;
  el.scrollTop = el.scrollHeight;
}

function setJobPill(kind, text) {
  const pill = $('job-status-pill');
  if (!pill) return;
  pill.className = `badge badge-${kind}`;
  pill.textContent = text;
}

function setBusy(busy) {
  state.busy = busy;
  for (const id of ['btn-install', 'btn-update', 'btn-uninstall', 'btn-doctor', 'btn-backup']) {
    const btn = $(id);
    if (btn) btn.disabled = busy;
  }
}

function authHeaders(extra = {}) {
  const headers = { ...extra };
  if (state.csrfToken) {
    headers['X-Windrise-Token'] = state.csrfToken;
    headers['X-Agy-Boost-Token'] = state.csrfToken;
  }
  return headers;
}

async function apiFetch(url, options = {}) {
  const headers = authHeaders(options.headers || {});
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers,
  });
  let data = null;
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    data = await res.json().catch(() => null);
  } else {
    const text = await res.text().catch(() => '');
    data = text ? { message: text } : null;
  }
  return { ok: res.ok, status: res.status, data };
}

function applyI18n() {
  document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en';
  $('suite-subtitle').textContent = t('subtitle');
  $('profile-lite').textContent = t('profileLite');
  $('profile-full').textContent = t('profileFull');
  $('profile-custom').textContent = t('profileCustom');
  $('mirror-input').placeholder = t('mirrorPlaceholder');

  for (const el of document.querySelectorAll('[data-i18n]')) {
    const key = el.getAttribute('data-i18n');
    if (key && key !== 'catAll') {
      el.textContent = t(key);
    }
  }
  const allChip = document.querySelector('[data-category="all"]');
  if (allChip) {
    allChip.textContent = `${t('catAll')} (${state.catalog.length || 17})`;
  }
  $('lang-zh').classList.toggle('active', state.lang === 'zh');
  $('lang-en').classList.toggle('active', state.lang === 'en');
  renderComponents();
  renderConflicts();
  renderBudget();
  renderBackups();
}

function isPlatformSupported(comp) {
  if (!Array.isArray(comp.platforms) || comp.platforms.length === 0) return true;
  const plat = state.env?.platform;
  if (!plat) return true;
  return comp.platforms.includes(plat);
}

function selectProfile(profileName) {
  state.activeProfile = profileName;
  for (const btn of document.querySelectorAll('.profile-btn')) {
    btn.classList.toggle('active', btn.dataset.profile === profileName);
  }
  if (profileName !== 'custom') {
    const next = new Set();
    for (const comp of state.catalog) {
      if (Array.isArray(comp.profiles) && comp.profiles.includes(profileName) && isPlatformSupported(comp)) {
        next.add(comp.id);
      }
    }
    state.selectedIds = next;
  }
  renderComponents();
  void refreshPlan();
}

function computeClientWarnings() {
  const warnings = [];
  const has = (id) => state.selectedIds.has(id) || state.installedIds.has(id);
  const selected = (id) => state.selectedIds.has(id);

  if (has('codex-theme') && (has('agy-vitals') || has('agy-powertools') || has('agy-capsule'))) {
    warnings.push(
      state.lang === 'zh'
        ? '已检测到 codex-theme 与 agy-vitals / agy-powertools / agy-capsule 共存，将自动关闭 codex-theme 的 metrics 遥测模块以避免指标重叠。'
        : 'codex-theme detected alongside agy-vitals / agy-powertools / agy-capsule; codex-theme metrics module will be auto-disabled.'
    );
  }
  if (has('agy-powertools') && has('codex-theme')) {
    warnings.push(
      state.lang === 'zh'
        ? '界面/汉化层叠提醒：agy-powertools 与 codex-theme 均修改桌面界面外观，建议二选一。'
        : 'UI/i18n overlap warning: agy-powertools and codex-theme both patch desktop appearance; consider choosing one.'
    );
  }
  if (has('agy-capsule') && (has('agy-vitals') || has('agy-powertools'))) {
    warnings.push(
      state.lang === 'zh'
        ? '输入框遥测 HUD 重叠提醒：agy-capsule 与 agy-vitals / agy-powertools 均提供状态栏遥测，请注意界面布局重叠。'
        : 'HUD overlap notice: agy-capsule overlaps with agy-vitals / agy-powertools telemetry bars.'
    );
  }
  if (selected('windrise-doc-lens') && selected('sidecar-studio')) {
    warnings.push(
      state.lang === 'zh'
        ? '功能互补说明：windrise-doc-lens 专注 100% 离线 Word/PDF（含老式 .doc）预览，与 sidecar-studio 可安全共存。'
        : 'Complementary note: windrise-doc-lens focuses on 100% offline Word/PDF (including legacy .doc) and coexists cleanly with sidecar-studio.'
    );
  }
  for (const comp of state.catalog) {
    if (!selected(comp.id)) continue;
    if (comp.experimental) {
      warnings.push(
        state.lang === 'zh'
          ? `实验性组件提醒：${comp.id} 处于实验阶段，建议先创建配置快照。`
          : `Experimental component warning: ${comp.id} is experimental; create a backup snapshot first.`
      );
    }
    if (comp.onDemand && comp.quotaImpact === 'high') {
      warnings.push(
        state.lang === 'zh'
          ? `高耗额按需提醒：${comp.id} 会注入较多工作流上下文（约 ${comp.estimatedContextBytes || comp.estimatedRuleBytes || 0} B），建议仅在需要时启用。`
          : `High-quota on-demand warning: ${comp.id} adds notable workflow context (~${comp.estimatedContextBytes || comp.estimatedRuleBytes || 0} B); enable only when needed.`
      );
    }
  }
  return warnings;
}

async function refreshPlan() {
  const only = [...state.selectedIds];
  const noCodexMetrics = Boolean($('no-codex-metrics')?.checked);
  const payload = {
    profile: state.activeProfile === 'custom' ? 'custom' : state.activeProfile,
    only: state.activeProfile === 'custom' ? only : undefined,
    noCodexMetrics,
  };
  if (state.apiMode === 'v2') {
    const res = await apiFetch('/api/plan', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.ok && res.data && Array.isArray(res.data.warnings)) {
      state.planWarnings = res.data.warnings;
      renderConflicts();
      renderBudget();
      return;
    }
  }
  state.planWarnings = computeClientWarnings();
  renderConflicts();
  renderBudget();
}

function renderBudget() {
  let totalRuleBytes = 0;
  let totalContextBytes = 0;
  for (const comp of state.catalog) {
    if (state.selectedIds.has(comp.id)) {
      totalRuleBytes += Number(comp.estimatedRuleBytes || 0);
      totalContextBytes += Number(comp.estimatedContextBytes || 0);
    }
  }
  const estTokens = Math.ceil((totalRuleBytes + totalContextBytes) / BYTES_PER_TOKEN);
  const pct = Math.min(100, Math.round((estTokens / RULE_TOKEN_LIMIT) * 100));

  const valueEl = $('budget-value');
  const fillEl = $('budget-fill');
  const progressEl = $('budget-progress');
  const captionEl = $('budget-caption');

  valueEl.textContent = `${estTokens.toLocaleString()} / ${RULE_TOKEN_LIMIT.toLocaleString()} tokens (${totalRuleBytes.toLocaleString()} B)`;
  fillEl.style.width = `${pct}%`;
  fillEl.classList.remove('warn', 'danger');
  if (estTokens > RULE_TOKEN_LIMIT) {
    fillEl.classList.add('danger');
    captionEl.textContent = t('budgetCaptionDanger');
  } else if (estTokens >= RULE_TOKEN_LIMIT * 0.75) {
    fillEl.classList.add('warn');
    captionEl.textContent = t('budgetCaptionWarn');
  } else {
    captionEl.textContent = t('budgetCaptionOk');
  }
  progressEl.setAttribute('aria-valuenow', String(estTokens));
}

function renderConflicts() {
  const list = $('conflict-list');
  const count = $('conflict-count');
  const warnings = state.planWarnings || [];
  count.textContent = String(warnings.length);
  count.className = warnings.length > 0 ? 'badge badge-warn' : 'badge badge-neutral';

  list.innerHTML = '';
  if (warnings.length === 0) {
    const li = document.createElement('li');
    li.className = 'muted';
    li.textContent = t('conflictEmpty');
    list.appendChild(li);
    return;
  }
  for (const w of warnings) {
    const li = document.createElement('li');
    const isInfo = /互补|complementary|coexist/i.test(w);
    li.className = `conflict-item${isInfo ? ' info' : ''}`;
    li.textContent = w;
    list.appendChild(li);
  }
}

function renderComponents() {
  const grid = $('component-grid');
  const summary = $('selection-summary');
  if (!grid) return;

  summary.textContent = t('selectedSummary', state.selectedIds.size, state.catalog.length);
  grid.innerHTML = '';

  const filtered = state.catalog.filter((c) =>
    state.activeCategory === 'all' ? true : c.category === state.activeCategory
  );

  for (const comp of filtered) {
    const supported = isPlatformSupported(comp);
    const selected = state.selectedIds.has(comp.id);
    const installed = state.installedIds.has(comp.id);
    const disabled = state.disabledIds.has(comp.id);

    const card = document.createElement('article');
    card.className = `comp-card${selected ? ' selected' : ''}${supported ? '' : ' unsupported'}`;
    card.dataset.id = comp.id;

    const top = document.createElement('div');
    top.className = 'comp-top';

    const label = document.createElement('label');
    label.className = 'comp-check-label';

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = selected;
    cb.disabled = !supported;
    cb.addEventListener('change', () => {
      if (cb.checked) state.selectedIds.add(comp.id);
      else state.selectedIds.delete(comp.id);
      state.activeProfile = 'custom';
      for (const btn of document.querySelectorAll('.profile-btn')) {
        btn.classList.toggle('active', btn.dataset.profile === 'custom');
      }
      renderComponents();
      void refreshPlan();
    });

    const titleWrap = document.createElement('div');
    const nameEl = document.createElement('span');
    nameEl.className = 'comp-name';
    nameEl.textContent = (state.lang === 'zh' ? comp.nameZh || comp.name : comp.name) || comp.id;
    const idEl = document.createElement('span');
    idEl.className = 'comp-id';
    idEl.textContent = comp.id;
    titleWrap.append(nameEl, idEl);

    label.append(cb, titleWrap);
    top.appendChild(label);

    if (installed) {
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'btn btn-secondary btn-xs';
      toggleBtn.textContent = disabled ? t('toggleEnable') : t('toggleDisable');
      toggleBtn.addEventListener('click', () => void toggleComponent(comp.id, disabled));
      top.appendChild(toggleBtn);
    }

    const desc = document.createElement('p');
    desc.className = 'comp-desc';
    desc.textContent = (state.lang === 'zh' ? comp.descriptionZh || comp.description : comp.description) || '';

    const badges = document.createElement('div');
    badges.className = 'comp-badges';

    const catKey = CATEGORY_KEY_MAP[comp.category];
    const catBadge = document.createElement('span');
    catBadge.className = 'badge badge-neutral';
    catBadge.textContent = catKey ? t(catKey) : comp.category;
    badges.appendChild(catBadge);

    if (comp.bundled || comp.strategy === 'bundled-plugin') {
      const b = document.createElement('span');
      b.className = 'badge badge-accent';
      b.textContent = t('badgeBundled');
      badges.appendChild(b);
    }
    if (installed) {
      const b = document.createElement('span');
      b.className = disabled ? 'badge badge-warn' : 'badge badge-ok';
      b.textContent = disabled ? t('badgeDisabled') : t('badgeInstalled');
      badges.appendChild(b);
    }
    if (comp.onDemand && comp.quotaImpact === 'high') {
      const b = document.createElement('span');
      b.className = 'badge badge-warn';
      b.textContent = t('badgeHighQuota');
      badges.appendChild(b);
    }
    if (comp.experimental) {
      const b = document.createElement('span');
      b.className = 'badge badge-danger';
      b.textContent = t('badgeExperimental');
      badges.appendChild(b);
    }
    if (!supported) {
      const b = document.createElement('span');
      b.className = 'badge badge-neutral';
      b.textContent = t('badgeMacOnly');
      badges.appendChild(b);
    }

    const footer = document.createElement('div');
    footer.className = 'comp-footer';

    const repoLink = document.createElement('a');
    repoLink.className = 'comp-repo';
    repoLink.href = `https://github.com/${comp.upstreamRepo}`;
    repoLink.target = '_blank';
    repoLink.rel = 'noopener noreferrer';
    repoLink.textContent = comp.upstreamRepo;

    const bytesSpan = document.createElement('span');
    bytesSpan.textContent = comp.estimatedRuleBytes ? `${comp.estimatedRuleBytes} B` : '0 B';
    footer.append(repoLink, bytesSpan);

    card.append(top, desc, badges, footer);
    grid.appendChild(card);
  }
}

function renderBackups() {
  const list = $('backup-list');
  const count = $('backup-count');
  count.textContent = String(state.backups.length);
  list.innerHTML = '';

  if (state.backups.length === 0) {
    const li = document.createElement('li');
    li.className = 'muted';
    li.textContent = t('backupEmpty');
    list.appendChild(li);
    return;
  }

  for (const bk of state.backups) {
    const id = typeof bk === 'string' ? bk : bk.id;
    const createdAt = typeof bk === 'object' && bk.createdAt ? bk.createdAt : '';
    const li = document.createElement('li');
    li.className = 'backup-item';

    const meta = document.createElement('div');
    meta.className = 'backup-meta';
    const idEl = document.createElement('span');
    idEl.className = 'backup-id';
    idEl.textContent = id;
    meta.appendChild(idEl);
    if (createdAt) {
      const timeEl = document.createElement('span');
      timeEl.className = 'backup-time';
      timeEl.textContent = createdAt;
      meta.appendChild(timeEl);
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-secondary btn-xs';
    btn.textContent = t('backupRestore');
    btn.addEventListener('click', () => void runRestore(id));

    li.append(meta, btn);
    list.appendChild(li);
  }
}

function renderDoctor(report) {
  const badge = $('doctor-status-badge');
  const summaryEl = $('doctor-summary');
  const checksEl = $('doctor-checks');
  checksEl.innerHTML = '';

  if (!report) return;

  const conflicts = Array.isArray(report.conflicts) ? report.conflicts : [];
  const checks = Array.isArray(report.checks) ? report.checks : [];
  const hasErrors = checks.some((c) => c.status === 'error' || c.level === 'error');
  const hasWarnings = conflicts.length > 0 || checks.some((c) => c.status === 'warn' || c.level === 'warn');

  if (hasErrors) {
    badge.className = 'badge badge-danger';
    badge.textContent = t('doctorError');
  } else if (hasWarnings) {
    badge.className = 'badge badge-warn';
    badge.textContent = t('doctorWarn');
  } else {
    badge.className = 'badge badge-ok';
    badge.textContent = t('doctorOk');
  }

  const ruleTokens = report.ruleBudget?.estimatedTokens ?? Math.ceil((report.ruleBudget?.totalBytes || 0) / BYTES_PER_TOKEN);
  const ctxTokens = report.contextFootprint?.estimatedTokens ?? 0;
  summaryEl.textContent =
    typeof report.summary === 'string'
      ? report.summary
      : `Rules: ~${ruleTokens} tokens | Context: ~${ctxTokens} tokens | Conflicts: ${conflicts.length}`;

  for (const c of conflicts) {
    const li = document.createElement('li');
    li.className = 'conflict-item';
    li.textContent = typeof c === 'string' ? c : (c.message || JSON.stringify(c));
    checksEl.appendChild(li);
  }
  for (const chk of checks) {
    const li = document.createElement('li');
    li.className = 'check-item';
    const label = chk.name || chk.id || 'check';
    const status = chk.status || chk.level || 'info';
    const msg = chk.message || '';
    li.textContent = `[${status.toUpperCase()}] ${label}: ${msg}`;
    checksEl.appendChild(li);
  }
}

async function loadStatus() {
  let res = await apiFetch('/api/status');
  if (res.status === 404) {
    state.apiMode = 'legacy';
    res = await apiFetch('/api/state');
  } else {
    state.apiMode = 'v2';
  }

  if (!res.ok || !res.data) {
    appendLog(`Failed to load status (HTTP ${res.status}): ${res.data?.error || 'unknown error'}`);
    $('env-summary').textContent = `HTTP ${res.status}`;
    return;
  }

  const d = res.data;
  if (d.csrfToken) state.csrfToken = d.csrfToken;
  if (d.version) $('suite-version').textContent = `v${d.version}`;
  if (d.suiteName) $('suite-title').textContent = d.suiteName;

  state.env = d.env || d.environment || {};
  state.catalog = Array.isArray(d.catalog) ? d.catalog : [];
  state.profiles = d.profiles || {};
  state.backups = Array.isArray(d.backups) ? d.backups : [];

  const installedList = Array.isArray(d.installedIds)
    ? d.installedIds
    : Object.keys(d.state?.installed || {});
  state.installedIds = new Set(installedList);

  const disabledList = [];
  if (d.state?.installed && typeof d.state.installed === 'object') {
    for (const [id, meta] of Object.entries(d.state.installed)) {
      if (meta && meta.enabled === false) disabledList.push(id);
    }
  }
  state.disabledIds = new Set(disabledList);

  const plat = state.env.platform || 'unknown';
  const arch = state.env.arch || '';
  const agyVer = state.env.antigravityVersion || 'N/A';
  $('env-summary').textContent = `${plat}/${arch} · Antigravity ${agyVer}`;

  if (state.selectedIds.size === 0) {
    selectProfile(state.activeProfile);
  } else {
    renderComponents();
    void refreshPlan();
  }
  renderBackups();
  if (d.doctor) renderDoctor(d.doctor);
  const allChip = document.querySelector('[data-category="all"]');
  if (allChip) allChip.textContent = `${t('catAll')} (${state.catalog.length})`;
}

async function trackJob(jobId) {
  setJobPill('accent', t('jobRunning'));
  appendLog(`Job started: ${jobId}`);

  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      if (state.activeEventSource) {
        state.activeEventSource.close();
        state.activeEventSource = null;
      }
      setJobPill(ok ? 'ok' : 'danger', ok ? t('jobDone') : t('jobError'));
      resolve(ok);
    };

    const streamUrl = `/api/jobs/${encodeURIComponent(jobId)}/stream`;
    try {
      const es = new EventSource(streamUrl, { withCredentials: true });
      state.activeEventSource = es;
      es.onmessage = (ev) => {
        try {
          const payload = JSON.parse(ev.data);
          if (payload.message) appendLog(payload.message);
          if (payload.type === 'done' || payload.status === 'done') {
            finish(payload.ok !== false);
          } else if (payload.type === 'error' || payload.status === 'error') {
            if (payload.error) appendLog(`ERROR: ${payload.error}`);
            finish(false);
          }
        } catch {
          if (ev.data) appendLog(ev.data);
        }
      };
      es.onerror = () => {
        es.close();
        state.activeEventSource = null;
        void pollJob(jobId).then(finish);
      };
    } catch {
      void pollJob(jobId).then(finish);
    }
  });
}

async function pollJob(jobId) {
  for (let i = 0; i < 120; i += 1) {
    const res = await apiFetch(`/api/jobs/${encodeURIComponent(jobId)}`);
    if (!res.ok || !res.data) return false;
    const job = res.data;
    if (job.status === 'done') {
      appendLog(job.message || `Job ${jobId} completed.`);
      return true;
    }
    if (job.status === 'error') {
      appendLog(`Job ${jobId} failed: ${job.error || 'unknown error'}`);
      return false;
    }
    await new Promise((r) => setTimeout(r, 800));
  }
  return false;
}

async function runAction(action, body = {}) {
  setBusy(true);
  try {
    let res;
    if (state.apiMode === 'v2') {
      res = await apiFetch(`/api/${action}`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      if (res.status === 404) {
        res = await apiFetch('/api/jobs', {
          method: 'POST',
          body: JSON.stringify({ action, ...body }),
        });
      }
    } else {
      res = await apiFetch('/api/jobs', {
        method: 'POST',
        body: JSON.stringify({ action, ...body }),
      });
    }

    if (!res.ok) {
      appendLog(`[${action}] Failed (HTTP ${res.status}): ${res.data?.error || 'unknown error'}`);
      setJobPill('danger', t('jobError'));
      return;
    }

    if (res.data?.jobId) {
      await trackJob(res.data.jobId);
    } else {
      appendLog(`[${action}] Completed.`);
      setJobPill('ok', t('jobDone'));
    }
    await loadStatus();
  } finally {
    setBusy(false);
  }
}

async function runDoctorCheck() {
  setBusy(true);
  try {
    appendLog('Running doctor health check...');
    const res = await apiFetch('/api/doctor');
    if (res.ok && res.data) {
      renderDoctor(res.data);
      appendLog('Doctor check completed.');
      setJobPill('ok', t('jobDone'));
    } else if (res.status === 404) {
      await runAction('doctor', {});
    } else {
      appendLog(`Doctor failed (HTTP ${res.status}): ${res.data?.error || 'unknown error'}`);
      setJobPill('danger', t('jobError'));
    }
  } finally {
    setBusy(false);
  }
}

async function toggleComponent(id, enable) {
  setBusy(true);
  try {
    const endpoint = enable ? '/api/enable' : '/api/disable';
    let res = await apiFetch(endpoint, {
      method: 'POST',
      body: JSON.stringify({ id, components: [id] }),
    });
    if (res.status === 404) {
      res = await apiFetch('/api/plugins/toggle', {
        method: 'POST',
        body: JSON.stringify({ id, enabled: enable }),
      });
    }
    if (!res.ok) {
      appendLog(`Toggle ${id} failed: ${res.data?.error || res.status}`);
    } else {
      appendLog(`${enable ? 'Enabled' : 'Disabled'} ${id}.`);
    }
    await loadStatus();
  } finally {
    setBusy(false);
  }
}

async function runRestore(backupId) {
  if (!window.confirm(t('confirmRestore', backupId))) return;
  await runAction('restore', { backupId, options: { backupId } });
}

function bindEvents() {
  $('lang-zh').addEventListener('click', () => {
    state.lang = 'zh';
    localStorage.setItem('windrise_agy_lang', 'zh');
    applyI18n();
  });
  $('lang-en').addEventListener('click', () => {
    state.lang = 'en';
    localStorage.setItem('windrise_agy_lang', 'en');
    applyI18n();
  });

  for (const btn of document.querySelectorAll('.profile-btn')) {
    btn.addEventListener('click', () => selectProfile(btn.dataset.profile));
  }

  for (const btn of document.querySelectorAll('#category-filters .btn-chip')) {
    btn.addEventListener('click', () => {
      state.activeCategory = btn.dataset.category;
      for (const b of document.querySelectorAll('#category-filters .btn-chip')) {
        b.classList.toggle('active', b === btn);
      }
      renderComponents();
    });
  }

  for (const btn of document.querySelectorAll('#mirror-presets .btn-chip')) {
    btn.addEventListener('click', () => {
      $('mirror-input').value = btn.dataset.mirror || '';
      for (const b of document.querySelectorAll('#mirror-presets .btn-chip')) {
        b.classList.toggle('active', b === btn);
      }
    });
  }

  $('no-codex-metrics').addEventListener('change', () => void refreshPlan());

  $('btn-install').addEventListener('click', () => {
    const components = [...state.selectedIds];
    if (components.length === 0) {
      window.alert(t('noSelectionAlert'));
      return;
    }
    const mirror = $('mirror-input').value.trim();
    const noCodexMetrics = $('no-codex-metrics').checked;
    void runAction('install', {
      profile: state.activeProfile,
      components,
      only: components,
      options: { mirror, noCodexMetrics },
    });
  });

  $('btn-update').addEventListener('click', () => {
    const components = [...state.selectedIds];
    const mirror = $('mirror-input').value.trim();
    void runAction('update', {
      components: components.length > 0 ? components : undefined,
      options: { mirror },
    });
  });

  $('btn-uninstall').addEventListener('click', () => {
    const components = [...state.selectedIds];
    if (components.length === 0) {
      window.alert(t('noSelectionAlert'));
      return;
    }
    if (!window.confirm(t('confirmUninstall', components))) return;
    void runAction('uninstall', { components });
  });

  $('btn-doctor').addEventListener('click', () => void runDoctorCheck());
  $('btn-backup').addEventListener('click', () => void runAction('backup', {}));
  $('btn-refresh').addEventListener('click', () => void loadStatus());
  $('btn-clear-log').addEventListener('click', () => {
    $('log-output').textContent = '';
  });
}

bindEvents();
applyI18n();
void loadStatus();
