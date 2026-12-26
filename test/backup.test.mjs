import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  resolvePaths,
  parsePlistShortVersion,
  detectAntigravityVersion,
} from '../src/env.mjs';
import {
  readKitState,
  writeKitState,
  createBackup,
  listBackups,
  restoreBackup,
  mergeCliStatusLine,
  removeCliStatusLine,
} from '../src/backup.mjs';

function makeTempHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'windrise-agy-backup-'));
}

test('resolvePaths points kit state and backups under ~/.gemini/windrise-agy', () => {
  const homeDir = makeTempHome();
  try {
    const paths = resolvePaths({ homeDir, platform: 'win32' });
    assert.ok(paths.stateFile.includes(path.join('.gemini', 'windrise-agy')));
    assert.ok(paths.backupsDir.includes(path.join('.gemini', 'windrise-agy')));
  } finally {
    fs.rmSync(homeDir, { recursive: true, force: true });
  }
});

test('parsePlistShortVersion extracts CFBundleShortVersionString and returns null when missing', () => {
  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
  <key>CFBundleShortVersionString</key>
  <string>1.23.2</string>
</dict></plist>`;
  assert.equal(parsePlistShortVersion(plist), '1.23.2');
  assert.equal(parsePlistShortVersion('<plist><dict></dict></plist>'), null);
});

test('detectAntigravityVersion returns null when installation is absent', () => {
  const homeDir = makeTempHome();
  try {
    const ver = detectAntigravityVersion({ homeDir, platform: 'linux', env: { HOME: homeDir } });
    assert.equal(ver, null);
  } finally {
    fs.rmSync(homeDir, { recursive: true, force: true });
  }
});

test('readKitState returns defaults when absent, writes atomically, and throws on corrupted JSON', () => {
  const homeDir = makeTempHome();
  try {
    const paths = resolvePaths({ homeDir, platform: 'win32' });
    const initial = readKitState(paths);
    assert.equal(typeof initial, 'object');
    assert.ok(initial.installed && typeof initial.installed === 'object');

    writeKitState(paths, { ...initial, installed: { 'windrise-doc-lens': { version: '1.0.0' } } });
    const reloaded = readKitState(paths);
    assert.equal(reloaded.installed['windrise-doc-lens'].version, '1.0.0');

    fs.writeFileSync(paths.stateFile, '{ corrupted-json', 'utf8');
    assert.throws(() => readKitState(paths), /json|corrupt|parse/i);
  } finally {
    fs.rmSync(homeDir, { recursive: true, force: true });
  }
});

test('createBackup, listBackups, and restoreBackup round-trip snapshots cleanly', () => {
  const homeDir = makeTempHome();
  try {
    const paths = resolvePaths({ homeDir, platform: 'win32' });
    writeKitState(paths, { installed: { 'agy-fast': { version: '1.0.0' } } });

    const created = createBackup(paths, 'pre-test');
    assert.ok(created && created.id);

    const backups = listBackups(paths);
    assert.ok(backups.some((b) => b.id === created.id));

    writeKitState(paths, { installed: { 'agy-fast': { version: '2.0.0' } } });
    restoreBackup(paths, created.id);

    const restored = readKitState(paths);
    assert.equal(restored.installed['agy-fast'].version, '1.0.0');
  } finally {
    fs.rmSync(homeDir, { recursive: true, force: true });
  }
});

test('mergeCliStatusLine preserves existing keys and removeCliStatusLine respects user custom statusLine', () => {
  const homeDir = makeTempHome();
  try {
    const paths = resolvePaths({ homeDir, platform: 'win32' });
    fs.mkdirSync(path.dirname(paths.cliSettingsFile), { recursive: true });
    fs.writeFileSync(paths.cliSettingsFile, JSON.stringify({ theme: 'light' }, null, 2), 'utf8');

    mergeCliStatusLine(paths, '/usr/local/bin/agy-statusline');
    const afterMerge = JSON.parse(fs.readFileSync(paths.cliSettingsFile, 'utf8'));
    assert.equal(afterMerge.theme, 'light');
    assert.ok(afterMerge.statusLine);

    removeCliStatusLine(paths);
    const afterRemove = JSON.parse(fs.readFileSync(paths.cliSettingsFile, 'utf8'));
    assert.equal(afterRemove.theme, 'light');
    assert.equal(afterRemove.statusLine, undefined);
  } finally {
    fs.rmSync(homeDir, { recursive: true, force: true });
  }
});
