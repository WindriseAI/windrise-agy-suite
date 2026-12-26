/**
 * Cross-platform installer, offline bundled-plugin deployer, pluginSubdir resolver,
 * updater, uninstaller, and SHA-256 verifier for Windrise AGY Suite.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { CATALOG, findComponent, getComponent, resolveSelection } from './catalog.mjs';
import {
  normalizeMirrorPrefix,
  rewriteGitHubUrl,
  buildReleaseBaseUrl,
} from './mirror.mjs';
import { resolvePaths, detectEnvironment } from './env.mjs';
import {
  readKitState,
  writeKitState,
  createBackup,
  mergeCliStatusLine,
  removeCliStatusLine,
  writeFileAtomic,
  isPlainObject,
} from './backup.mjs';

const DEFAULT_KIT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHA256_HEX_RE = /^[0-9a-fA-F]{64}$/;
const SHA256_LINE_RE = /^([0-9a-fA-F]{64})\s+\*?(.+)$/;

/**
 * Parse standard sha256sum / shasum -a 256 text content into a filename -> lowercase hex Map.
 *
 * @param {string} content
 * @returns {Map<string, string>}
 */
export function parseSha256Sums(content) {
  const result = new Map();
  if (typeof content !== 'string' || content.length === 0) {
    return result;
  }

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const match = SHA256_LINE_RE.exec(line);
    if (!match) {
      continue;
    }
    const hex = match[1].toLowerCase();
    let filename = match[2].trim();
    if (filename.startsWith('./')) {
      filename = filename.slice(2);
    }
    if (filename.length > 0) {
      result.set(filename, hex);
    }
  }

  return result;
}

/**
 * Synchronously compute SHA-256 of a file on disk and compare in constant time against expectedHex.
 * Throws a descriptive Error on invalid hex or hash mismatch, and returns true when valid.
 *
 * @param {string} filePath
 * @param {string} expectedHex
 * @returns {boolean}
 */
export function verifySha256File(filePath, expectedHex) {
  if (typeof expectedHex !== 'string') {
    throw new Error(`Invalid expected SHA-256 hash for ${filePath}: expected 64-char hex string`);
  }
  const normalizedExpected = expectedHex.trim().toLowerCase();
  if (!SHA256_HEX_RE.test(normalizedExpected)) {
    throw new Error(`Invalid expected SHA-256 hash format for ${filePath}: "${expectedHex}"`);
  }

  const content = fs.readFileSync(filePath);
  const actualHex = crypto.createHash('sha256').update(content).digest('hex');
  const actualBuf = Buffer.from(actualHex, 'hex');
  const expectedBuf = Buffer.from(normalizedExpected, 'hex');

  const matches =
    actualBuf.length === expectedBuf.length && crypto.timingSafeEqual(actualBuf, expectedBuf);
  if (!matches) {
    throw new Error(
      `SHA-256 hash mismatch for ${filePath}: expected ${normalizedExpected}, got ${actualHex}`,
    );
  }
  return true;
}

function defaultRunCmd(cmd, args = [], options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: options.cwd,
      env: options.env ?? process.env,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('error', reject);
    child.on('close', (code) => {
      resolve({ code: code ?? 1, stdout, stderr });
    });
  });
}

async function execCommand(runCmd, cmd, args, options = {}) {
  const res = await runCmd(cmd, args, options);
  const code =
    typeof res?.code === 'number'
      ? res.code
      : typeof res?.status === 'number'
        ? res.status
        : 0;
  return {
    code,
    stdout: typeof res?.stdout === 'string' ? res.stdout : '',
    stderr: typeof res?.stderr === 'string' ? res.stderr : '',
  };
}

function emitEvent(onEvent, payload) {
  if (typeof onEvent === 'function') {
    onEvent({
      ...payload,
      timestamp: new Date().toISOString(),
    });
  }
}

function makeChildEnv(baseEnv, paths, extra = {}) {
  const homeDir = paths.homeDir ?? path.dirname(paths.geminiDir);
  return {
    ...(baseEnv ?? process.env),
    HOME: homeDir,
    USERPROFILE: homeDir,
    ...extra,
  };
}

function readPluginVersion(dir) {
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

function isComponentInstalledOnDisk(comp, paths) {
  if (comp.id === 'codex-theme') {
    return fs.existsSync(path.join(paths.codexThemeDir, 'install.mjs'));
  }
  if (comp.id === 'agy-vitals') {
    return (
      fs.existsSync(path.join(paths.pluginsDir, comp.pluginDirName)) ||
      fs.existsSync(path.join(paths.cliDir, 'agy-statusline')) ||
      fs.existsSync(path.join(paths.cliDir, 'agy-statusline.exe'))
    );
  }
  return comp.pluginDirName !== null && fs.existsSync(path.join(paths.pluginsDir, comp.pluginDirName));
}

function detectInstalledComponentIds(paths, state) {
  const ids = new Set(Object.keys(state?.installed ?? state?.managedComponents ?? {}));
  for (const comp of CATALOG) {
    if (isComponentInstalledOnDisk(comp, paths)) {
      ids.add(comp.id);
    }
  }
  return [...ids];
}

function resolveAgyPath({ agyPath, paths, platform, arch, env, runSync }) {
  if (agyPath !== undefined) {
    return agyPath;
  }
  const homeDir = paths.homeDir ?? path.dirname(paths.geminiDir);
  const detected = detectEnvironment({ homeDir, platform, arch, env, runSync });
  return detected.agyPath;
}

const RETRYABLE_RENAME_CODES = new Set(['EPERM', 'EBUSY', 'EACCES']);

function sleepMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function renameWithRetry(src, dest, { attempts = 5, baseDelayMs = 80 } = {}) {
  let lastErr;
  for (let i = 0; i < attempts; i += 1) {
    try {
      fs.renameSync(src, dest);
      return;
    } catch (err) {
      lastErr = err;
      if (!err || !RETRYABLE_RENAME_CODES.has(err.code) || i === attempts - 1) {
        throw err;
      }
      await sleepMs(baseDelayMs * (i + 1));
    }
  }
  throw lastErr;
}

async function replaceDirectorySafe(srcDir, destDir) {
  const parentDir = path.dirname(destDir);
  fs.mkdirSync(parentDir, { recursive: true });

  const localRulePath = path.join(destDir, 'rules', 'AGENTS.local.md');
  const preservedLocalRule = fs.existsSync(localRulePath) ? fs.readFileSync(localRulePath) : null;

  const suffix = `${process.pid}.${crypto.randomBytes(4).toString('hex')}`;
  const stagingDir = `${destDir}.staging.${suffix}`;
  const backupOldDir = `${destDir}.old.${suffix}`;
  let movedOld = false;

  try {
    fs.cpSync(srcDir, stagingDir, {
      recursive: true,
      filter: (src) => path.basename(src) !== '.git',
    });

    if (preservedLocalRule !== null) {
      const targetLocalRule = path.join(stagingDir, 'rules', 'AGENTS.local.md');
      fs.mkdirSync(path.dirname(targetLocalRule), { recursive: true });
      fs.writeFileSync(targetLocalRule, preservedLocalRule);
    }

    if (fs.existsSync(destDir)) {
      await renameWithRetry(destDir, backupOldDir);
      movedOld = true;
    }

    await renameWithRetry(stagingDir, destDir);

    if (movedOld) {
      try {
        fs.rmSync(backupOldDir, { recursive: true, force: true });
      } catch {
        // Best-effort cleanup of old directory after successful swap
      }
    }
  } catch (err) {
    if (movedOld && !fs.existsSync(destDir) && fs.existsSync(backupOldDir)) {
      try {
        fs.renameSync(backupOldDir, destDir);
      } catch {
        // Ignore rollback failure
      }
    }
    try {
      fs.rmSync(stagingDir, { recursive: true, force: true });
    } catch {
      // Ignore staging cleanup failure
    }
    if (err && RETRYABLE_RENAME_CODES.has(err.code)) {
      throw new Error(
        `${err.message} (Windows file/folder lock — close Antigravity Desktop or tray monitors and retry)`,
      );
    }
    throw err;
  }
}

function readSettingsStatusLine(settingsPath) {
  if (!settingsPath || !fs.existsSync(settingsPath)) {
    return { hasKey: false, command: null };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    if (!isPlainObject(parsed) || !Object.prototype.hasOwnProperty.call(parsed, 'statusLine')) {
      return { hasKey: false, command: null };
    }
    const command =
      isPlainObject(parsed.statusLine) && typeof parsed.statusLine.command === 'string'
        ? parsed.statusLine.command.trim()
        : null;
    return { hasKey: true, command };
  } catch {
    return { hasKey: false, command: null };
  }
}

function findPluginRootOrNull(extractDir, preferredSubdir) {
  if (preferredSubdir) {
    const subCandidate = path.join(extractDir, ...preferredSubdir.split('/'));
    if (fs.existsSync(path.join(subCandidate, 'plugin.json'))) {
      return subCandidate;
    }
  }

  if (fs.existsSync(path.join(extractDir, 'plugin.json'))) {
    return extractDir;
  }

  if (!fs.existsSync(extractDir)) {
    return null;
  }

  const entries = fs.readdirSync(extractDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name === '__MACOSX' || entry.name.startsWith('.')) {
      continue;
    }
    const candidate = path.join(extractDir, entry.name);
    if (fs.existsSync(path.join(candidate, 'plugin.json'))) {
      return candidate;
    }
    if (preferredSubdir) {
      const nestedCandidate = path.join(candidate, ...preferredSubdir.split('/'));
      if (fs.existsSync(path.join(nestedCandidate, 'plugin.json'))) {
        return nestedCandidate;
      }
    }
  }

  return null;
}

