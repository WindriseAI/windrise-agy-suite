import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  ALLOWED_DOC_EXTS,
  convertLegacyDoc,
  discoverAllowedRoots,
  isProtectedGeminiPath,
  normalizeIncomingFilePath,
  resolveSafeDocumentPath,
  scanDocuments,
} from '../sidecars/viewer/doc-utils.mjs';

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'windrise-doc-lens-test-'));
}

function writeDoc(filePath, content = 'hello') {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content);
}

test('ALLOWED_DOC_EXTS strictly permits .docx, .doc, and .pdf', () => {
  assert.deepEqual([...ALLOWED_DOC_EXTS].sort(), ['.doc', '.docx', '.pdf']);
});

test('normalizeIncomingFilePath strips file:// URI, decodes spaces/CJK, and blocks null bytes', () => {
  assert.equal(
    normalizeIncomingFilePath('file:///tmp/%E6%8A%A5%E5%91%8A%20(1).pdf', 'darwin'),
    '/tmp/报告 (1).pdf',
  );
  assert.equal(
    normalizeIncomingFilePath('file:///D:/work/test%20doc.docx', 'win32'),
    'D:\\work\\test doc.docx',
  );
  assert.equal(normalizeIncomingFilePath('  /tmp/plain.docx  ', 'darwin'), '/tmp/plain.docx');
  assert.equal(normalizeIncomingFilePath('D:/work/bad\0.pdf', 'win32'), '');
  assert.equal(normalizeIncomingFilePath('', 'darwin'), '');
});

