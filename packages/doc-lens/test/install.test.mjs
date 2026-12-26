import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const INSTALLER = path.join(REPO_ROOT, 'scripts', 'install.mjs');

test('scripts/install.mjs installs and uninstalls windrise-doc-lens cleanly in an isolated HOME', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'windrise-doc-lens-inst-'));
  try {
    const env = { ...process.env, HOME: home, USERPROFILE: home };
    const out = execFileSync(process.execPath, [INSTALLER, 'install', '--no-enable'], {
      env,
      encoding: 'utf8',
    });
    assert.match(out, /Installed windrise-doc-lens/i);
    assert.match(out, /sidecar:\/\/windrise-doc-lens\/viewer\/\?file=<encodedPath>/);

    const installedDir = path.join(home, '.gemini', 'config', 'plugins', 'windrise-doc-lens');
    assert.equal(fs.existsSync(path.join(installedDir, 'plugin.json')), true);
    assert.equal(
      fs.existsSync(path.join(installedDir, 'sidecars', 'viewer', 'vendor', 'pdf.min.js')),
      true,
    );
    assert.equal(
      fs.existsSync(path.join(installedDir, 'sidecars', 'viewer', 'vendor', 'cmaps', 'UniGB-UCS2-H.bcmap')),
      true,
    );

    const unOut = execFileSync(process.execPath, [INSTALLER, 'uninstall'], {
      env,
      encoding: 'utf8',
    });
    assert.match(unOut, /Removed windrise-doc-lens/i);
    assert.equal(fs.existsSync(installedDir), false);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('install.sh passes POSIX sh -n syntax check when sh is available', () => {
  if (process.platform === 'win32') return;
  execFileSync('sh', ['-n', path.join(REPO_ROOT, 'install.sh')]);
});