function locatePluginRoot(extractDir, preferredSubdir) {
  const root = findPluginRootOrNull(extractDir, preferredSubdir);
  if (!root) {
    const suffix = preferredSubdir ? ` (expected pluginSubdir "${preferredSubdir}")` : '';
    throw new Error(`Directory ${extractDir}${suffix} does not contain a plugin.json manifest`);
  }
  return root;
}

function findFileOneLevel(dir, targetName) {
  const direct = path.join(dir, targetName);
  if (fs.existsSync(direct)) {
    return direct;
  }
  if (!fs.existsSync(dir)) {
    return null;
  }
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === '__MACOSX' || entry.name.startsWith('.')) {
      continue;
    }
    const nested = path.join(dir, entry.name, targetName);
    if (fs.existsSync(nested)) {
      return nested;
    }
  }
  return null;
}

async function downloadToBuffer(fetchImpl, url, headers = {}) {
  const response = await fetchImpl(url, { headers });
  if (!response || !response.ok) {
    const status = response ? response.status : 'unknown';
    throw new Error(`HTTP download failed (${status}) for ${url}`);
  }
  const ab = await response.arrayBuffer();
  return Buffer.from(ab);
}

async function extractZip(zipPath, extractDir, { platform, runCmd, env }) {
  fs.mkdirSync(extractDir, { recursive: true });

  if (platform !== 'win32') {
    const res = await execCommand(runCmd, 'unzip', ['-q', zipPath, '-d', extractDir], { env });
    if (res.code !== 0) {
      throw new Error(`Failed to extract ${zipPath} with unzip: ${res.stderr || res.stdout}`);
    }
    return;
  }

  let tarErr = null;
  try {
    const tarRes = await execCommand(runCmd, 'tar', ['-xf', zipPath, '-C', extractDir], { env });
    if (tarRes.code === 0) {
      return;
    }
    tarErr = tarRes.stderr || tarRes.stdout || `tar exited with code ${tarRes.code}`;
  } catch (err) {
    tarErr = err.message;
  }

  const psEnv = {
    ...(env ?? process.env),
    WINDRISE_AGY_ZIP_SRC: zipPath,
    WINDRISE_AGY_ZIP_DEST: extractDir,
  };
  const psRes = await execCommand(
    runCmd,
    'powershell',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      'Expand-Archive -LiteralPath $env:WINDRISE_AGY_ZIP_SRC -DestinationPath $env:WINDRISE_AGY_ZIP_DEST -Force',
    ],
    { env: psEnv },
  );
  if (psRes.code !== 0) {
    throw new Error(
      `Failed to extract ${zipPath} on Windows (tar: ${tarErr}; Expand-Archive: ${psRes.stderr || psRes.stdout})`,
    );
  }
}

function isGitMissingError(errOrMessage) {
  if (!errOrMessage) {
    return false;
  }
  if (typeof errOrMessage === 'object' && errOrMessage.code === 'ENOENT') {
    return true;
  }
  const msg = typeof errOrMessage === 'string' ? errOrMessage : (errOrMessage.message ?? '');
  return /\bENOENT\b|not recognized as an internal or external command|command not found/i.test(msg);
}

function locateArchiveRoot(extractDir) {
  if (
    fs.existsSync(path.join(extractDir, 'plugin.json')) ||
    fs.existsSync(path.join(extractDir, 'install.mjs')) ||
    fs.existsSync(path.join(extractDir, 'scripts', 'install.mjs'))
  ) {
    return extractDir;
  }
  const entries = fs
    .readdirSync(extractDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== '__MACOSX' && !entry.name.startsWith('.'));
  if (entries.length === 1) {
    return path.join(extractDir, entries[0].name);
  }
  return locatePluginRoot(extractDir);
}

async function downloadGitHubArchiveFallback(
  repo,
  destDir,
  { mirrorPrefix, runCmd, fetchImpl, platform, env, onEvent, componentId },
) {
  emitEvent(onEvent, {
    type: 'warning',
    componentId,
    message: `git not found; downloading GitHub ZIP archive for ${repo}...`,
  });

  const scratchDir = fs.mkdtempSync(path.join(os.tmpdir(), 'windrise-agy-zipclone-'));
  try {
    let zipBuffer = null;
    let lastError = null;
    for (const branch of ['main', 'master']) {
      const zipUrl = rewriteGitHubUrl(
        `https://github.com/${repo}/archive/refs/heads/${branch}.zip`,
        mirrorPrefix,
      );
      try {
        zipBuffer = await downloadToBuffer(fetchImpl, zipUrl);
        break;
      } catch (err) {
        lastError = err;
      }
    }

    if (!zipBuffer) {
      throw lastError ?? new Error(`Failed to download GitHub archive for ${repo}`);
    }

    const zipPath = path.join(scratchDir, 'repo.zip');
    const extractDir = path.join(scratchDir, 'extracted');
    fs.writeFileSync(zipPath, zipBuffer);
    await extractZip(zipPath, extractDir, { platform, runCmd, env });

    const rootDir = locateArchiveRoot(extractDir);
    fs.mkdirSync(path.dirname(destDir), { recursive: true });
    fs.cpSync(rootDir, destDir, { recursive: true });
    return `archive:${repo}`;
  } finally {
    fs.rmSync(scratchDir, { recursive: true, force: true });
  }
}

