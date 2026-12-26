import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolvePaths } from '../src/env.mjs';
import {
  readCodexThemeConfig,
  updateCodexThemeConfig,
  readAgyVitalsConfig,
  updateAgyVitalsConfig,
} from '../src/theme-config.mjs';

function makeTempHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'windrise-agy-theme-'));
}

test('readCodexThemeConfig and updateCodexThemeConfig enforce whitelist and preserve upstream keys', () => {
  const homeDir = makeTempHome();
  try {
    const paths = resolvePaths({ homeDir, platform: 'win32' });
    fs.mkdirSync(path.dirname(paths.codexThemeConfigFile), { recursive: true });
    fs.writeFileSync(
      paths.codexThemeConfigFile,
      JSON.stringify({ customUpstreamFlag: 'keep-me', modules: { theme: true, metrics: true } }, null, 2),
      'utf8'
    );

    const updated = updateCodexThemeConfig(paths, { modules: { metrics: false } });
    assert.equal(updated.modules.metrics, false);
    const raw = JSON.parse(fs.readFileSync(paths.codexThemeConfigFile, 'utf8'));
    assert.equal(raw.customUpstreamFlag, 'keep-me');

    fs.writeFileSync(paths.codexThemeConfigFile, '{ bad json', 'utf8');
    assert.throws(() => readCodexThemeConfig(paths), /json|corrupt|parse/i);
  } finally {
    fs.rmSync(homeDir, { recursive: true, force: true });
  }
});

test('readAgyVitalsConfig and updateAgyVitalsConfig validate fields and preserve upstream keys', () => {
  const homeDir = makeTempHome();
  try {
    const paths = resolvePaths({ homeDir, platform: 'win32' });
    fs.mkdirSync(path.dirname(paths.agyVitalsConfigFile), { recursive: true });
    fs.writeFileSync(
      paths.agyVitalsConfigFile,
      JSON.stringify({ upstreamExtra: 42 }, null, 2),
      'utf8'
    );

    const updated = updateAgyVitalsConfig(paths, { refreshIntervalMs: 5000 });
    assert.equal(updated.refreshIntervalMs, 5000);
    const raw = JSON.parse(fs.readFileSync(paths.agyVitalsConfigFile, 'utf8'));
    assert.equal(raw.upstreamExtra, 42);

    fs.writeFileSync(paths.agyVitalsConfigFile, '{ broken', 'utf8');
    assert.throws(() => readAgyVitalsConfig(paths), /json|corrupt|parse/i);
  } finally {
    fs.rmSync(homeDir, { recursive: true, force: true });
  }
});

test('config managers reject non-object patches and prototype pollution keys', () => {
  const homeDir = makeTempHome();
  try {
    const paths = resolvePaths({ homeDir, platform: 'win32' });
    assert.throws(() => updateCodexThemeConfig(paths, null));
    assert.throws(() => updateAgyVitalsConfig(paths, 'invalid'));
    const malicious = JSON.parse('{"__proto__":{"polluted":true}}');
    assert.throws(() => updateCodexThemeConfig(paths, malicious));
    assert.equal(({}).polluted, undefined);
  } finally {
    fs.rmSync(homeDir, { recursive: true, force: true });
  }
});
