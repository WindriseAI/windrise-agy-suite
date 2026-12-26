import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI_PATH = path.join(REPO_ROOT, 'bin', 'windrise-agy.mjs');

function runCli(args, envExtra = {}) {
  return execFileSync(process.execPath, [CLI_PATH, ...args], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    env: { ...process.env, ...envExtra },
  });
}

test('CLI --help and --version exit 0 with Windrise AGY Suite branding', () => {
  const helpOut = runCli(['--help']);
  assert.match(helpOut, /Windrise AGY Suite|windrise-agy/i);
  assert.ok(!/stellisle-app/i.test(helpOut));

  const verOut = runCli(['--version']);
  assert.match(verOut, /1\.0\.0/);
});

test('CLI install --profile full --dry-run --yes outputs planned components without mutating HOME', () => {
  const homeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'windrise-agy-cli-dry-'));
  try {
    const out = runCli(['install', '--profile', 'full', '--dry-run', '--yes'], {
      HOME: homeDir,
      USERPROFILE: homeDir,
    });
    assert.match(out, /windrise-doc-lens/i);
    assert.match(out, /context-mode/i);
    assert.equal(
      fs.existsSync(path.join(homeDir, '.gemini', 'windrise-agy', 'state.json')),
      false
    );
  } finally {
    fs.rmSync(homeDir, { recursive: true, force: true });
  }
});

test('CLI doctor --json outputs valid JSON and backup creates snapshot under ~/.gemini/windrise-agy/backups', () => {
  const homeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'windrise-agy-cli-doc-'));
  try {
    const docOut = runCli(['doctor', '--json'], {
      HOME: homeDir,
      USERPROFILE: homeDir,
    });
    const parsed = JSON.parse(docOut);
    assert.ok(parsed.ruleBudget);
    assert.ok(Array.isArray(parsed.conflicts));

    runCli(['backup'], { HOME: homeDir, USERPROFILE: homeDir });
    const backupsDir = path.join(homeDir, '.gemini', 'windrise-agy', 'backups');
    assert.ok(fs.existsSync(backupsDir));
    assert.ok(fs.readdirSync(backupsDir).length >= 1);
  } finally {
    fs.rmSync(homeDir, { recursive: true, force: true });
  }
});

test('Documentation and THIRD_PARTY_NOTICES.md satisfy brand hygiene and full 17-component attribution', () => {
  const notices = fs.readFileSync(path.join(REPO_ROOT, 'THIRD_PARTY_NOTICES.md'), 'utf8');
  const requiredRepos = [
    'stellisle-app/agy-boost-kit',
    'stellisle-app/agy-doc-lens',
    'INK-Q/agy-fast',
    'maxLWS/agy-memory',
    'Domush/antigravity-plugin-context-mode',
    'WindriseAI/windrise-agy-suite',
    '2fa0/agy-vitals',
    'souhhcong/antigravity-context-intelligence',
    'Lumidarin/agy-capsule',
    'WhiteBr1ck/agy-powertools',
    'nkjDSLcvanv/antigravity-codex-theme',
    'burnerous/antigravity-sidecar-studio',
    'biTQ-m/agy-pin-projects',
    'biTQ-m/agy-postman',
    'jinxingtaire/finder-explorer',
    '404kidwiz/antigravity-action-launchpad',
    'roundpilot/superpowers-antigravity',
    'blader/humanizer',
    'purvanshbhatt/everything-antigravity',
    'pdfjs-dist',
    'docx-preview',
    'jszip',
    'dompurify',
  ];
  for (const repo of requiredRepos) {
    assert.ok(notices.includes(repo), `THIRD_PARTY_NOTICES.md missing: ${repo}`);
  }

  for (const rel of ['README.md', 'README.zh-CN.md', 'web/index.html', 'web/app.js']) {
    const content = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
    assert.ok(!/stellisle-app/i.test(content), `${rel} must not contain stellisle-app`);
  }
});