async function shallowClone(
  repo,
  destDir,
  { mirrorPrefix, runCmd, fetchImpl, cloneRepoImpl, platform, env, onEvent, componentId },
) {
  const repoUrl = rewriteGitHubUrl(`https://github.com/${repo}.git`, mirrorPrefix);
  if (typeof cloneRepoImpl === 'function') {
    await cloneRepoImpl(repoUrl, destDir, { repo, mirrorPrefix, componentId });
    return repoUrl;
  }

  try {
    const res = await execCommand(runCmd, 'git', ['clone', '--depth', '1', repoUrl, destDir], { env });
    if (res.code === 0) {
      return repoUrl;
    }
    const errText = res.stderr || res.stdout || `exit code ${res.code}`;
    if (isGitMissingError(errText)) {
      return await downloadGitHubArchiveFallback(repo, destDir, {
        mirrorPrefix,
        runCmd,
        fetchImpl,
        platform,
        env,
        onEvent,
        componentId,
      });
    }
    throw new Error(`git clone failed for ${repo}: ${errText}`);
  } catch (err) {
    if (isGitMissingError(err)) {
      return await downloadGitHubArchiveFallback(repo, destDir, {
        mirrorPrefix,
        runCmd,
        fetchImpl,
        platform,
        env,
        onEvent,
        componentId,
      });
    }
    throw err;
  }
}

function validatePluginManifestOnDisk(pluginDir, componentId) {
  const manifestPath = path.join(pluginDir, 'plugin.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Missing plugin.json for ${componentId} at ${manifestPath}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (err) {
    throw new Error(`Malformed plugin.json for ${componentId}: ${err.message}`);
  }
  if (!isPlainObject(parsed) || typeof parsed.name !== 'string' || !parsed.name.trim()) {
    throw new Error(`Invalid plugin.json for ${componentId}: missing "name" string`);
  }
}

async function validateAndEnablePlugin(pluginDirName, pluginDir, { agyPath, runCmd, env }) {
  validatePluginManifestOnDisk(pluginDir, pluginDirName);

  if (!agyPath) {
    return {
      cliValidation: 'skipped',
      warnings: [
        `agy CLI not found: skipped CLI validation for ${pluginDirName}. Antigravity Desktop will auto-discover the plugin on next launch.`,
      ],
    };
  }

  const warnings = [];
  let cliValidation = 'passed';
  try {
    const valRes = await execCommand(runCmd, agyPath, ['plugin', 'validate', pluginDir], { env });
    if (valRes.code !== 0) {
      cliValidation = 'warning';
      warnings.push(
        `agy plugin validate reported non-zero status for ${pluginDirName}: ${(valRes.stderr || valRes.stdout || '').trim()}`,
      );
    }
    const enableRes = await execCommand(runCmd, agyPath, ['plugin', 'enable', pluginDirName], {
      env,
    });
    if (enableRes.code !== 0) {
      warnings.push(
        `agy plugin enable reported non-zero status for ${pluginDirName}: ${(enableRes.stderr || enableRes.stdout || '').trim()}`,
      );
    }
  } catch (err) {
    cliValidation = 'skipped';
    warnings.push(`agy CLI invocation skipped for ${pluginDirName}: ${err.message}`);
  }

  return { cliValidation, warnings };
}

function resolveBundledSourceDir(comp, kitRoot = DEFAULT_KIT_ROOT) {
  if (!kitRoot || !comp?.id) {
    return null;
  }
  if (comp.bundledPath) {
    const explicitDir = path.join(kitRoot, ...comp.bundledPath.split('/'));
    if (fs.existsSync(path.join(explicitDir, 'plugin.json'))) {
      return explicitDir;
    }
    return explicitDir;
  }
  const legacyDir = path.join(kitRoot, 'bundled', comp.id);
  if (fs.existsSync(path.join(legacyDir, 'plugin.json'))) {
    return legacyDir;
  }
  return null;
}

function buildPlannedInstallActions(
  comp,
  { mirrorPrefix, codexModules, platform, arch, paths, agyPath, kitRoot = DEFAULT_KIT_ROOT },
) {
  const actions = [];
  const cliSettingsFile = paths.cliSettingsFile ?? paths.cliSettingsPath;

  if (comp.strategy === 'bundled-plugin') {
    const bundledDir = resolveBundledSourceDir(comp, kitRoot);
    const targetDir = path.join(paths.pluginsDir, comp.pluginDirName);
    actions.push(`copy offline bundled plugin (${bundledDir}) -> ${targetDir}`);
    if (agyPath) {
      actions.push(`agy plugin validate ${targetDir}`);
      actions.push(`agy plugin enable ${comp.pluginDirName}`);
    } else {
      actions.push('skip agy CLI validation (agy CLI not found; Desktop auto-discovery)');
    }
  } else if (comp.strategy === 'script-node') {
    const repoUrl = rewriteGitHubUrl(`https://github.com/${comp.upstreamRepo}.git`, mirrorPrefix);
    actions.push(`git clone --depth 1 ${repoUrl}`);
    actions.push('node scripts/install.mjs install');
  } else if (comp.strategy === 'plugin-copy') {
    const targetDir = path.join(paths.pluginsDir, comp.pluginDirName);
    const repoUrl = rewriteGitHubUrl(`https://github.com/${comp.upstreamRepo}.git`, mirrorPrefix);
    actions.push(`git clone --depth 1 ${repoUrl}`);
    if (comp.pluginSubdir) {
      actions.push(`locate subdir "${comp.pluginSubdir}" & copy plugin -> ${targetDir}`);
    } else {
      actions.push(`copy plugin (strip .git) -> ${targetDir}`);
    }
    if (agyPath) {
      actions.push(`agy plugin validate ${targetDir}`);
      actions.push(`agy plugin enable ${comp.pluginDirName}`);
    } else {
      actions.push('skip agy CLI validation (agy CLI not found; Desktop auto-discovery)');
    }
  } else if (comp.strategy === 'release-zip') {
    const pinnedTag = comp.pinnedReleaseTag || 'v1.5.2';
    const pinnedAsset = comp.pinnedAsset || 'antigravity-sidecar-studio-v1.5.2-offline.zip';
    const pinnedUrl = `${buildReleaseBaseUrl(comp.upstreamRepo, pinnedTag, mirrorPrefix)}/${pinnedAsset}`;
    const targetDir = path.join(paths.pluginsDir, comp.pluginDirName);
    if (mirrorPrefix) {
      actions.push(`download pinned release via mirror: ${pinnedUrl}`);
    } else {
      actions.push(`resolve latest release via GitHub API (fallback ${pinnedUrl})`);
    }
    actions.push(`extract release zip -> ${targetDir}`);
    if (agyPath) {
      actions.push(`agy plugin validate ${targetDir}`);
      actions.push(`agy plugin enable ${comp.pluginDirName}`);
    } else {
      actions.push('skip agy CLI validation (agy CLI not found; Desktop auto-discovery)');
    }
  } else if (comp.strategy === 'agy-vitals') {
    const releaseBase = buildReleaseBaseUrl(comp.upstreamRepo, 'latest', mirrorPrefix);
    if (platform === 'win32') {
      if (arch === 'arm64') {
        actions.push('note: Windows arm64 uses agy-statusline-windows-x64.zip under x64 emulation');
      }
      actions.push(`download ${releaseBase}/SHA256SUMS.txt`);
      actions.push(`download & verify SHA-256: ${releaseBase}/agy-desktop-status-plugin.zip`);
      actions.push(`download & verify SHA-256: ${releaseBase}/agy-statusline-windows-x64.zip`);
      actions.push('extract archives & run bundled install.ps1');
      actions.push(
        `merge statusLine (${path.join(paths.cliDir, 'agy-statusline.exe')}) into ${cliSettingsFile}`,
      );
    } else {
      const scriptUrl = rewriteGitHubUrl(
        `https://raw.githubusercontent.com/${comp.upstreamRepo}/main/install.sh`,
        mirrorPrefix,
      );
      actions.push(`download ${scriptUrl}`);
      actions.push(
        mirrorPrefix
          ? `run install.sh with AGY_STATUSLINE_RELEASE_BASE=${releaseBase}`
          : 'run install.sh',
      );
      actions.push(
        `merge statusLine (${path.join(paths.cliDir, 'agy-statusline')}) into ${cliSettingsFile}`,
      );
    }
  } else if (comp.strategy === 'codex-theme') {
    const repoUrl = rewriteGitHubUrl(`https://github.com/${comp.upstreamRepo}.git`, mirrorPrefix);
    const modulesArg = codexModules.join(',');
    actions.push(`git clone --depth 1 ${repoUrl}`);
    actions.push(`node --disable-warning=ExperimentalWarning install.mjs install --only ${modulesArg}`);
  }
  return actions;
}

