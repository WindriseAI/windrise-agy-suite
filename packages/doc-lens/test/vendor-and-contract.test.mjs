import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = path.resolve(__dirname, '..');
const VENDOR_DIR = path.join(PKG_ROOT, 'sidecars', 'viewer', 'vendor');
const EXPECTED_DEEP_LINK = 'sidecar://windrise-doc-lens/viewer/?file=<encodedPath>';

test('offline vendor/ core bundles and full CJK cmaps/ exist and are non-empty', () => {
  const requiredVendorFiles = [
    'pdf.min.js',
    'pdf.worker.min.js',
    'pdf_viewer.css',
    'docx-preview.min.js',
    'jszip.min.js',
    'purify.min.js',
  ];

  for (const rel of requiredVendorFiles) {
    const full = path.join(VENDOR_DIR, rel);
    assert.equal(fs.existsSync(full), true, `Missing offline vendor bundle: ${rel}`);
    assert.ok(fs.statSync(full).size > 1024, `Vendor bundle unexpectedly small: ${rel}`);
  }

  const cmapsDir = path.join(VENDOR_DIR, 'cmaps');
  assert.equal(fs.existsSync(cmapsDir), true, 'Missing vendor/cmaps directory');
  const cmapEntries = fs.readdirSync(cmapsDir);
  const bcmapFiles = cmapEntries.filter((f) => f.endsWith('.bcmap'));
  assert.ok(bcmapFiles.length >= 165, `Expected >=165 .bcmap files, got ${bcmapFiles.length}`);

  const requiredCjkMaps = [
    'UniGB-UCS2-H.bcmap',
    'UniGB-UTF16-H.bcmap',
    'GBK-EUC-H.bcmap',
    'UniCNS-UCS2-H.bcmap',
    'UniJIS-UCS2-H.bcmap',
    'UniKS-UCS2-H.bcmap',
  ];
  for (const cmap of requiredCjkMaps) {
    assert.equal(fs.existsSync(path.join(cmapsDir, cmap)), true, `Missing CJK cmap: ${cmap}`);
  }
});

test('Shared Contract brand identity, <=600B rules/AGENTS.md, deep-link consistency, and zero upstream brand residue', () => {
  const pluginJson = JSON.parse(fs.readFileSync(path.join(PKG_ROOT, 'plugin.json'), 'utf8'));
  assert.equal(pluginJson.name, 'windrise-doc-lens');
  assert.equal(pluginJson.displayName, 'Windrise Doc Lens');
  assert.equal(pluginJson.author, 'Windrise AI');
  assert.equal(pluginJson.repository, 'https://github.com/WindriseAI/windrise-agy-suite');

  const pkgJson = JSON.parse(fs.readFileSync(path.join(PKG_ROOT, 'package.json'), 'utf8'));
  assert.equal(pkgJson.name, 'windrise-doc-lens');

  // Excluded draft/banner assets must NOT be copied
  assert.equal(fs.existsSync(path.join(PKG_ROOT, 'docs', 'superpowers')), false);
  assert.equal(fs.existsSync(path.join(PKG_ROOT, 'assets', 'banner.jpg')), false);
  assert.equal(fs.existsSync(path.join(PKG_ROOT, 'assets', 'logo.svg')), true);

  // rules/AGENTS.md byte budget <= 600 bytes
  const agentsRaw = fs.readFileSync(path.join(PKG_ROOT, 'rules', 'AGENTS.md'));
  assert.ok(
    agentsRaw.byteLength <= 600,
    `rules/AGENTS.md must be <= 600 bytes, actual: ${agentsRaw.byteLength}`,
  );

  // 100% consistent deep-link template across all 4 required files
  const deepLinkCheckFiles = [
    'rules/AGENTS.md',
    'skills/doc-lens/SKILL.md',
    'sidecars/viewer/public/app.js',
    'scripts/install.mjs',
  ];
  for (const rel of deepLinkCheckFiles) {
    const text = fs.readFileSync(path.join(PKG_ROOT, rel), 'utf8');
    assert.ok(
      text.includes(EXPECTED_DEEP_LINK),
      `Expected ${rel} to contain exact deep-link template ${EXPECTED_DEEP_LINK}`,
    );
  }

  // Zero legacy upstream brand residue anywhere outside THIRD_PARTY_NOTICES.md
  const legacyAuthor = ['stellisle', 'app'].join('-');
  const legacyPkg = ['agy', 'doc', 'lens'].join('-');
  const forbidden = new RegExp(`${legacyAuthor}|${legacyPkg}`, 'i');

  function walkCheck(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      const rel = path.relative(PKG_ROOT, full).replace(/\\/g, '/');
      if (rel.startsWith('sidecars/viewer/vendor')) continue;
      if (entry.isDirectory()) {
        walkCheck(full);
      } else if (entry.isFile() && rel !== 'THIRD_PARTY_NOTICES.md') {
        const content = fs.readFileSync(full, 'utf8');
        assert.doesNotMatch(
          content,
          forbidden,
          `Forbidden legacy brand string found in ${rel}`,
        );
      }
    }
  }
  walkCheck(PKG_ROOT);
});
