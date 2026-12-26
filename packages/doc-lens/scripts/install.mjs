#!/usr/bin/env node
/**
 * Cross-platform standalone installer for Windrise Doc Lens (windrise-doc-lens).
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PLUGIN_NAME = 'windrise-doc-lens';
export const DEEP_LINK_BASE = 'sidecar://windrise-doc-lens/viewer/';
export const DEEP_LINK_TEMPLATE = 'sidecar://windrise-doc-lens/viewer/?file=<encodedPath>';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

export function resolveTargetDir(args, homeDir = os.homedir()) {
  const projectIdx = args.indexOf('--project');
  if (projectIdx !== -1 && args[projectIdx + 1]) {
    return path.join(path.resolve(args[projectIdx + 1]), '.agents', 'plugins', PLUGIN_NAME);
  }
  return path.join(homeDir, '.gemini', 'config', 'plugins', PLUGIN_NAME);
}

function tryAgy(args) {
  try {
    return spawnSync('agy', args, { encoding: 'utf8', windowsHide: true });
  } catch {
    return { status: -1, stdout: '', stderr: '' };
  }
}

export function install(targetDir, { skipEnable = false } = {}) {
  const items = [
    'plugin.json',
    'package.json',
    'LICENSE',
    'THIRD_PARTY_NOTICES.md',
    'assets',
    'rules',
    'skills',
    'sidecars',
  ];

  fs.mkdirSync(path.dirname(targetDir), { recursive: true });
  const tmpDir = `${targetDir}.staging.${process.pid}`;
  fs.rmSync(tmpDir, { recursive: true, force: true });
  fs.mkdirSync(tmpDir, { recursive: true });

  for (const item of items) {
    const src = path.join(REPO_ROOT, item);
    if (fs.existsSync(src)) {
      fs.cpSync(src, path.join(tmpDir, item), { recursive: true });
    }
  }

  fs.rmSync(targetDir, { recursive: true, force: true });
  fs.renameSync(tmpDir, targetDir);
  console.log(`Installed ${PLUGIN_NAME} to ${targetDir}`);
  console.log(`Deep link protocol: ${DEEP_LINK_TEMPLATE}`);

  if (!skipEnable) {
    const val = tryAgy(['plugin', 'validate', '--strict', targetDir]);
    if (val.status === 0) {
      console.log('agy plugin validate --strict: passed');
      const en = tryAgy(['plugin', 'enable', PLUGIN_NAME]);
      if (en.status === 0) {
        console.log(`Enabled ${PLUGIN_NAME} in agy`);
      }
    }
  }
}

export function uninstall(targetDir) {
  if (fs.existsSync(targetDir)) {
    fs.rmSync(targetDir, { recursive: true, force: true });
    console.log(`Removed ${PLUGIN_NAME} from ${targetDir}`);
  } else {
    console.log(`${PLUGIN_NAME} is not installed at ${targetDir}`);
  }
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const args = process.argv.slice(2);
  const cmd = args[0] && !args[0].startsWith('-') ? args[0] : 'install';
  const targetDir = resolveTargetDir(args);

  if (cmd === 'uninstall') {
    uninstall(targetDir);
  } else {
    install(targetDir, { skipEnable: args.includes('--no-enable') });
  }
}