async function resolveSidecarZipUrl(comp, { mirrorPrefix, fetchImpl }) {
  const pinnedTag = comp.pinnedReleaseTag || 'v1.5.2';
  const pinnedAsset = comp.pinnedAsset || 'antigravity-sidecar-studio-v1.5.2-offline.zip';
  const pinnedUrl = `${buildReleaseBaseUrl(comp.upstreamRepo, pinnedTag, mirrorPrefix)}/${pinnedAsset}`;

  if (mirrorPrefix) {
    return { url: pinnedUrl, warnings: [] };
  }

  try {
    const apiUrl = `https://api.github.com/repos/${comp.upstreamRepo}/releases/latest`;
    const response = await fetchImpl(apiUrl, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'windrise-agy-suite',
      },
    });
    if (response && response.ok) {
      const release = await response.json();
      const assets = Array.isArray(release?.assets) ? release.assets : [];
      const offlineAsset =
        assets.find((a) => typeof a?.name === 'string' && /-offline\.zip$/i.test(a.name)) ||
        assets.find((a) => typeof a?.name === 'string' && /\.zip$/i.test(a.name));
      if (
        offlineAsset &&
        typeof offlineAsset.browser_download_url === 'string' &&
        /^https:\/\//.test(offlineAsset.browser_download_url)
      ) {
        return { url: offlineAsset.browser_download_url, warnings: [] };
      }
    }
  } catch {
    // Fall back to pinned release URL
  }

  return {
    url: pinnedUrl,
    warnings: [`GitHub Releases API lookup failed for ${comp.id}; falling back to pinned ${pinnedTag}.`],
  };
}

