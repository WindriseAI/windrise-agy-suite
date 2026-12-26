/**
 * Full-stack diagnostics engine, 24KB single-file & 20,000-token global rule budget
 * calculator, and 17-component overlap conflict auditor for Windrise AGY Suite.
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

import { CATALOG } from './catalog.mjs';
import { detectEnvironment } from './env.mjs';
import { readKitState, isPlainObject } from './backup.mjs';
import { readCodexThemeConfig, readAgyVitalsConfig } from './theme-config.mjs';

const AGY_STATUSLINE_CMD_RE = /agy-statusline(\.exe)?$/i;
export const SINGLE_FILE_RULE_LIMIT_BYTES = 24 * 1024;
export const GLOBAL_RULE_TOKEN_BUDGET = 20000;
const BYTES_PER_TOKEN = 4;
const INLINE_SKILL_REF_RE = /@\[([A-Za-z0-9_.:-]+)\]/g;
const FRONTMATTER_RE = /^---\r?\n[\s\S]*?\r?\n---/;

function collectMarkdownFiles(baseDir, currentDir = baseDir, acc = []) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (entry.name.startsWith('.')) {
      continue;
    }
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      collectMarkdownFiles(baseDir, fullPath, acc);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
      const rel = path.relative(baseDir, fullPath).split(path.sep).join('/');
      const bytes = fs.statSync(fullPath).size;
      acc.push({ file: rel, bytes });
    }
  }
  return acc;
}

/**
 * Calculate total bytes, estimated tokens, 24KB per-file cap compliance,
 * and 20,000-token global budget status across installed plugins' rules/*.md files.
 *
 * @param {ReturnType<import('./env.mjs').resolvePaths>} paths
 */
export function calculateRuleBudget(paths) {
  if (!paths?.pluginsDir || !fs.existsSync(paths.pluginsDir)) {
    return {
      totalBytes: 0,
      estimatedTokens: 0,
      singleFileLimitBytes: SINGLE_FILE_RULE_LIMIT_BYTES,
      tokenBudgetLimit: GLOBAL_RULE_TOKEN_BUDGET,
      overBudget: false,
      oversizedFiles: [],
      files: [],
    };
  }

  let entries;
  try {
    entries = fs.readdirSync(paths.pluginsDir, { withFileTypes: true });
  } catch {
    return {
      totalBytes: 0,
      estimatedTokens: 0,
      singleFileLimitBytes: SINGLE_FILE_RULE_LIMIT_BYTES,
      tokenBudgetLimit: GLOBAL_RULE_TOKEN_BUDGET,
      overBudget: false,
      oversizedFiles: [],
      files: [],
    };
  }

  entries.sort((a, b) => a.name.localeCompare(b.name));
  const files = [];
  const oversizedFiles = [];
  let totalBytes = 0;

  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) {
      continue;
    }
    const rulesDir = path.join(paths.pluginsDir, entry.name, 'rules');
    if (!fs.existsSync(rulesDir)) {
      continue;
    }
    let stat;
    try {
      stat = fs.statSync(rulesDir);
    } catch {
      continue;
    }
    if (!stat.isDirectory()) {
      continue;
    }

    const mdFiles = collectMarkdownFiles(rulesDir);
    for (const md of mdFiles) {
      totalBytes += md.bytes;
      const item = {
        plugin: entry.name,
        file: md.file,
        bytes: md.bytes,
        exceedsSingleFileLimit: md.bytes > SINGLE_FILE_RULE_LIMIT_BYTES,
      };
      files.push(item);
      if (item.exceedsSingleFileLimit) {
        oversizedFiles.push(item);
      }
    }
  }

  const estimatedTokens = Math.ceil(totalBytes / BYTES_PER_TOKEN);
  return {
    totalBytes,
    estimatedTokens,
    singleFileLimitBytes: SINGLE_FILE_RULE_LIMIT_BYTES,
    tokenBudgetLimit: GLOBAL_RULE_TOKEN_BUDGET,
    overBudget: estimatedTokens > GLOBAL_RULE_TOKEN_BUDGET,
    oversizedFiles,
    files,
  };
}

function measureFrontmatterBytes(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const match = FRONTMATTER_RE.exec(raw);
    return match ? Buffer.byteLength(match[0], 'utf8') : 0;
  } catch {
    return 0;
  }
}

