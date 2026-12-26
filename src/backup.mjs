/**
 * Atomic file writes, suite state persistence (~/.gemini/windrise-agy/state.json
 * with read-only legacy fallback), backup/restore snapshots, and safe CLI
 * settings.json statusLine merge/removal.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const BACKUP_ID_RE = /^[A-Za-z0-9._-]+$/;
const AGY_STATUSLINE_CMD_RE = /agy-statusline(\.exe)?$/i;
const FORBIDDEN_PROTO_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function getStateFile(paths) {
  return paths.stateFile ?? paths.statePath;
}

function getCliSettingsFile(paths) {
  return paths.cliSettingsFile ?? paths.cliSettingsPath;
}

function getCodexThemeConfigFile(paths) {
  return paths.codexThemeConfigFile ?? paths.codexUserConfigPath;
}

function getAgyVitalsConfigFile(paths) {
  return paths.agyVitalsConfigFile ?? paths.agyStatuslineConfigPath;
}

function getAntigravityConfigFile(paths) {
  return paths.antigravityConfigFile ?? paths.antigravityConfigPath;
}

const SNAPSHOT_TARGETS = [
  { key: 'settings.json', resolve: (paths) => getCliSettingsFile(paths) },
  { key: 'config/config.json', resolve: (paths) => getAntigravityConfigFile(paths) },
  { key: 'codex-theme/user/config.json', resolve: (paths) => getCodexThemeConfigFile(paths) },
  { key: 'agy-statusline/config.json', resolve: (paths) => getAgyVitalsConfigFile(paths) },
  {
    key: 'agy-fast/rules/AGENTS.local.md',
    resolve: (paths) => path.join(paths.pluginsDir, 'agy-fast', 'rules', 'AGENTS.local.md'),
  },
  {
    key: 'agy-memory/rules/AGENTS.local.md',
    resolve: (paths) => path.join(paths.pluginsDir, 'agy-memory', 'rules', 'AGENTS.local.md'),
  },
  { key: 'state.json', resolve: (paths) => getStateFile(paths) },
];

export function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function assertNoProtoPollution(value) {
  if (value === null || typeof value !== 'object') {
    return;
  }
  for (const key of Object.getOwnPropertyNames(value)) {
    if (FORBIDDEN_PROTO_KEYS.has(key)) {
      throw new Error(`Forbidden prototype pollution key: "${key}"`);
    }
    const child = value[key];
    if (child !== null && typeof child === 'object') {
      assertNoProtoPollution(child);
    }
  }
}

/**
 * Atomically write a string or Buffer to disk via temp file + rename in the same directory.
 *
 * @param {string} filePath
 * @param {string | Buffer} content
 */
export function writeFileAtomic(filePath, content) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const suffix = crypto.randomBytes(6).toString('hex');
  const tmpPath = `${filePath}.tmp.${process.pid}.${suffix}`;
  try {
    if (Buffer.isBuffer(content)) {
      fs.writeFileSync(tmpPath, content);
    } else {
      fs.writeFileSync(tmpPath, content, 'utf8');
    }
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup failure
    }
    throw err;
  }
}

function readJsonObjectStrict(filePath, label) {
  if (!filePath || !fs.existsSync(filePath)) {
    return { exists: false, data: null };
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(`Corrupted ${label} JSON parse failure at ${filePath}: ${err.message}`);
  }
  if (!isPlainObject(parsed)) {
    throw new Error(`Invalid ${label} JSON at ${filePath}: expected a JSON object`);
  }
  return { exists: true, data: parsed };
}

function sanitizeLabel(label) {
  if (typeof label !== 'string') {
    return '';
  }
  return label
    .trim()
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/\.{2,}/g, '-')
    .slice(0, 40);
}

function normalizeStateData(data, sourcePath) {
  if (data.installed !== undefined && !isPlainObject(data.installed)) {
    throw new Error(`Invalid state JSON at ${sourcePath}: "installed" must be an object`);
  }
  if (data.managedComponents !== undefined && !isPlainObject(data.managedComponents)) {
    throw new Error(`Invalid state JSON at ${sourcePath}: "managedComponents" must be an object`);
  }
  if (data.managedStatusLine !== undefined && typeof data.managedStatusLine !== 'boolean') {
    throw new Error(`Invalid state JSON at ${sourcePath}: "managedStatusLine" must be a boolean`);
  }

  const mergedInstalled = isPlainObject(data.installed)
    ? { ...(isPlainObject(data.managedComponents) ? data.managedComponents : {}), ...data.installed }
    : isPlainObject(data.managedComponents)
      ? { ...data.managedComponents }
      : {};

  return {
    ...data,
    version: typeof data.version === 'number' ? data.version : 1,
    installed: { ...mergedInstalled },
    managedComponents: { ...mergedInstalled },
    managedStatusLine: Boolean(data.managedStatusLine),
  };
}

/**
 * Read suite state from ~/.gemini/windrise-agy/state.json.
 * Falls back read-only to legacy ~/.gemini/agy-boost/state.json when new state does not exist yet.
 * Throws descriptive Error on malformed JSON.
 *
 * @param {ReturnType<import('./env.mjs').resolvePaths>} paths
 */