async function installSingleComponent(
  comp,
  {
    mirrorPrefix,
    codexModules,
    paths,
    platform,
    arch,
    agyPath,
    childEnv,
    runCmd,
    fetchImpl,
    cloneRepoImpl,
    onEvent,
    kitRoot = DEFAULT_KIT_ROOT,
  },
) {
  const warnings = [];
  let cliValidation = null;
  let version = null;

  // 100% offline bundled-plugin path (zero network, zero git, zero temp clone needed)
  if (comp.strategy === 'bundled-plugin') {
    const bundledDir = resolveBundledSourceDir(comp, kitRoot);
    if (!bundledDir || !fs.existsSync(path.join(bundledDir, 'plugin.json'))) {
      throw new Error(
        `Bundled plugin source for ${comp.id} not found at ${bundledDir ?? comp.bundledPath}`,
      );
    }
    const targetDir = path.join(paths.pluginsDir, comp.pluginDirName);
    emitEvent(onEvent, {
      type: 'log',
      componentId: comp.id,
      message: `Installing ${comp.id} offline from bundled ${comp.bundledPath || bundledDir}...`,
    });
    await replaceDirectorySafe(bundledDir, targetDir);
    const val = await validateAndEnablePlugin(comp.pluginDirName, targetDir, {
      agyPath,
      runCmd,
      env: childEnv,
    });
    cliValidation = val.cliValidation;
    warnings.push(...val.warnings);
    version = readPluginVersion(targetDir);
    return { version, cliValidation, warnings };
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `windrise-agy-${comp.id}-`));
  try {
    if (comp.strategy === 'script-node') {
      const repoDir = path.join(tmpDir, 'repo');
      emitEvent(onEvent, { type: 'log', componentId: comp.id, message: `Cloning ${comp.upstreamRepo}...` });
      await shallowClone(comp.upstreamRepo, repoDir, {
        mirrorPrefix,
        runCmd,
        fetchImpl,
        cloneRepoImpl,
        platform,
        env: childEnv,
        onEvent,
        componentId: comp.id,
      });

      const installScript = path.join(repoDir, 'scripts', 'install.mjs');
      emitEvent(onEvent, { type: 'log', componentId: comp.id, message: 'Running scripts/install.mjs install...' });
      const res = await execCommand(runCmd, process.execPath, [installScript, 'install'], {
        cwd: repoDir,
        env: childEnv,
      });
      if (res.code !== 0) {
        throw new Error(`scripts/install.mjs failed for ${comp.id}: ${res.stderr || res.stdout}`);
      }
      version = readPluginVersion(path.join(paths.pluginsDir, comp.pluginDirName));
      return { version, cliValidation: 'delegated', warnings };
    }

    if (comp.strategy === 'plugin-copy') {
      const targetDir = path.join(paths.pluginsDir, comp.pluginDirName);
      const repoDir = path.join(tmpDir, 'repo');
      emitEvent(onEvent, { type: 'log', componentId: comp.id, message: `Cloning ${comp.upstreamRepo}...` });
      await shallowClone(comp.upstreamRepo, repoDir, {
        mirrorPrefix,
        runCmd,
        fetchImpl,
        cloneRepoImpl,
        platform,
        env: childEnv,
        onEvent,
        componentId: comp.id,
      });

      const pluginSourceDir = locatePluginRoot(repoDir, comp.pluginSubdir);
      await replaceDirectorySafe(pluginSourceDir, targetDir);

      const val = await validateAndEnablePlugin(comp.pluginDirName, targetDir, {
        agyPath,
        runCmd,
        env: childEnv,
      });
      cliValidation = val.cliValidation;
      warnings.push(...val.warnings);
      version = readPluginVersion(targetDir);
      return { version, cliValidation, warnings };
    }

    if (comp.strategy === 'release-zip') {
      const resolved = await resolveSidecarZipUrl(comp, { mirrorPrefix, fetchImpl });
      warnings.push(...resolved.warnings);
      emitEvent(onEvent, { type: 'log', componentId: comp.id, message: `Downloading ${resolved.url}...` });
      const zipBuffer = await downloadToBuffer(fetchImpl, resolved.url);
      const zipPath = path.join(tmpDir, 'release.zip');
      fs.writeFileSync(zipPath, zipBuffer);

      const extractDir = path.join(tmpDir, 'extracted');
      await extractZip(zipPath, extractDir, { platform, runCmd, env: childEnv });
      const pluginRoot = locatePluginRoot(extractDir, comp.pluginSubdir);
      const targetDir = path.join(paths.pluginsDir, comp.pluginDirName);
      await replaceDirectorySafe(pluginRoot, targetDir);

      const val = await validateAndEnablePlugin(comp.pluginDirName, targetDir, {
        agyPath,
        runCmd,
        env: childEnv,
      });
      cliValidation = val.cliValidation;
      warnings.push(...val.warnings);
      version = readPluginVersion(targetDir);
      return { version, cliValidation, warnings };
    }

    if (comp.strategy === 'agy-vitals') {
      const releaseBase = buildReleaseBaseUrl(comp.upstreamRepo, 'latest', mirrorPrefix);
      const cliSettingsFile = paths.cliSettingsFile ?? paths.cliSettingsPath;
      const hadStatusLineBefore = readSettingsStatusLine(cliSettingsFile).hasKey;

      if (platform !== 'win32') {
        const scriptUrl = rewriteGitHubUrl(
          `https://raw.githubusercontent.com/${comp.upstreamRepo}/main/install.sh`,
          mirrorPrefix,
        );
        emitEvent(onEvent, { type: 'log', componentId: comp.id, message: `Downloading ${scriptUrl}...` });
        const scriptBuf = await downloadToBuffer(fetchImpl, scriptUrl);
        const scriptPath = path.join(tmpDir, 'install.sh');
        fs.writeFileSync(scriptPath, scriptBuf);

        const scriptEnv = mirrorPrefix
          ? { ...childEnv, AGY_STATUSLINE_RELEASE_BASE: releaseBase }
          : { ...childEnv };
        const res = await execCommand(runCmd, 'sh', [scriptPath], { cwd: tmpDir, env: scriptEnv });
        if (res.code !== 0) {
          throw new Error(`agy-vitals install.sh failed: ${res.stderr || res.stdout}`);
        }
      } else {
        if (arch === 'arm64') {
          const note =
            'Windows arm64 detected: using agy-statusline-windows-x64.zip (runs via Windows 11 x64 emulation).';
          warnings.push(note);
          emitEvent(onEvent, { type: 'warning', componentId: comp.id, message: note });
        }

        const sumsUrl = `${releaseBase}/SHA256SUMS.txt`;
        const pluginAsset = 'agy-desktop-status-plugin.zip';
        const cliAsset = 'agy-statusline-windows-x64.zip';

        emitEvent(onEvent, { type: 'log', componentId: comp.id, message: `Downloading ${sumsUrl}...` });
        const sumsBuf = await downloadToBuffer(fetchImpl, sumsUrl);
        const sumsMap = parseSha256Sums(sumsBuf.toString('utf8'));

        const pluginExpected = sumsMap.get(pluginAsset);
        const cliExpected = sumsMap.get(cliAsset);
        if (!pluginExpected || !cliExpected) {
          throw new Error(
            `SHA-256 verification failed: missing checksum entry for ${!pluginExpected ? pluginAsset : cliAsset} in SHA256SUMS.txt`,
          );
        }

        const pluginZipPath = path.join(tmpDir, pluginAsset);
        const cliZipPath = path.join(tmpDir, cliAsset);
        fs.writeFileSync(pluginZipPath, await downloadToBuffer(fetchImpl, `${releaseBase}/${pluginAsset}`));
        fs.writeFileSync(cliZipPath, await downloadToBuffer(fetchImpl, `${releaseBase}/${cliAsset}`));

        verifySha256File(pluginZipPath, pluginExpected);
        verifySha256File(cliZipPath, cliExpected);

        const pluginExtractDir = path.join(tmpDir, 'plugin');
        const cliExtractDir = path.join(tmpDir, 'cli');
        await extractZip(pluginZipPath, pluginExtractDir, { platform, runCmd, env: childEnv });
        await extractZip(cliZipPath, cliExtractDir, { platform, runCmd, env: childEnv });

        const installPs1 =
          findFileOneLevel(cliExtractDir, 'install.ps1') ||
          findFileOneLevel(pluginExtractDir, 'install.ps1');
        const pluginRoot = findPluginRootOrNull(pluginExtractDir);
        const extractedExe = findFileOneLevel(cliExtractDir, 'agy-statusline.exe');

        if (!installPs1 && !pluginRoot && !extractedExe) {
          throw new Error(
            'Extracted agy-vitals Windows archives did not contain install.ps1, plugin.json, or agy-statusline.exe',
          );
        }

        if (installPs1) {
          const psRes = await execCommand(
            runCmd,
            'powershell',
            ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', installPs1],
            { cwd: path.dirname(installPs1), env: childEnv },
          );
          if (psRes.code !== 0) {
            throw new Error(`agy-vitals install.ps1 failed: ${psRes.stderr || psRes.stdout}`);
          }
        }

        const targetDir = path.join(paths.pluginsDir, comp.pluginDirName);
        const installedByScript =
          Boolean(installPs1) && fs.existsSync(path.join(targetDir, 'plugin.json'));

        if (!installedByScript && pluginRoot) {
          await replaceDirectorySafe(pluginRoot, targetDir);
        }

        if (fs.existsSync(path.join(targetDir, 'plugin.json'))) {
          const val = await validateAndEnablePlugin(comp.pluginDirName, targetDir, {
            agyPath,
            runCmd,
            env: childEnv,
          });
          cliValidation = val.cliValidation;
          warnings.push(...val.warnings);
        }

        if (extractedExe) {
          const targetExe = path.join(paths.cliDir, 'agy-statusline.exe');
          writeFileAtomic(targetExe, fs.readFileSync(extractedExe));
        }
      }

      const cliBinName = platform === 'win32' ? 'agy-statusline.exe' : 'agy-statusline';
      const statusLineCommand = path.join(paths.cliDir, cliBinName);
      mergeCliStatusLine(paths, statusLineCommand);

      if (!hadStatusLineBefore) {
        const afterStatusLine = readSettingsStatusLine(cliSettingsFile);
        if (afterStatusLine.hasKey && afterStatusLine.command === statusLineCommand) {
          const currentState = readKitState(paths);
          if (currentState.managedStatusLine !== true) {
            writeKitState(paths, { ...currentState, managedStatusLine: true });
          }
        }
      }

      version = readPluginVersion(path.join(paths.pluginsDir, comp.pluginDirName));
      return { version, cliValidation: cliValidation ?? 'delegated', warnings };
    }

    if (comp.strategy === 'codex-theme') {
      const repoDir = path.join(tmpDir, 'repo');
      emitEvent(onEvent, { type: 'log', componentId: comp.id, message: `Cloning ${comp.upstreamRepo}...` });
      await shallowClone(comp.upstreamRepo, repoDir, {
        mirrorPrefix,
        runCmd,
        fetchImpl,
        cloneRepoImpl,
        platform,
        env: childEnv,
        onEvent,
        componentId: comp.id,
      });

      const installScript = path.join(repoDir, 'install.mjs');
      const modulesArg = (codexModules.length > 0 ? codexModules : ['theme', 'i18n', 'metrics', 'fixes']).join(',');
      emitEvent(onEvent, {
        type: 'log',
        componentId: comp.id,
        message: `Running codex-theme install.mjs install --only ${modulesArg}...`,
      });
      const res = await execCommand(
        runCmd,
        process.execPath,
        ['--disable-warning=ExperimentalWarning', installScript, 'install', '--only', modulesArg],
        { cwd: repoDir, env: childEnv },
      );
      if (res.code !== 0) {
        throw new Error(`codex-theme install.mjs failed: ${res.stderr || res.stdout}`);
      }
      version = readPluginVersion(paths.codexThemeDir) ?? readPluginVersion(repoDir);
      return { version, cliValidation: 'not-applicable', warnings, modules: [...codexModules] };
    }

    throw new Error(`Unsupported install strategy "${comp.strategy}" for component "${comp.id}"`);
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore temp cleanup failure
    }
  }
}