test('resolveSafeDocumentPath enforces workspace containment, extension allowlist, and symlink/junction isolation', () => {
  const tmp = makeTempDir();
  try {
    const workspace = path.join(tmp, 'workspace');
    const outside = path.join(tmp, 'outside');
    const docxFile = path.join(workspace, 'docs', 'report.docx');
    const txtFile = path.join(workspace, 'docs', 'secret.txt');
    const outsidePdf = path.join(outside, 'external.pdf');
    const outsideKey = path.join(outside, 'id_rsa');
    writeDoc(docxFile, 'PK\x03\x04');
    writeDoc(txtFile, 'nope');
    writeDoc(outsidePdf, '%PDF-1.4');
    writeDoc(outsideKey, 'PRIVATE KEY');

    let symlinkCreated = false;
    const symlinkEscape = path.join(workspace, 'docs', 'escape.pdf');
    try {
      fs.symlinkSync(outsidePdf, symlinkEscape);
      symlinkCreated = true;
    } catch {
      // Windows non-elevated symlink fallback: test directory junction containment
      const junctionDir = path.join(workspace, 'docs', 'junction-outside');
      fs.symlinkSync(outside, junctionDir, 'junction');
    }

    const allowedRoots = [fs.realpathSync(workspace)];
    const approvedFiles = new Set();

    const okRes = resolveSafeDocumentPath(docxFile, { allowedRoots, approvedFiles });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.ext, '.docx');
    assert.equal(okRes.inAllowedRoot, true);

    const badExt = resolveSafeDocumentPath(txtFile, { allowedRoots, approvedFiles });
    assert.equal(badExt.ok, false);
    assert.equal(badExt.status, 403);

    const outRes = resolveSafeDocumentPath(outsidePdf, { allowedRoots, approvedFiles });
    assert.equal(outRes.ok, false);
    assert.equal(outRes.status, 403);
    assert.equal(outRes.externalPending?.ext, '.pdf');

    const escapedPath = symlinkCreated
      ? symlinkEscape
      : path.join(workspace, 'docs', 'junction-outside', 'external.pdf');
    const escapeRes = resolveSafeDocumentPath(escapedPath, { allowedRoots, approvedFiles });
    assert.equal(escapeRes.ok, false);
    assert.equal(escapeRes.status, 403);

    approvedFiles.add(fs.realpathSync(outsidePdf));
    const approvedRes = resolveSafeDocumentPath(outsidePdf, { allowedRoots, approvedFiles });
    assert.equal(approvedRes.ok, true);
    assert.equal(approvedRes.approved, true);

    const nonDocOut = resolveSafeDocumentPath(outsideKey, { allowedRoots, approvedFiles });
    assert.equal(nonDocOut.ok, false);
    assert.equal(nonDocOut.externalPending, undefined);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('.gemini directory isolation permits antigravity brain/scratch artifacts while blocking .gemini/config & state dirs', () => {
  const fakeHome = makeTempDir();
  try {
    const brainDoc = path.join(fakeHome, '.gemini', 'antigravity', 'brain', 'conv-101', 'brief.pdf');
    const otherBrainDoc = path.join(fakeHome, '.gemini', 'antigravity', 'brain', 'conv-999', 'other.pdf');
    const scratchDoc = path.join(fakeHome, '.gemini', 'antigravity', 'scratch', 'draft.docx');
    const configSecret = path.join(fakeHome, '.gemini', 'config', 'secret.pdf');
    const stateSecret = path.join(fakeHome, '.gemini', 'windrise-agy', 'audit.pdf');
    const wsDir = path.join(fakeHome, 'project');
    const wsDoc = path.join(wsDir, 'spec.docx');

    writeDoc(brainDoc, '%PDF-1.7');
    writeDoc(otherBrainDoc, '%PDF-1.7');
    writeDoc(scratchDoc, 'PK\x03\x04');
    writeDoc(configSecret, '%PDF-1.7');
    writeDoc(stateSecret, '%PDF-1.7');
    writeDoc(wsDoc, 'PK\x03\x04');

    assert.equal(isProtectedGeminiPath(fs.realpathSync(brainDoc), { homeDir: fakeHome }), false);
    assert.equal(isProtectedGeminiPath(fs.realpathSync(scratchDoc), { homeDir: fakeHome }), false);
    assert.equal(isProtectedGeminiPath(fs.realpathSync(configSecret), { homeDir: fakeHome }), true);
    assert.equal(isProtectedGeminiPath(fs.realpathSync(stateSecret), { homeDir: fakeHome }), true);

    const roots = discoverAllowedRoots({
      env: { ANTIGRAVITY_CONVERSATION_ID: 'conv-101' },
      homeDir: fakeHome,
      cwd: wsDir,
    });

    assert.equal(
      resolveSafeDocumentPath(brainDoc, { allowedRoots: roots, homeDir: fakeHome }).ok,
      true,
    );
    assert.equal(
      resolveSafeDocumentPath(scratchDoc, { allowedRoots: roots, homeDir: fakeHome }).ok,
      true,
    );
    // Other conversation's brain dir is outside allowed roots
    const otherConvRes = resolveSafeDocumentPath(otherBrainDoc, { allowedRoots: roots, homeDir: fakeHome });
    assert.equal(otherConvRes.ok, false);
    assert.equal(otherConvRes.status, 403);

    // Even if fakeHome itself were passed as a workspace root, .gemini/config & .gemini/windrise-agy remain strictly blocked
    const homeAsRoot = [fs.realpathSync(fakeHome)];
    const blockedConfig = resolveSafeDocumentPath(configSecret, {
      allowedRoots: homeAsRoot,
      homeDir: fakeHome,
    });
    assert.equal(blockedConfig.ok, false);
    assert.equal(blockedConfig.status, 403);
    assert.equal(blockedConfig.externalPending, undefined);

    const scanned = scanDocuments([{ path: fakeHome, source: 'workspace' }], { homeDir: fakeHome });
    const scannedNames = scanned.map((f) => f.name);
    assert.ok(!scannedNames.includes('secret.pdf'));
    assert.ok(!scannedNames.includes('audit.pdf'));
    assert.ok(scannedNames.includes('spec.docx'));
  } finally {
    fs.rmSync(fakeHome, { recursive: true, force: true });
  }
});

test('scanDocuments discovers .docx/.doc/.pdf while skipping node_modules and .git', () => {
  const tmp = makeTempDir();
  try {
    const ws = path.join(tmp, 'proj');
    writeDoc(path.join(ws, 'a.docx'), '1');
    writeDoc(path.join(ws, 'sub', 'b.PDF'), '2');
    writeDoc(path.join(ws, 'sub', 'legacy.doc'), '3');
    writeDoc(path.join(ws, 'README.md'), 'ignore');
    writeDoc(path.join(ws, 'node_modules', 'pkg', 'bad.pdf'), 'ignore');
    writeDoc(path.join(ws, '.git', 'bad.docx'), 'ignore');

    const docs = scanDocuments([{ path: ws, source: 'workspace' }]);
    const names = docs.map((d) => d.name).sort();
    assert.deepEqual(names, ['a.docx', 'b.PDF', 'legacy.doc']);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('convertLegacyDoc sanitizes HTML on macOS and returns clean fallback on Windows when soffice is absent', () => {
  const calls = [];
  const htmlRes = convertLegacyDoc('/tmp/sample.doc', {
    platform: 'darwin',
    execFileSyncImpl: (cmd, args) => {
      calls.push({ cmd, args });
      return '<html><body><h1 onclick="evil()">Hello</h1><a href="javascript:alert(1)">link</a><script>alert(1)</script></body></html>';
    },
  });
  assert.equal(calls[0].cmd, 'textutil');
  assert.equal(htmlRes.mode, 'html');
  assert.doesNotMatch(htmlRes.html, /<script/i);
  assert.doesNotMatch(htmlRes.html, /onclick=/i);
  assert.doesNotMatch(htmlRes.html, /javascript:/i);

  const winFallback = convertLegacyDoc('D:\\docs\\legacy.doc', {
    platform: 'win32',
    execFileSyncImpl: () => {
      const err = new Error('ENOENT');
      err.code = 'ENOENT';
      throw err;
    },
  });
  assert.equal(winFallback.mode, 'fallback');
  assert.match(winFallback.reason, /LibreOffice|system app/i);
});