export function readKitState(paths) {
  const stateFile = getStateFile(paths);
  const { exists, data } = readJsonObjectStrict(stateFile, 'Windrise AGY Suite state');
  if (exists) {
    return normalizeStateData(data, stateFile);
  }

  const legacyFiles = Array.isArray(paths?.legacyStateFiles) ? paths.legacyStateFiles : [];
  for (const legacyPath of legacyFiles) {
    if (!legacyPath || !fs.existsSync(legacyPath)) {
      continue;
    }
    try {
      const legacy = readJsonObjectStrict(legacyPath, 'legacy state');
      if (legacy.exists && legacy.data) {
        return normalizeStateData(legacy.data, legacyPath);
      }
    } catch {
      // Ignore unreadable legacy state when primary state does not exist yet
    }
  }

  return {
    version: 1,
    installed: {},
    managedComponents: {},
    managedStatusLine: false,
  };
}

/**
 * Atomically persist suite state strictly to ~/.gemini/windrise-agy/state.json.
 *
 * @param {ReturnType<import('./env.mjs').resolvePaths>} paths
 * @param {object} state
 */
export function writeKitState(paths, state) {
  if (!isPlainObject(state)) {
    throw new Error('Suite state must be a plain object');
  }
  assertNoProtoPollution(state);

  const installed = isPlainObject(state.installed)
    ? { ...state.installed }
    : isPlainObject(state.managedComponents)
      ? { ...state.managedComponents }
      : {};

  const normalized = {
    ...state,
    version: typeof state.version === 'number' ? state.version : 1,
    installed,
    managedComponents: { ...installed },
    managedStatusLine: Boolean(state.managedStatusLine),
  };

  writeFileAtomic(getStateFile(paths), `${JSON.stringify(normalized, null, 2)}\n`);
  return normalized;
}

/**
 * Create a timestamped snapshot of all existing tracked config/local-override files.
 *
 * @param {ReturnType<import('./env.mjs').resolvePaths>} paths
 * @param {string} [label]
 * @returns {{ id: string, dir: string, createdAt: string, files: string[] }}
 */
export function createBackup(paths, label) {
  const createdAt = new Date().toISOString();
  const stamp = createdAt.replace(/[:.]/g, '-');
  const safeLabel = sanitizeLabel(label);
  const baseId = safeLabel ? `${stamp}-${safeLabel}` : stamp;

  fs.mkdirSync(paths.backupsDir, { recursive: true });

  let id = baseId;
  let counter = 1;
  while (fs.existsSync(path.join(paths.backupsDir, id))) {
    id = `${baseId}-${counter}`;
    counter += 1;
  }

  const backupDir = path.join(paths.backupsDir, id);
  fs.mkdirSync(backupDir, { recursive: true });

  const files = [];
  for (const target of SNAPSHOT_TARGETS) {
    const srcPath = target.resolve(paths);
    if (!srcPath || !fs.existsSync(srcPath)) {
      continue;
    }
    const content = fs.readFileSync(srcPath);
    const destPath = path.join(backupDir, 'files', ...target.key.split('/'));
    writeFileAtomic(destPath, content);
    files.push(target.key);
  }

  const manifest = {
    id,
    createdAt,
    label: safeLabel || null,
    files,
  };
  writeFileAtomic(path.join(backupDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

  return { id, dir: backupDir, createdAt, files };
}

/**
 * List available backup snapshots, newest first.
 *
 * @param {ReturnType<import('./env.mjs').resolvePaths>} paths
 * @returns {Array<{ id: string, createdAt: string, files: string[] }>}
 */
export function listBackups(paths) {
  if (!paths?.backupsDir || !fs.existsSync(paths.backupsDir)) {
    return [];
  }

  const entries = fs.readdirSync(paths.backupsDir, { withFileTypes: true });
  const backups = [];

  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) {
      continue;
    }
    const backupDir = path.join(paths.backupsDir, entry.name);
    const manifestPath = path.join(backupDir, 'manifest.json');

    const id = entry.name;
    let createdAt = null;
    let files = null;

    if (fs.existsSync(manifestPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        if (isPlainObject(parsed)) {
          if (typeof parsed.createdAt === 'string' && parsed.createdAt.length > 0) {
            createdAt = parsed.createdAt;
          }
          if (Array.isArray(parsed.files)) {
            files = parsed.files.filter((f) => typeof f === 'string');
          }
        }
      } catch {
        // Fall back to filesystem metadata
      }
    }

    if (!createdAt) {
      createdAt = fs.statSync(backupDir).mtime.toISOString();
    }
    if (!files) {
      files = SNAPSHOT_TARGETS
        .filter((target) => fs.existsSync(path.join(backupDir, 'files', ...target.key.split('/'))))
        .map((target) => target.key);
    }

    backups.push({ id, createdAt, files });
  }

  backups.sort((a, b) => {
    if (a.createdAt !== b.createdAt) {
      return b.createdAt.localeCompare(a.createdAt);
    }
    return b.id.localeCompare(a.id);
  });

  return backups;
}

