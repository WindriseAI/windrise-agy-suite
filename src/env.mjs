/**
 * Cross-platform path resolution and Antigravity environment detection
 * for Windrise AGY Suite.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const PLIST_SHORT_VERSION_RE =
  /<key>\s*CFBundleShortVersionString\s*<\/key>\s*<string>([^<]*)<\/string>/;

function joinForPlatform(platform, base, ...segments) {
  if (platform === 'win32' && typeof base === 'string' && base.includes('\\')) {
    return path.win32.join(base, ...segments);
  }
  return path.join(base, ...segments);
}

function resolveHomeDir(homeDir, platform, env) {
  if (typeof homeDir === 'string' && homeDir.length > 0) {
    return homeDir;
  }
  if (platform === 'win32') {
    const winHome =
      env?.USERPROFILE ||
      (env?.HOMEDRIVE && env?.HOMEPATH ? `${env.HOMEDRIVE}${env.HOMEPATH}` : '') ||
      env?.HOME;
    if (typeof winHome === 'string' && winHome.length > 0) {
      return winHome;
    }
  } else if (typeof env?.HOME === 'string' && env.HOME.length > 0) {
    return env.HOME;
  }
  return os.homedir();
}

/**
 * Resolve all Antigravity, plugin, CLI, theme, statusline, and Windrise AGY Suite paths under homeDir.
 * State and backups reside under ~/.gemini/windrise-agy/ with read-only legacy detection paths.
 *
 * @param {{ homeDir?: string, platform?: string, env?: NodeJS.ProcessEnv }} [options]
 */
export function resolvePaths({ homeDir, platform = process.platform, env = process.env } = {}) {
  const resolvedHome = resolveHomeDir(homeDir, platform, env);
  const geminiDir = joinForPlatform(platform, resolvedHome, '.gemini');
  const pluginsDir = joinForPlatform(platform, geminiDir, 'config', 'plugins');
  const antigravityConfigFile = joinForPlatform(platform, geminiDir, 'config', 'config.json');
  const cliDir = joinForPlatform(platform, geminiDir, 'antigravity-cli');
  const cliSettingsFile = joinForPlatform(platform, cliDir, 'settings.json');
  const antigravityDir = joinForPlatform(platform, geminiDir, 'antigravity');
  const codexThemeDir = joinForPlatform(platform, antigravityDir, 'codex-theme');
  const codexThemeConfigFile = joinForPlatform(platform, codexThemeDir, 'user', 'config.json');
  const agyStatuslineDir = joinForPlatform(platform, geminiDir, 'agy-statusline');
  const agyVitalsConfigFile = joinForPlatform(platform, agyStatuslineDir, 'config.json');
  const kitDir = joinForPlatform(platform, geminiDir, 'windrise-agy');
  const backupsDir = joinForPlatform(platform, kitDir, 'backups');
  const stateFile = joinForPlatform(platform, kitDir, 'state.json');

  const legacyStateFiles = [
    joinForPlatform(platform, geminiDir, 'agy-boost', 'state.json'),
    joinForPlatform(platform, geminiDir, 'agy-boost-kit', 'state.json'),
  ];

  return {
    homeDir: resolvedHome,
    geminiDir,
    pluginsDir,
    antigravityConfigFile,
    antigravityConfigPath: antigravityConfigFile,
    cliDir,
    cliSettingsFile,
    cliSettingsPath: cliSettingsFile,
    antigravityDir,
    codexThemeDir,
    codexThemeConfigFile,
    codexUserConfigPath: codexThemeConfigFile,
    agyStatuslineDir,
    agyVitalsConfigFile,
    agyStatuslineConfigPath: agyVitalsConfigFile,
    kitDir,
    backupsDir,
    stateFile,
    statePath: stateFile,
    legacyStateFiles,
  };
}

/**
 * Extract CFBundleShortVersionString from a macOS Info.plist XML string.
 *
 * @param {string} xml
 * @returns {string | null}
 */
export function parsePlistShortVersion(xml) {
  if (typeof xml !== 'string' || xml.length === 0) {
    return null;
  }
  const match = PLIST_SHORT_VERSION_RE.exec(xml);
  if (!match) {
    return null;
  }
  const version = match[1].trim();
  return version.length > 0 ? version : null;
}