function measureSkillTotalBytes(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const fm = FRONTMATTER_RE.exec(raw);
    if (fm) {
      return Buffer.byteLength(fm[0], 'utf8');
    }
    return Buffer.byteLength(raw, 'utf8');
  } catch {
    return 0;
  }
}

function measureInlinedSkillBytes(pluginRoot, ruleFiles) {
  const seen = new Set();
  let total = 0;
  for (const rf of ruleFiles) {
    let raw = '';
    try {
      raw = fs.readFileSync(path.join(pluginRoot, 'rules', rf.file), 'utf8');
    } catch {
      continue;
    }
    INLINE_SKILL_REF_RE.lastIndex = 0;
    let match;
    while ((match = INLINE_SKILL_REF_RE.exec(raw)) !== null) {
      const skillRef = match[1].includes(':') ? match[1].split(':').pop() : match[1];
      if (!skillRef || seen.has(skillRef)) {
        continue;
      }
      const skillPath = path.join(pluginRoot, 'skills', skillRef, 'SKILL.md');
      if (fs.existsSync(skillPath)) {
        seen.add(skillRef);
        try {
          total += fs.statSync(skillPath).size;
        } catch {
          // Ignore unreadable size
        }
      }
    }
  }
  return total;
}

/**
 * Measure total effective context injection per installed plugin:
 * rules/*.md + @[skill] inlined SKILL.md + skills/agents frontmatter metadata.
 *
 * @param {ReturnType<import('./env.mjs').resolvePaths>} paths
 * @param {{ disabledPluginDirs?: Set<string> }} [options]
 */
export function calculateContextFootprint(paths, { disabledPluginDirs = new Set() } = {}) {
  if (!paths?.pluginsDir || !fs.existsSync(paths.pluginsDir)) {
    return {
      totalBytes: 0,
      estimatedTokens: 0,
      activeBytes: 0,
      activeTokens: 0,
      installedBytes: 0,
      installedTokens: 0,
      plugins: [],
    };
  }

  let entries;
  try {
    entries = fs.readdirSync(paths.pluginsDir, { withFileTypes: true });
  } catch {
    return {
      totalBytes: 0,
      estimatedTokens: 0,
      activeBytes: 0,
      activeTokens: 0,
      installedBytes: 0,
      installedTokens: 0,
      plugins: [],
    };
  }

  entries.sort((a, b) => a.name.localeCompare(b.name));
  const plugins = [];
  let activeBytes = 0;
  let installedBytes = 0;

  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) {
      continue;
    }
    const pluginRoot = path.join(paths.pluginsDir, entry.name);
    const rulesDir = path.join(pluginRoot, 'rules');
    const ruleFiles =
      fs.existsSync(rulesDir) && fs.statSync(rulesDir).isDirectory()
        ? collectMarkdownFiles(rulesDir)
        : [];
    const ruleBytes = ruleFiles.reduce((sum, f) => sum + f.bytes, 0);
    const inlinedBytes = measureInlinedSkillBytes(pluginRoot, ruleFiles);

    let metadataBytes = 0;
    let skillsCount = 0;
    const skillsDir = path.join(pluginRoot, 'skills');
    if (fs.existsSync(skillsDir)) {
      try {
        for (const s of fs.readdirSync(skillsDir, { withFileTypes: true })) {
          if (!s.isDirectory() || s.name.startsWith('.')) continue;
          const skillMd = path.join(skillsDir, s.name, 'SKILL.md');
          if (fs.existsSync(skillMd)) {
            skillsCount += 1;
            metadataBytes += measureSkillTotalBytes(skillMd);
          }
        }
      } catch {
        // Ignore unreadable skills directory
      }
    }

    let agentsCount = 0;
    const agentsDir = path.join(pluginRoot, 'agents');
    if (fs.existsSync(agentsDir)) {
      try {
        for (const a of fs.readdirSync(agentsDir, { withFileTypes: true })) {
          if (!a.isFile() || a.name.startsWith('.') || !a.name.toLowerCase().endsWith('.md')) {
            continue;
          }
          agentsCount += 1;
          metadataBytes += measureFrontmatterBytes(path.join(agentsDir, a.name));
        }
      } catch {
        // Ignore unreadable agents directory
      }
    }

    const totalPluginBytes = ruleBytes + inlinedBytes + metadataBytes;
    const enabled = !disabledPluginDirs.has(entry.name);
    if (totalPluginBytes > 0) {
      installedBytes += totalPluginBytes;
      if (enabled) {
        activeBytes += totalPluginBytes;
      }
      plugins.push({
        plugin: entry.name,
        enabled,
        ruleBytes,
        inlinedBytes,
        metadataBytes,
        totalBytes: totalPluginBytes,
        estimatedTokens: Math.ceil(totalPluginBytes / BYTES_PER_TOKEN),
        skillsCount,
        agentsCount,
      });
    }
  }

  const activeTokens = Math.ceil(activeBytes / BYTES_PER_TOKEN);
  return {
    totalBytes: activeBytes,
    estimatedTokens: activeTokens,
    activeBytes,
    activeTokens,
    installedBytes,
    installedTokens: Math.ceil(installedBytes / BYTES_PER_TOKEN),
    plugins,
  };
}