function normalizeSelection(inputSelection, { paths, platform, state }) {
  const installedIds = detectInstalledComponentIds(paths, state);
  const preSelectedList = inputSelection?.components ?? inputSelection?.selected;

  if (inputSelection && Array.isArray(preSelectedList)) {
    const selected = preSelectedList.map((item) =>
      typeof item === 'string' ? getComponent(item) : item,
    );

    let codexModules = Array.isArray(inputSelection.codexModules)
      ? [...inputSelection.codexModules]
      : [];
    const warnings = Array.isArray(inputSelection.warnings) ? [...inputSelection.warnings] : [];
    const hasCodex = selected.some((c) => c.id === 'codex-theme');
    const hasTelemetryPartner = ['agy-vitals', 'agy-powertools', 'agy-capsule'].some(
      (id) => selected.some((c) => c.id === id) || installedIds.includes(id),
    );

    if (hasCodex) {
      if (codexModules.length === 0) {
        codexModules = hasTelemetryPartner
          ? ['theme', 'i18n', 'fixes']
          : ['theme', 'i18n', 'metrics', 'fixes'];
      } else if (hasTelemetryPartner && codexModules.includes('metrics')) {
        codexModules = codexModules.filter((mod) => mod !== 'metrics');
      }
    }

    return {
      components: selected,
      selected,
      skipped: Array.isArray(inputSelection.skipped) ? inputSelection.skipped : [],
      warnings,
      codexModules,
    };
  }

  if (isPlainObject(inputSelection)) {
    return resolveSelection({ ...inputSelection, platform, installedIds });
  }

  return resolveSelection({ profile: 'full', platform, installedIds });
}

/**
 * Install selected Windrise AGY Suite components.
 *
 * @param {object} [options]
 */
export async function installComponents({
  plan,
  selection,
  mirror = '',
  dryRun = false,
  paths,
  env = process.env,
  platform = process.platform,
  arch = process.arch,
  agyPath,
  runCmd = defaultRunCmd,
  fetchImpl = globalThis.fetch,
  cloneRepoImpl,
  runSync,
  repoRoot,
  kitRoot,
  onEvent,
  _backupLabel = 'install',
  _preserveOwnership = false,
} = {}) {
  const effectiveKitRoot = repoRoot ?? kitRoot ?? DEFAULT_KIT_ROOT;
  const effectivePaths = paths ?? resolvePaths({ env, platform });
  const mirrorPrefix = normalizeMirrorPrefix(mirror);
  const initialState = readKitState(effectivePaths);
  const resolved = normalizeSelection(plan ?? selection, {
    paths: effectivePaths,
    platform,
    state: initialState,
  });

  const resolvedAgyPath = resolveAgyPath({
    agyPath,
    paths: effectivePaths,
    platform,
    arch,
    env,
    runSync,
  });

  emitEvent(onEvent, {
    type: 'start',
    message: dryRun
      ? `Dry-run ${_backupLabel} for ${resolved.selected.length} component(s)`
      : `Starting ${_backupLabel} for ${resolved.selected.length} component(s)`,
  });

  const results = [];
  for (const item of resolved.skipped) {
    results.push({
      id: item.id,
      status: 'skipped',
      message: item.reason,
      plannedActions: [],
      warnings: [],
    });
    emitEvent(onEvent, {
      type: 'component',
      componentId: item.id,
      status: 'skipped',
      message: item.reason,
    });
  }

  if (dryRun) {
    for (const comp of resolved.selected) {
      const plannedActions = buildPlannedInstallActions(comp, {
        mirrorPrefix,
        codexModules: resolved.codexModules,
        platform,
        arch,
        paths: effectivePaths,
        agyPath: resolvedAgyPath,
        kitRoot: effectiveKitRoot,
      });
      const message = `Planned ${_backupLabel} for ${comp.id} (${plannedActions.length} step(s))`;
      results.push({
        id: comp.id,
        status: 'planned',
        dryRun: true,
        plannedActions,
        message,
        warnings: [],
      });
      emitEvent(onEvent, {
        type: 'component',
        componentId: comp.id,
        status: 'planned',
        message,
      });
    }

    const restartRequired = resolved.selected.length > 0;
    emitEvent(onEvent, { type: 'complete', message: 'Dry-run completed with zero mutations.' });
    return {
      ok: true,
      backupId: null,
      results,
      restartRequired,
      warnings: resolved.warnings,
    };
  }

  let backupId = null;
  if (resolved.selected.length > 0) {
    const backup = createBackup(effectivePaths, _backupLabel);
    backupId = backup.id;
    emitEvent(onEvent, { type: 'backup', message: `Created backup snapshot ${backupId}` });
  }

  const childEnv = makeChildEnv(env, effectivePaths);
  let ok = true;
  let anySucceeded = false;

  for (const comp of resolved.selected) {
    emitEvent(onEvent, {
      type: 'component',
      componentId: comp.id,
      status: 'running',
      message: `Installing ${comp.displayName}...`,
    });

    try {
      const outcome = await installSingleComponent(comp, {
        mirrorPrefix,
        codexModules: resolved.codexModules,
        paths: effectivePaths,
        platform,
        arch,
        agyPath: resolvedAgyPath,
        childEnv,
        runCmd,
        fetchImpl,
        cloneRepoImpl,
        onEvent,
        kitRoot: effectiveKitRoot,
      });

      const freshState = readKitState(effectivePaths);
      const alreadyManaged = Object.prototype.hasOwnProperty.call(
        freshState.installed,
        comp.id,
      );
      if (!_preserveOwnership || alreadyManaged) {
        const now = new Date().toISOString();
        const prev = freshState.installed[comp.id];
        freshState.installed[comp.id] = {
          id: comp.id,
          strategy: comp.strategy,
          enabled: prev?.enabled !== false,
          version: outcome.version ?? prev?.version ?? '1.0.0',
          installedAt: prev?.installedAt ?? now,
          updatedAt: now,
          ...(outcome.modules ? { modules: outcome.modules } : {}),
        };
        writeKitState(effectivePaths, freshState);
      }

      anySucceeded = true;
      const msg = `Installed ${comp.displayName}`;
      results.push({
        id: comp.id,
        status: 'done',
        version: outcome.version,
        cliValidation: outcome.cliValidation,
        warnings: outcome.warnings,
        message: msg,
      });
      emitEvent(onEvent, {
        type: 'component',
        componentId: comp.id,
        status: 'done',
        message: msg,
      });
    } catch (err) {
      ok = false;
      const errMsg = err instanceof Error ? err.message : String(err);
      results.push({
        id: comp.id,
        status: 'error',
        error: errMsg,
        warnings: [],
        message: `Failed to install ${comp.displayName}: ${errMsg}`,
      });
      emitEvent(onEvent, {
        type: 'component',
        componentId: comp.id,
        status: 'error',
        message: `Failed to install ${comp.displayName}: ${errMsg}`,
      });
    }
  }

  emitEvent(onEvent, {
    type: 'complete',
    message: ok ? 'Installation completed successfully.' : 'Installation completed with errors.',
  });

  return {
    ok,
    backupId,
    results,
    restartRequired: anySucceeded,
    warnings: resolved.warnings,
  };
}