/**
 * Restore all snapshotted files from a specific backup ID.
 *
 * @param {ReturnType<import('./env.mjs').resolvePaths>} paths
 * @param {string} backupId
 * @returns {{ restored: string[] }}
 */
export function restoreBackup(paths, backupId) {
  if (
    typeof backupId !== 'string' ||
    !BACKUP_ID_RE.test(backupId) ||
    backupId === '.' ||
    backupId === '..' ||
    backupId.includes('..')
  ) {
    throw new Error(`Invalid backupId: ${backupId}`);
  }

  const backupsRoot = path.resolve(paths.backupsDir);
  const backupDir = path.resolve(backupsRoot, backupId);
  if (!backupDir.startsWith(`${backupsRoot}${path.sep}`)) {
    throw new Error(`Invalid backupId: ${backupId}`);
  }

  if (!fs.existsSync(backupDir) || !fs.statSync(backupDir).isDirectory()) {
    throw new Error(`Backup not found: ${backupId}`);
  }

  const restored = [];
  for (const target of SNAPSHOT_TARGETS) {
    const snapPath = path.join(backupDir, 'files', ...target.key.split('/'));
    if (!fs.existsSync(snapPath)) {
      continue;
    }
    const targetPath = target.resolve(paths);
    if (!targetPath) {
      continue;
    }
    const content = fs.readFileSync(snapPath);
    writeFileAtomic(targetPath, content);
    restored.push(target.key);
  }

  return { restored };
}

/**
 * Safely merge the agy-statusline statusLine entry into CLI settings.json.
 * Backs up first, preserves all existing keys, and refuses malformed JSON.
 *
 * @param {ReturnType<import('./env.mjs').resolvePaths>} paths
 * @param {string} commandPath
 * @returns {{ changed: boolean, backupId: string | null }}
 */
export function mergeCliStatusLine(paths, commandPath) {
  if (typeof commandPath !== 'string' || commandPath.trim().length === 0) {
    throw new Error('commandPath must be a non-empty string');
  }

  const cliSettingsFile = getCliSettingsFile(paths);
  const state = readKitState(paths);
  const { exists, data } = readJsonObjectStrict(cliSettingsFile, 'CLI settings');
  const existing = exists ? data : {};

  const desiredStatusLine = {
    type: 'command',
    command: commandPath,
    stack_with_default: true,
  };

  const current = existing.statusLine;
  const alreadyMatches =
    isPlainObject(current) &&
    Object.keys(current).length === 3 &&
    current.type === desiredStatusLine.type &&
    current.command === desiredStatusLine.command &&
    current.stack_with_default === desiredStatusLine.stack_with_default;

  if (alreadyMatches) {
    return { changed: false, backupId: null };
  }

  const backup = createBackup(paths, 'statusline-merge');
  const nextSettings = {
    ...existing,
    statusLine: desiredStatusLine,
  };

  writeFileAtomic(cliSettingsFile, `${JSON.stringify(nextSettings, null, 2)}\n`);
  writeKitState(paths, {
    ...state,
    managedStatusLine: true,
  });

  return { changed: true, backupId: backup.id };
}

/**
 * Safely remove the agy-statusline entry from CLI settings.json.
 * Refuses to modify custom user statusLine commands or unmanaged entries (unless force=true for agy-statusline).
 *
 * @param {ReturnType<import('./env.mjs').resolvePaths>} paths
 * @param {{ force?: boolean }} [options]
 * @returns {{ removed: boolean, reason?: string }}
 */
export function removeCliStatusLine(paths, { force = false } = {}) {
  const cliSettingsFile = getCliSettingsFile(paths);
  const state = readKitState(paths);
  const { exists, data } = readJsonObjectStrict(cliSettingsFile, 'CLI settings');

  if (!exists) {
    if (state.managedStatusLine) {
      writeKitState(paths, { ...state, managedStatusLine: false });
    }
    return { removed: false, reason: 'CLI settings.json does not exist' };
  }

  if (!Object.prototype.hasOwnProperty.call(data, 'statusLine')) {
    if (state.managedStatusLine) {
      writeKitState(paths, { ...state, managedStatusLine: false });
    }
    return { removed: false, reason: 'No statusLine entry found in settings.json' };
  }

  const cmd =
    isPlainObject(data.statusLine) && typeof data.statusLine.command === 'string'
      ? data.statusLine.command.trim()
      : '';

  if (!AGY_STATUSLINE_CMD_RE.test(cmd)) {
    return {
      removed: false,
      reason: 'statusLine command does not match agy-statusline; refusing to modify custom user config',
    };
  }

  if (state.managedStatusLine !== true && !force) {
    return {
      removed: false,
      reason: 'statusLine is not recorded as managed by Windrise AGY Suite',
    };
  }

  createBackup(paths, 'statusline-remove');
  const { statusLine: _removed, ...remaining } = data;
  writeFileAtomic(cliSettingsFile, `${JSON.stringify(remaining, null, 2)}\n`);
  writeKitState(paths, { ...state, managedStatusLine: false });

  return { removed: true };
}