function readPackageVersion(filePath, { existsSync, readFileSync }) {
  try {
    if (!existsSync(filePath)) {
      return null;
    }
    const raw = readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.version === 'string' && parsed.version.trim().length > 0) {
      return parsed.version.trim();
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Detect installed Antigravity Desktop version across macOS, Windows, and Linux.
 *
 * @param {{
 *   platform?: string,
 *   homeDir?: string,
 *   env?: NodeJS.ProcessEnv,
 *   readFileSync?: typeof fs.readFileSync,
 *   existsSync?: typeof fs.existsSync,
 * }} [options]
 * @returns {string | null}
 */
export function detectAntigravityVersion({
  platform = process.platform,
  homeDir,
  env = process.env,
  readFileSync = fs.readFileSync,
  existsSync = fs.existsSync,
} = {}) {
  const resolvedHome = resolveHomeDir(homeDir, platform, env);

  if (platform === 'darwin') {
    const candidates = [
      '/Applications/Antigravity.app/Contents/Info.plist',
      path.join(resolvedHome, 'Applications', 'Antigravity.app', 'Contents', 'Info.plist'),
    ];
    for (const plistPath of candidates) {
      try {
        if (!existsSync(plistPath)) {
          continue;
        }
        const xml = readFileSync(plistPath, 'utf8');
        const version = parsePlistShortVersion(xml);
        if (version) {
          return version;
        }
      } catch {
        // Try next candidate
      }
    }
    return null;
  }

  if (platform === 'win32') {
    const localAppData =
      env?.LOCALAPPDATA || joinForPlatform(platform, resolvedHome, 'AppData', 'Local');
    const pkgPath = joinForPlatform(
      platform,
      localAppData,
      'Programs',
      'Antigravity',
      'resources',
      'app',
      'package.json',
    );
    return readPackageVersion(pkgPath, { existsSync, readFileSync });
  }

  const linuxCandidates = [
    '/usr/share/antigravity/resources/app/package.json',
    '/opt/Antigravity/resources/app/package.json',
  ];
  for (const pkgPath of linuxCandidates) {
    const version = readPackageVersion(pkgPath, { existsSync, readFileSync });
    if (version) {
      return version;
    }
  }
  return null;
}

function findBinaryOnPath(name, { platform, runSync }) {
  const locator = platform === 'win32' ? 'where' : 'which';
  try {
    const result = runSync(locator, [name]);
    if (result && result.status === 0 && typeof result.stdout === 'string') {
      const lines = result.stdout
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
      if (lines.length === 0) {
        return null;
      }
      if (platform === 'win32') {
        return lines.find((line) => /\.(exe|cmd|bat|com)$/i.test(line)) || lines[0];
      }
      return lines[0];
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Inspect host runtime, external binaries (git, rg, agy), Antigravity version, and paths.
 */
export function detectEnvironment({
  homeDir,
  platform = process.platform,
  arch = process.arch,
  env = process.env,
  runSync,
  readFileSync = fs.readFileSync,
  existsSync = fs.existsSync,
} = {}) {
  const resolvedHome = resolveHomeDir(homeDir, platform, env);
  const execSync =
    runSync ??
    ((cmd, args) => spawnSync(cmd, args, { encoding: 'utf8', env, windowsHide: true }));

  const nodeVersion = process.versions.node;
  const nodeMajor = Number.parseInt(nodeVersion.split('.')[0], 10);
  const nodeOk = Number.isFinite(nodeMajor) && nodeMajor >= 20;

  const gitPath = findBinaryOnPath('git', { platform, runSync: execSync });
  const rgPath = findBinaryOnPath('rg', { platform, runSync: execSync });

  let agyPath = findBinaryOnPath('agy', { platform, runSync: execSync });
  if (!agyPath) {
    if (platform === 'win32') {
      const localAppData =
        env?.LOCALAPPDATA || joinForPlatform(platform, resolvedHome, 'AppData', 'Local');
      const winCandidate = joinForPlatform(
        platform,
        localAppData,
        'Programs',
        'Antigravity',
        'bin',
        'agy.exe',
      );
      if (existsSync(winCandidate)) {
        agyPath = winCandidate;
      }
    } else {
      const posixCandidate = path.join(resolvedHome, '.local', 'bin', 'agy');
      if (existsSync(posixCandidate)) {
        agyPath = posixCandidate;
      }
    }
  }

  const antigravityVersion = detectAntigravityVersion({
    platform,
    homeDir: resolvedHome,
    env,
    readFileSync,
    existsSync,
  });
  const paths = resolvePaths({ homeDir: resolvedHome, platform, env });

  return {
    platform,
    arch,
    nodeVersion,
    nodeOk,
    gitPath,
    rgPath,
    agyPath,
    antigravityVersion,
    paths,
  };
}