/**
 * Update installed Windrise AGY Suite components while preserving user configs.
 *
 * @param {object} [options]
 */
export async function updateComponents({
  ids,
  only,
  components,
  mirror = '',
  dryRun = false,
  paths,
  env = process.env,
  platform = process.platform,
  arch = process.arch,
  agyPath,
  runCmd = defaultRunCmd,
  fetchImpl = globalThis.fetch,
  cloneRepoImpl,
  runSync,
  repoRoot,
  kitRoot,
  onEvent,
} = {}) {
  const effectivePaths = paths ?? resolvePaths({ env, platform });
  const state = readKitState(effectivePaths);
  const installedIds = detectInstalledComponentIds(effectivePaths, state);
  const requestedList = ids ?? only ?? components;

  let targetIds;
  if (Array.isArray(requestedList) && requestedList.length > 0) {
    for (const id of requestedList) {
      getComponent(id);
    }
    targetIds = [...new Set(requestedList)];
  } else {
    targetIds = installedIds;
  }

  if (targetIds.length === 0) {
    emitEvent(onEvent, { type: 'complete', message: 'No installed components found to update.' });
    return {
      ok: true,
      backupId: null,
      results: [],
      restartRequired: false,
      warnings: ['No installed components found to update.'],
    };
  }

  const selection = resolveSelection({
    profile: 'custom',
    only: targetIds,
    platform,
    installedIds,
  });

  return installComponents({
    selection,
    mirror,
    dryRun,
    paths: effectivePaths,
    env,
    platform,
    arch,
    agyPath,
    runCmd,
    fetchImpl,
    cloneRepoImpl,
    runSync,
    repoRoot,
    kitRoot,
    onEvent,
    _backupLabel: 'update',
    _preserveOwnership: true,
  });
}

function buildPlannedUninstallActions(comp, { paths, state, agyPath }) {
  const actions = [];
  const cliSettingsFile = paths.cliSettingsFile ?? paths.cliSettingsPath;
  if (comp.strategy === 'script-node') {
    const scriptPath = path.join(paths.pluginsDir, comp.pluginDirName, 'scripts', 'install.mjs');
    actions.push(`node ${scriptPath} uninstall`);
  } else if (comp.strategy === 'codex-theme') {
    const scriptPath = path.join(paths.codexThemeDir, 'install.mjs');
    actions.push(`node ${scriptPath} uninstall`);
  } else if (comp.strategy === 'agy-vitals') {
    if (agyPath) {
      actions.push(`agy plugin disable ${comp.pluginDirName}`);
    }
    actions.push(`remove ${path.join(paths.pluginsDir, comp.pluginDirName)}`);
    actions.push(`remove ${path.join(paths.cliDir, 'agy-statusline(.exe)')}`);
    if (state.managedStatusLine === true) {
      actions.push(`remove suite-managed statusLine from ${cliSettingsFile}`);
    } else {
      actions.push('preserve CLI settings.json statusLine (not suite-managed)');
    }
  } else {
    if (agyPath) {
      actions.push(`agy plugin disable ${comp.pluginDirName}`);
    }
    actions.push(`remove ${path.join(paths.pluginsDir, comp.pluginDirName)}`);
  }
  return actions;
}

async function uninstallSingleComponent(comp, { paths, agyPath, childEnv, runCmd }) {
  const warnings = [];

  if (comp.strategy === 'script-node') {
    const targetDir = path.join(paths.pluginsDir, comp.pluginDirName);
    const uninstallScript = path.join(targetDir, 'scripts', 'install.mjs');
    if (fs.existsSync(uninstallScript)) {
      const res = await execCommand(runCmd, process.execPath, [uninstallScript, 'uninstall'], {
        cwd: path.dirname(uninstallScript),
        env: childEnv,
      });
      if (res.code !== 0) {
        throw new Error(`Uninstall script failed for ${comp.id}: ${res.stderr || res.stdout}`);
      }
    }
    if (fs.existsSync(targetDir)) {
      if (agyPath) {
        try {
          await execCommand(runCmd, agyPath, ['plugin', 'disable', comp.pluginDirName], {
            env: childEnv,
          });
        } catch {
          // Best effort
        }
      }
      fs.rmSync(targetDir, { recursive: true, force: true });
    }
    return { warnings };
  }

  if (comp.strategy === 'codex-theme') {
    const uninstallScript = path.join(paths.codexThemeDir, 'install.mjs');
    if (fs.existsSync(uninstallScript)) {
      const res = await execCommand(runCmd, process.execPath, [uninstallScript, 'uninstall'], {
        cwd: paths.codexThemeDir,
        env: childEnv,
      });
      if (res.code !== 0) {
        throw new Error(`codex-theme uninstall failed: ${res.stderr || res.stdout}`);
      }
    } else {
      warnings.push(`codex-theme uninstall script not found at ${uninstallScript}; skipped.`);
    }
    return { warnings };
  }

  if (comp.strategy === 'agy-vitals') {
    const pluginDir = path.join(paths.pluginsDir, comp.pluginDirName);
    if (agyPath) {
      try {
        await execCommand(runCmd, agyPath, ['plugin', 'disable', comp.pluginDirName], {
          env: childEnv,
        });
      } catch {
        // Best effort
      }
    }
    if (fs.existsSync(pluginDir)) {
      fs.rmSync(pluginDir, { recursive: true, force: true });
    }
    for (const binName of ['agy-statusline', 'agy-statusline.exe']) {
      const binPath = path.join(paths.cliDir, binName);
      if (fs.existsSync(binPath)) {
        fs.rmSync(binPath, { force: true });
      }
    }
    const statusLineResult = removeCliStatusLine(paths, { force: false });
    if (!statusLineResult.removed && statusLineResult.reason) {
      warnings.push(statusLineResult.reason);
    }
    return { warnings };
  }

  // bundled-plugin, plugin-copy, release-zip
  const targetDir = path.join(paths.pluginsDir, comp.pluginDirName);
  if (agyPath) {
    try {
      await execCommand(runCmd, agyPath, ['plugin', 'disable', comp.pluginDirName], {
        env: childEnv,
      });
    } catch {
      // Best effort
    }
  }
  if (fs.existsSync(targetDir)) {
    fs.rmSync(targetDir, { recursive: true, force: true });
  }
  return { warnings };
}

/**
 * Cleanly uninstall selected or suite-managed components.
 *
 * @param {object} [options]
 */