function readVersionFromDir(dir) {
  if (!dir || !fs.existsSync(dir)) {
    return null;
  }
  for (const filename of ['plugin.json', 'package.json']) {
    const filePath = path.join(dir, filename);
    if (!fs.existsSync(filePath)) {
      continue;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (parsed && typeof parsed.version === 'string' && parsed.version.trim().length > 0) {
        return parsed.version.trim();
      }
    } catch {
      // Ignore unreadable metadata
    }
  }
  return null;
}

function queryAgyPlugins(agyPath, { execSync }) {
  if (!agyPath) {
    return { map: new Map(), warning: null };
  }

  try {
    const res = execSync(agyPath, ['plugin', 'list', '--json']);
    if (!res || res.status !== 0 || typeof res.stdout !== 'string') {
      return { map: new Map(), warning: null };
    }
    const parsed = JSON.parse(res.stdout);
    if (!Array.isArray(parsed)) {
      return { map: new Map(), warning: null };
    }
    const map = new Map();
    for (const item of parsed) {
      if (!isPlainObject(item)) {
        continue;
      }
      if (typeof item.name === 'string' && item.name.length > 0) {
        map.set(item.name, item);
      }
      if (typeof item.path === 'string' && item.path.length > 0) {
        const base = path.basename(item.path);
        if (base && !map.has(base)) {
          map.set(base, item);
        }
      }
    }
    return { map, warning: null };
  } catch {
    return { map: new Map(), warning: null };
  }
}

function readJsonFileSafe(filePath, label) {
  if (!filePath || !fs.existsSync(filePath)) {
    return { exists: false, data: null, error: null };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!isPlainObject(parsed)) {
      return {
        exists: true,
        data: null,
        error: `Invalid ${label} JSON at ${filePath}: expected a JSON object`,
      };
    }
    return { exists: true, data: parsed, error: null };
  } catch (err) {
    return {
      exists: true,
      data: null,
      error: `Malformed ${label} JSON at ${filePath}: ${err.message}`,
    };
  }
}

/**
 * Run non-destructive full-stack health checks, 24KB/20K-token rule budget audit,
 * and 17-component overlap conflict detection.
 *
 * @param {object} [options]
 */
