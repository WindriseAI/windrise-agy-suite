import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveSelection } from '../src/catalog.mjs';
import { resolvePaths } from '../src/env.mjs';
import { readKitState } from '../src/backup.mjs';
import {
  parseSha256Sums,
  verifySha256File,
  installComponents,
  uninstallComponents,
  setComponentEnabled,
} from '../src/installer.mjs';

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('parseSha256Sums parses standard, binary, ./-prefixed, and CRLF lines', () => {
  const hashA = 'a'.repeat(64);
  const hashB = 'b'.repeat(64);
  const parsed = parseSha256Sums(`${hashA}  ./agy-vitals.zip\r\n${hashB} *sidecar.zip\n`);
  assert.equal(parsed.get('agy-vitals.zip'), hashA);
  assert.equal(parsed.get('sidecar.zip'), hashB);
});

test('verifySha256File validates matching and rejects mismatching hashes', () => {
  const dir = makeTempDir('windrise-agy-sha-');
  try {
    const file = path.join(dir, 'sample.bin');
    const content = Buffer.from('windrise-agy-suite-offline-check');
    fs.writeFileSync(file, content);
    const expected = crypto.createHash('sha256').update(content).digest('hex');

    assert.doesNotThrow(() => verifySha256File(file, expected));
    assert.throws(() => verifySha256File(file, '0'.repeat(64)), /sha256|hash|mismatch/i);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('installComponents dryRun performs zero disk mutations and reports conflict warnings', async () => {
  const homeDir = makeTempDir('windrise-agy-dry-');
  try {
    const paths = resolvePaths({ homeDir, platform: 'win32' });
    const plan = resolveSelection({
      profile: 'custom',
      only: ['codex-theme', 'agy-powertools', 'windrise-doc-lens'],
      platform: 'win32',
    });

    const result = await installComponents({
      plan,
      paths,
      platform: 'win32',
      dryRun: true,
    });
    assert.ok(result);
    assert.equal(fs.existsSync(paths.stateFile), false, 'dryRun must not write state.json');
    assert.ok(plan.warnings.length > 0);
  } finally {
    fs.rmSync(homeDir, { recursive: true, force: true });
  }
});

test('installComponents installs bundled windrise-doc-lens completely offline from packages/doc-lens', async () => {
  const homeDir = makeTempDir('windrise-agy-bundled-');
  const repoRoot = makeTempDir('windrise-agy-repo-');
  try {
    // Create minimal bundled packages/doc-lens fixture
    const bundledDir = path.join(repoRoot, 'packages', 'doc-lens');
    fs.mkdirSync(path.join(bundledDir, 'sidecars', 'viewer', 'vendor'), { recursive: true });
    fs.writeFileSync(
      path.join(bundledDir, 'plugin.json'),
      JSON.stringify({ name: 'windrise-doc-lens', displayName: 'Windrise Doc Lens', version: '1.0.0' }),
      'utf8'
    );
    fs.writeFileSync(path.join(bundledDir, 'sidecars', 'viewer', 'index.html'), '<html></html>', 'utf8');

    const paths = resolvePaths({ homeDir, platform: 'win32' });
    const plan = resolveSelection({
      profile: 'custom',
      only: ['windrise-doc-lens'],
      platform: 'win32',
    });

    await installComponents({
      plan,
      paths,
      platform: 'win32',
      repoRoot,
      // Explicitly fail if any network fetch is attempted
      fetchImpl: async () => {
        throw new Error('Offline bundled-plugin install must not make network calls');
      },
    });

    const installedPluginJson = path.join(paths.pluginsDir, 'windrise-doc-lens', 'plugin.json');
    assert.ok(fs.existsSync(installedPluginJson), 'Expected windrise-doc-lens plugin.json copied offline');
    const state = readKitState(paths);
    assert.ok(state.installed['windrise-doc-lens']);

    // Verify enable / disable and uninstall lifecycle
    await setComponentEnabled({ id: 'windrise-doc-lens', enabled: false, paths });
    await setComponentEnabled({ id: 'windrise-doc-lens', enabled: true, paths });
    await uninstallComponents({ ids: ['windrise-doc-lens'], paths });
    const afterUninstall = readKitState(paths);
    assert.equal(afterUninstall.installed['windrise-doc-lens'], undefined);
  } finally {
    fs.rmSync(homeDir, { recursive: true, force: true });
    fs.rmSync(repoRoot, { recursive: true, force: true });
  }
});

test('installComponents handles pluginSubdir (agy-capsule) from cloned/staged repository', async () => {
  const homeDir = makeTempDir('windrise-agy-subdir-');
  const fakeCloneDir = makeTempDir('windrise-agy-capsule-src-');
  try {
    const subdir = path.join(fakeCloneDir, 'agy-capsule');
    fs.mkdirSync(subdir, { recursive: true });
    fs.writeFileSync(
      path.join(subdir, 'plugin.json'),
      JSON.stringify({ name: 'agy-capsule', version: '1.0.0' }),
      'utf8'
    );

    const paths = resolvePaths({ homeDir, platform: 'win32' });
    const plan = resolveSelection({
      profile: 'custom',
      only: ['agy-capsule'],
      platform: 'win32',
    });

    await installComponents({
      plan,
      paths,
      platform: 'win32',
      cloneRepoImpl: async (_repoUrl, destDir) => {
        fs.cpSync(fakeCloneDir, destDir, { recursive: true });
      },
    });

    const installedManifest = path.join(paths.pluginsDir, 'agy-capsule', 'plugin.json');
    assert.ok(fs.existsSync(installedManifest), 'Expected agy-capsule subdir plugin.json installed');
  } finally {
    fs.rmSync(homeDir, { recursive: true, force: true });
    fs.rmSync(fakeCloneDir, { recursive: true, force: true });
  }
});