export async function uninstallComponents({
  ids,
  only,
  components,
  all = false,
  includePreexisting = false,
  dryRun = false,
  paths,
  env = process.env,
  platform = process.platform,
  arch = process.arch,
  agyPath,
  runCmd = defaultRunCmd,
  runSync,
  onEvent,
} = {}) {
  const effectivePaths = paths ?? resolvePaths({ env, platform });
  const initialState = readKitState(effectivePaths);
  const managedIds = Object.keys(initialState.installed ?? {});
  const requestedList = ids ?? only ?? components;

  let targetIds = [];
  if (Array.isArray(requestedList) && requestedList.length > 0) {
    const seen = new Set();
    for (const id of requestedList) {
      getComponent(id);
      if (!seen.has(id)) {
        seen.add(id);
        targetIds.push(id);
      }
    }
  } else if (all === true) {
    if (includePreexisting === true) {
      targetIds = detectInstalledComponentIds(effectivePaths, initialState).filter((id) =>
        Boolean(findComponent(id)),
      );
    } else {
      targetIds = managedIds.filter((id) => Boolean(findComponent(id)));
    }
  }

  if (targetIds.length === 0) {
    emitEvent(onEvent, { type: 'complete', message: 'No matching components to uninstall.' });
    return {
      ok: true,
      backupId: null,
      results: [],
      restartRequired: false,
      warnings: [],
    };
  }

  const resolvedAgyPath = resolveAgyPath({
    agyPath,
    paths: effectivePaths,
    platform,
    arch,
    env,
    runSync,
  });

  emitEvent(onEvent, {
    type: 'start',
    message: dryRun
      ? `Dry-run uninstall for ${targetIds.length} component(s)`
      : `Starting uninstall for ${targetIds.length} component(s)`,
  });

  const results = [];

  if (dryRun) {
    for (const id of targetIds) {
      const comp = getComponent(id);
      const plannedActions = buildPlannedUninstallActions(comp, {
        paths: effectivePaths,
        state: initialState,
        agyPath: resolvedAgyPath,
      });
      const message = `Planned uninstall for ${comp.id}`;
      results.push({
        id: comp.id,
        status: 'planned',
        dryRun: true,
        plannedActions,
        message,
        warnings: [],
      });
      emitEvent(onEvent, {
        type: 'component',
        componentId: comp.id,
        status: 'planned',
        message,
      });
    }

    emitEvent(onEvent, { type: 'complete', message: 'Dry-run uninstall completed with zero mutations.' });
    return {
      ok: true,
      backupId: null,
      results,
      restartRequired: true,
      warnings: [],
    };
  }

  const backup = createBackup(effectivePaths, 'uninstall');
  const backupId = backup.id;
  emitEvent(onEvent, { type: 'backup', message: `Created backup snapshot ${backupId}` });

  const childEnv = makeChildEnv(env, effectivePaths);
  let ok = true;
  let anySucceeded = false;

  for (const id of targetIds) {
    const comp = getComponent(id);
    emitEvent(onEvent, {
      type: 'component',
      componentId: comp.id,
      status: 'running',
      message: `Uninstalling ${comp.displayName}...`,
    });

    try {
      const outcome = await uninstallSingleComponent(comp, {
        paths: effectivePaths,
        agyPath: resolvedAgyPath,
        childEnv,
        runCmd,
      });

      const freshState = readKitState(effectivePaths);
      if (Object.prototype.hasOwnProperty.call(freshState.installed, comp.id)) {
        delete freshState.installed[comp.id];
        writeKitState(effectivePaths, freshState);
      }

      anySucceeded = true;
      const msg = `Uninstalled ${comp.displayName}`;
      results.push({
        id: comp.id,
        status: 'done',
        warnings: outcome.warnings,
        message: msg,
      });
      emitEvent(onEvent, {
        type: 'component',
        componentId: comp.id,
        status: 'done',
        message: msg,
      });
    } catch (err) {
      ok = false;
      const errMsg = err instanceof Error ? err.message : String(err);
      results.push({
        id: comp.id,
        status: 'error',
        error: errMsg,
        warnings: [],
        message: `Failed to uninstall ${comp.displayName}: ${errMsg}`,
      });
      emitEvent(onEvent, {
        type: 'component',
        componentId: comp.id,
        status: 'error',
        message: `Failed to uninstall ${comp.displayName}: ${errMsg}`,
      });
    }
  }

  emitEvent(onEvent, {
    type: 'complete',
    message: ok ? 'Uninstall completed successfully.' : 'Uninstall completed with errors.',
  });

  return {
    ok,
    backupId,
    results,
    restartRequired: anySucceeded,
    warnings: [],
  };
}

/**
 * Enable or disable an installed Antigravity plugin on demand.
 * Updates ~/.gemini/config/config.json atomically, syncs suite state, and invokes agy plugin enable|disable if present.
 *
 * @param {object} options
 * @param {string} options.id
 * @param {boolean} options.enabled
 */
export async function setComponentEnabled({
  id,
  enabled,
  paths,
  env = process.env,
  platform = process.platform,
  arch = process.arch,
  agyPath,
  runCmd = defaultRunCmd,
  runSync,
} = {}) {
  if (typeof id !== 'string' || !id) {
    throw new Error('Plugin component id is required');
  }
  if (typeof enabled !== 'boolean') {
    throw new Error('"enabled" must be a boolean');
  }
  const comp = getComponent(id);
  if (!comp.pluginDirName) {
    throw new Error(`Component ${id} does not support plugin enable/disable toggle`);
  }

  const effectivePaths = paths ?? resolvePaths({ env, platform });
  const state = readKitState(effectivePaths);
  const installed =
    isComponentInstalledOnDisk(comp, effectivePaths) ||
    Object.prototype.hasOwnProperty.call(state.installed, comp.id);
  if (!installed) {
    throw new Error(`Component ${id} is not installed`);
  }

  const configPath = effectivePaths.antigravityConfigFile ?? effectivePaths.antigravityConfigPath;
  let configData = {};
  if (fs.existsSync(configPath)) {
    const raw = fs.readFileSync(configPath, 'utf8');
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      throw new Error(`Malformed JSON at ${configPath}: ${err.message}`);
    }
    if (!isPlainObject(parsed)) {
      throw new Error(`Invalid JSON object at ${configPath}`);
    }
    configData = { ...parsed };
  }

  const pluginsMap = isPlainObject(configData.plugins) ? { ...configData.plugins } : {};
  const existingEntry = isPlainObject(pluginsMap[comp.pluginDirName])
    ? { ...pluginsMap[comp.pluginDirName] }
    : {};
  pluginsMap[comp.pluginDirName] = {
    ...existingEntry,
    enabled,
  };
  configData.plugins = pluginsMap;
  writeFileAtomic(configPath, `${JSON.stringify(configData, null, 2)}\n`);

  if (Object.prototype.hasOwnProperty.call(state.installed, comp.id)) {
    state.installed[comp.id] = {
      ...state.installed[comp.id],
      enabled,
      updatedAt: new Date().toISOString(),
    };
    writeKitState(effectivePaths, state);
  }

  const resolvedAgyPath = resolveAgyPath({
    agyPath,
    paths: effectivePaths,
    platform,
    arch,
    env,
    runSync,
  });
  const warnings = [];
  let cliUpdated = false;
  if (resolvedAgyPath) {
    const subcmd = enabled ? 'enable' : 'disable';
    const childEnv = makeChildEnv(env, effectivePaths);
    try {
      const res = await execCommand(runCmd, resolvedAgyPath, ['plugin', subcmd, comp.pluginDirName], {
        env: childEnv,
      });
      if (res.code === 0) {
        cliUpdated = true;
      } else {
        warnings.push(
          `Updated config.json, but "agy plugin ${subcmd} ${comp.pluginDirName}" returned exit ${res.code}: ${res.stderr || res.stdout}`,
        );
      }
    } catch (err) {
      warnings.push(`Updated config.json; skipped agy CLI toggle: ${err.message}`);
    }
  }

  return {
    ok: true,
    id: comp.id,
    pluginDirName: comp.pluginDirName,
    enabled,
    cliUpdated,
    restartRequired: !cliUpdated,
    warnings,
  };
}
