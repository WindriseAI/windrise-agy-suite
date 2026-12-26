import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolvePaths } from '../src/env.mjs';
import { writeKitState } from '../src/backup.mjs';
import {
  calculateRuleBudget,
  calculateContextFootprint,
  runDoctor,
} from '../src/doctor.mjs';

function makeTempHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'windrise-agy-doctor-'));
}

test('calculateRuleBudget returns zero when pluginsDir is missing and sums rule bytes accurately', () => {
  const homeDir = makeTempHome();
  try {
    const paths = resolvePaths({ homeDir, platform: 'win32' });
    const empty = calculateRuleBudget(paths);
    assert.equal(empty.totalBytes, 0);

    const ruleDir = path.join(paths.pluginsDir, 'windrise-doc-lens', 'rules');
    fs.mkdirSync(ruleDir, { recursive: true });
    fs.writeFileSync(path.join(ruleDir, 'doc-lens.md'), 'A'.repeat(400), 'utf8');

    const populated = calculateRuleBudget(paths);
    assert.ok(populated.totalBytes >= 400);
  } finally {
    fs.rmSync(homeDir, { recursive: true, force: true });
  }
});

test('calculateContextFootprint accounts for enabled heavy on-demand skills vs disabled ones', () => {
  const homeDir = makeTempHome();
  try {
    const paths = resolvePaths({ homeDir, platform: 'win32' });
    const skillDir = path.join(paths.pluginsDir, 'superpowers', 'skills', 'demo');
    fs.mkdirSync(skillDir, { recursive: true });
    fs.writeFileSync(
      path.join(skillDir, 'SKILL.md'),
      '---\nname: demo\ndescription: sample skill\n---\n' + 'X'.repeat(800),
      'utf8'
    );

    const enabledFootprint = calculateContextFootprint(paths);
    const disabledFootprint = calculateContextFootprint(paths, {
      disabledPluginDirs: new Set(['superpowers']),
    });
    assert.ok(enabledFootprint.totalBytes >= disabledFootprint.totalBytes);
  } finally {
    fs.rmSync(homeDir, { recursive: true, force: true });
  }
});

test('runDoctor reports healthy stack and flags 5-repo overlap conflicts', async () => {
  const homeDir = makeTempHome();
  try {
    const paths = resolvePaths({ homeDir, platform: 'win32' });
    writeKitState(paths, {
      installed: {
        'agy-fast': { version: '1.0.0' },
        'windrise-doc-lens': { version: '1.0.0' },
      },
    });
    fs.mkdirSync(path.join(paths.pluginsDir, 'windrise-doc-lens'), { recursive: true });

    const healthy = await runDoctor({ paths, platform: 'win32' });
    assert.ok(healthy.ruleBudget);
    assert.ok(healthy.contextFootprint);
    assert.ok(Array.isArray(healthy.conflicts));
    assert.equal(healthy.conflicts.length, 0);

    // Introduce overlapping appearance & telemetry components
    writeKitState(paths, {
      installed: {
        'agy-vitals': { version: '1.0.0' },
        'agy-powertools': { version: '1.0.0' },
        'agy-capsule': { version: '1.0.0' },
        'codex-theme': { version: '1.0.0' },
      },
    });
    fs.mkdirSync(path.dirname(paths.codexThemeConfigFile), { recursive: true });
    fs.writeFileSync(
      paths.codexThemeConfigFile,
      JSON.stringify({ modules: { theme: true, i18n: true, fixes: true, metrics: true } }),
      'utf8'
    );

    const conflicted = await runDoctor({ paths, platform: 'win32' });
    assert.ok(conflicted.conflicts.length >= 2, 'Expected overlap conflicts to be flagged');
  } finally {
    fs.rmSync(homeDir, { recursive: true, force: true });
  }
});