export function runDoctor({
  paths,
  env = process.env,
  platform = process.platform,
  arch = process.arch,
  runSync,
  readFileSync = fs.readFileSync,
  existsSync = fs.existsSync,
} = {}) {
  const derivedHomeDir =
    paths?.homeDir ?? (paths?.geminiDir ? path.dirname(paths.geminiDir) : undefined);
  const execSync =
    runSync ??
    ((cmd, args) => spawnSync(cmd, args, { encoding: 'utf8', env, windowsHide: true }));

  const detectedEnv = detectEnvironment({
    homeDir: derivedHomeDir,
    platform,
    arch,
    env,
    runSync: execSync,
    readFileSync,
    existsSync,
  });

  const effectivePaths = paths ?? detectedEnv.paths;
  const environment = {
    ...detectedEnv,
    paths: effectivePaths,
  };

  const warnings = [];
  const conflicts = [];
  const checks = [];
  let hasActionableError = false;

  checks.push({
    id: 'node-runtime',
    name: 'Node.js Runtime',
    status: environment.nodeOk ? 'ok' : 'error',
    message: environment.nodeOk
      ? `Node.js ${environment.nodeVersion} (>= 20.0.0)`
      : `Node.js >= 20.0.0 is required (detected ${environment.nodeVersion})`,
  });
  if (!environment.nodeOk) {
    warnings.push(`Node.js >= 20.0.0 is required (detected ${environment.nodeVersion}).`);
    hasActionableError = true;
  }

  let state = { version: 1, installed: {}, managedComponents: {}, managedStatusLine: false };
  try {
    state = readKitState(effectivePaths);
    checks.push({
      id: 'suite-state',
      name: 'Windrise AGY Suite State',
      status: 'ok',
      message: `State store healthy (${Object.keys(state.installed || {}).length} tracked component(s))`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    warnings.push(msg);
    checks.push({ id: 'suite-state', name: 'Windrise AGY Suite State', status: 'error', message: msg });
    hasActionableError = true;
  }

  const { map: agyPluginMap } = queryAgyPlugins(environment.agyPath, { execSync });

  let codexConfig = {};
  let codexConfigError = null;
  const codexFile = effectivePaths.codexThemeConfigFile ?? effectivePaths.codexUserConfigPath;
  if (codexFile && fs.existsSync(codexFile)) {
    try {
      codexConfig = readCodexThemeConfig(effectivePaths);
    } catch (err) {
      codexConfigError = err instanceof Error ? err.message : String(err);
      warnings.push(codexConfigError);
      checks.push({ id: 'codex-theme-config', name: 'Codex Theme Config', status: 'error', message: codexConfigError });
      hasActionableError = true;
    }
  }

  let vitalsConfigError = null;
  const vitalsFile = effectivePaths.agyVitalsConfigFile ?? effectivePaths.agyStatuslineConfigPath;
  if (vitalsFile && fs.existsSync(vitalsFile)) {
    try {
      readAgyVitalsConfig(effectivePaths);
    } catch (err) {
      vitalsConfigError = err instanceof Error ? err.message : String(err);
      warnings.push(vitalsConfigError);
      checks.push({ id: 'agy-vitals-config', name: 'AGY Vitals Config', status: 'error', message: vitalsConfigError });
      hasActionableError = true;
    }
  }

  const cliSettings = readJsonFileSafe(
    effectivePaths.cliSettingsFile ?? effectivePaths.cliSettingsPath,
    'CLI settings',
  );
  if (cliSettings.exists && cliSettings.error) {
    warnings.push(cliSettings.error);
    checks.push({ id: 'cli-settings', name: 'CLI Settings', status: 'error', message: cliSettings.error });
    hasActionableError = true;
  }

  const agyConfig = readJsonFileSafe(
    effectivePaths.antigravityConfigFile ?? effectivePaths.antigravityConfigPath,
    'Antigravity config',
  );
  if (agyConfig.exists && agyConfig.error) {
    warnings.push(agyConfig.error);
    checks.push({ id: 'antigravity-config', name: 'Antigravity Config', status: 'error', message: agyConfig.error });
    hasActionableError = true;
  }
  const agyConfigPlugins = isPlainObject(agyConfig.data?.plugins) ? agyConfig.data.plugins : {};

  const disabledPluginDirs = new Set();
  for (const [dirName, cfg] of Object.entries(agyConfigPlugins)) {
    if (isPlainObject(cfg) && cfg.enabled === false) {
      disabledPluginDirs.add(dirName);
    }
  }
  for (const [key, item] of agyPluginMap.entries()) {
    if (item && item.enabled === false) {
      disabledPluginDirs.add(key);
    }
  }
  for (const comp of CATALOG) {
    const meta = state.installed?.[comp.id];
    if (meta && meta.enabled === false && comp.pluginDirName) {
      disabledPluginDirs.add(comp.pluginDirName);
    }
  }

  const statusLineCmd =
    isPlainObject(cliSettings.data?.statusLine) &&
    typeof cliSettings.data.statusLine.command === 'string'
      ? cliSettings.data.statusLine.command.trim()
      : '';
  const hasVitalsStatusLine = AGY_STATUSLINE_CMD_RE.test(statusLineCmd);

  const components = [];
  const activeSet = new Set();

  for (const comp of CATALOG) {
    const stateMeta = state.installed?.[comp.id] ?? null;
    const managedByKit = Boolean(stateMeta);
    const supported = comp.platforms.includes(environment.platform);

    if (comp.id === 'codex-theme') {
      const diskInstalled = fs.existsSync(path.join(effectivePaths.codexThemeDir, 'install.mjs'));
      const installed = diskInstalled || managedByKit;
      const enabled = installed && stateMeta?.enabled !== false;
      if (enabled) activeSet.add(comp.id);

      const version =
        readVersionFromDir(effectivePaths.codexThemeDir) ?? stateMeta?.version ?? null;
      let status = installed ? 'ok' : 'not-installed';
      let details = installed ? 'Installed' : 'Not installed';
      if (codexConfigError) {
        status = 'error';
        details = codexConfigError;
      }

      components.push({
        id: comp.id,
        installed,
        enabled,
        managedByKit,
        version,
        status,
        details,
      });
      continue;
    }

    const pluginDir = path.join(effectivePaths.pluginsDir, comp.pluginDirName);
    const dirExists = fs.existsSync(pluginDir);
    const agyInfo = agyPluginMap.get(comp.pluginDirName) || agyPluginMap.get(comp.id) || null;
    const configPluginEntry = isPlainObject(agyConfigPlugins[comp.pluginDirName])
      ? agyConfigPlugins[comp.pluginDirName]
      : null;
    const isExplicitlyDisabled =
      stateMeta?.enabled === false ||
      (agyInfo ? agyInfo.enabled === false : configPluginEntry?.enabled === false);

    if (comp.id === 'agy-vitals') {
      const cliBinExists =
        fs.existsSync(path.join(effectivePaths.cliDir, 'agy-statusline')) ||
        fs.existsSync(path.join(effectivePaths.cliDir, 'agy-statusline.exe'));
      const installed = dirExists || cliBinExists || Boolean(agyInfo) || managedByKit;
      const enabled = installed && !isExplicitlyDisabled;
      if (enabled) activeSet.add(comp.id);

      const version =
        (typeof agyInfo?.version === 'string' && agyInfo.version) ||
        readVersionFromDir(pluginDir) ||
        stateMeta?.version ||
        null;

      let status = installed ? 'ok' : 'not-installed';
      const detailParts = [];
      if (installed) {
        detailParts.push(dirExists ? 'Desktop plugin present' : 'Tracked in suite state');
        if (cliBinExists) detailParts.push('CLI binary present');
        if (hasVitalsStatusLine) detailParts.push('CLI statusLine configured');
      } else {
        detailParts.push('Not installed');
      }
      if (vitalsConfigError) {
        status = 'error';
        detailParts.push(vitalsConfigError);
      } else if (installed && !enabled) {
        status = 'disabled';
        detailParts.push('Disabled');
      }

      components.push({
        id: comp.id,
        installed,
        enabled,
        managedByKit,
        version,
        status,
        details: detailParts.join('; '),
      });
      continue;
    }

    const installed = dirExists || Boolean(agyInfo) || managedByKit;
    const enabled = installed ? !isExplicitlyDisabled : false;
    if (enabled) activeSet.add(comp.id);

    const version =
      (typeof agyInfo?.version === 'string' && agyInfo.version) ||
      readVersionFromDir(pluginDir) ||
      stateMeta?.version ||
      null;

    let status;
    let details;
    if (!supported && !installed) {
      status = 'unsupported';
      details =
        comp.platforms.length === 1 && comp.platforms[0] === 'darwin'
          ? `macOS only (not supported on ${environment.platform})`
          : `Unsupported platform: ${environment.platform}`;
    } else if (!installed) {
      status = 'not-installed';
      details = 'Not installed';
    } else if (!enabled) {
      status = 'disabled';
      details = comp.onDemand
        ? 'Installed (disabled on demand to save quota)'
        : 'Installed (currently disabled)';
    } else {
      status = 'ok';
      details = dirExists ? 'Installed and enabled' : 'Tracked as installed in suite state';
    }

    components.push({
      id: comp.id,
      installed,
      enabled,
      managedByKit,
      version,
      status,
      details,
    });
  }

  // 17-component matrix conflict audit
  // 1. Appearance/UI layering overlap: agy-powertools + codex-theme
  if (activeSet.has('agy-powertools') && activeSet.has('codex-theme')) {
    const msg =
      'Appearance/i18n overlap: agy-powertools and codex-theme are both active and patch desktop UI appearance. Remediation: keep one and run "windrise-agy disable agy-powertools" or "windrise-agy uninstall --only codex-theme".';
    conflicts.push({
      id: 'appearance-overlap',
      severity: 'warn',
      components: ['agy-powertools', 'codex-theme'],
      message: msg,
      remediation: 'windrise-agy disable agy-powertools',
    });
    warnings.push(msg);
  }

  // 2. Codex-theme metrics telemetry overlap with agy-vitals / agy-powertools / agy-capsule
  const activeTelemetryHud = ['agy-vitals', 'agy-powertools', 'agy-capsule'].filter((id) =>
    activeSet.has(id),
  );
  if (
    activeSet.has('codex-theme') &&
    activeTelemetryHud.length > 0 &&
    codexConfig?.modules?.metrics !== false
  ) {
    const msg = `Telemetry overlap: codex-theme metrics module is active alongside ${activeTelemetryHud.join(', ')}. Remediation: set modules.metrics=false in codex-theme config or reinstall codex-theme with --no-codex-metrics.`;
    conflicts.push({
      id: 'codex-metrics-overlap',
      severity: 'warn',
      components: ['codex-theme', ...activeTelemetryHud],
      message: msg,
      remediation: 'windrise-agy install --only codex-theme --no-codex-metrics --yes',
    });
    warnings.push(msg);
  }

  // 3. Input-bar HUD overlap: agy-capsule + (agy-vitals | agy-powertools)
  const activeHudBars = ['agy-vitals', 'agy-powertools'].filter((id) => activeSet.has(id));
  if (activeSet.has('agy-capsule') && activeHudBars.length > 0) {
    const msg = `HUD telemetry overlap: agy-capsule is active alongside ${activeHudBars.join(', ')}, resulting in duplicate status HUD indicators. Remediation: run "windrise-agy disable agy-capsule" if HUD pills overlap.`;
    conflicts.push({
      id: 'hud-capsule-overlap',
      severity: 'warn',
      components: ['agy-capsule', ...activeHudBars],
      message: msg,
      remediation: 'windrise-agy disable agy-capsule',
    });
    warnings.push(msg);
  }

  // Rule budget & context footprint audit
  const ruleBudget = calculateRuleBudget(effectivePaths);
  const contextFootprint = calculateContextFootprint(effectivePaths, { disabledPluginDirs });

  if (ruleBudget.oversizedFiles.length > 0) {
    const list = ruleBudget.oversizedFiles
      .map((f) => `${f.plugin}/${f.file} (${f.bytes} B)`)
      .join(', ');
    const msg = `Single-file 24 KB rule limit exceeded by: ${list}.`;
    warnings.push(msg);
    checks.push({ id: 'rule-single-file-cap', name: '24 KB Single-File Rule Cap', status: 'warn', message: msg });
  } else {
    checks.push({
      id: 'rule-single-file-cap',
      name: '24 KB Single-File Rule Cap',
      status: 'ok',
      message: 'All rule files are within the 24 KB single-file limit.',
    });
  }

  if (ruleBudget.overBudget || contextFootprint.estimatedTokens > GLOBAL_RULE_TOKEN_BUDGET) {
    const msg = `Global 20,000-token rule budget exceeded (rules: ~${ruleBudget.estimatedTokens} tokens, active context: ~${contextFootprint.estimatedTokens} tokens). Disable on-demand workflow plugins when idle.`;
    warnings.push(msg);
    checks.push({ id: 'rule-global-budget', name: '20K Global Rule Token Budget', status: 'warn', message: msg });
  } else {
    checks.push({
      id: 'rule-global-budget',
      name: '20K Global Rule Token Budget',
      status: 'ok',
      message: `Always-on rules ~${ruleBudget.estimatedTokens} / ${GLOBAL_RULE_TOKEN_BUDGET} tokens (${ruleBudget.totalBytes} B)`,
    });
  }

  for (const compEntry of components) {
    if (compEntry.installed && compEntry.enabled) {
      const catEntry = CATALOG.find((c) => c.id === compEntry.id);
      if (catEntry?.onDemand && catEntry.quotaImpact === 'high') {
        const measured = contextFootprint.plugins.find((p) => p.plugin === catEntry.pluginDirName);
        const bytes = measured?.totalBytes ?? catEntry.estimatedContextBytes ?? catEntry.estimatedRuleBytes;
        const tokens = Math.ceil(bytes / BYTES_PER_TOKEN);
        warnings.push(
          `High-quota on-demand component active: ${catEntry.id} (~${tokens} fixed tokens / ${bytes} B). Run "windrise-agy disable ${catEntry.id}" when not needed.`,
        );
      }
    }
  }

  const installedCount = components.filter((c) => c.installed).length;
  const summary = `Rules: ~${ruleBudget.estimatedTokens} / ${GLOBAL_RULE_TOKEN_BUDGET} tokens | Active Context: ~${contextFootprint.estimatedTokens} tokens | Installed: ${installedCount}/${CATALOG.length} | Conflicts: ${conflicts.length}`;

  return {
    ok: !hasActionableError,
    summary,
    environment,
    components,
    ruleBudget,
    contextFootprint,
    conflicts,
    checks,
    warnings,
  };
}
