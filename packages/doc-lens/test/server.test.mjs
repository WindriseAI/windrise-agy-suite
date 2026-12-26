import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { createViewerHandlers } from '../sidecars/viewer/server.mjs';

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'windrise-doc-lens-srv-'));
}

test('createViewerHandlers enforces path isolation, rejects forged/missing tokens, and unlocks external file only with valid token', async () => {
  const tmp = makeTempDir();
  try {
    const ws = path.join(tmp, 'workspace');
    const outside = path.join(tmp, 'outside');
    const wsPdf = path.join(ws, 'spec.pdf');
    const extDocx = path.join(outside, 'contract.docx');
    const siblingPdf = path.join(outside, 'sibling.pdf');
    fs.mkdirSync(ws, { recursive: true });
    fs.mkdirSync(outside, { recursive: true });
    fs.writeFileSync(wsPdf, '%PDF-1.7\nhello');
    fs.writeFileSync(extDocx, 'PK\x03\x04docx-bytes');
    fs.writeFileSync(siblingPdf, '%PDF-1.7\nsibling');

    const quotes = [];
    const handlers = createViewerHandlers({
      workspaceRoots: [{ path: fs.realpathSync(ws), source: 'workspace' }],
      extraRoots: [],
      sendMessageFn: async (msg) => {
        quotes.push(msg);
      },
    });

    const listRes = await handlers.apiFiles({});
    assert.equal(listRes.files.length, 1);
    assert.equal(listRes.files[0].name, 'spec.pdf');

    // Deep link to workspace file auto-selects it
    const deepWs = await handlers.apiFiles({ file: wsPdf });
    assert.equal(deepWs.selectedFile.name, 'spec.pdf');

    // Deep link to external file MUST NOT auto-allowlist via GET, but issues per-file approvalToken
    const deepExt = await handlers.apiFiles({ file: extDocx });
    assert.equal(deepExt.selectedFile, null);
    assert.equal(deepExt.externalPending.name, 'contract.docx');
    assert.match(deepExt.externalPending.approvalToken, /^[0-9a-f]{64}$/);

    // Direct GET/POST before token approval MUST be rejected with 403
    assert.equal((await handlers.apiMeta({ path: extDocx })).status, 403);
    assert.equal((await handlers.apiFile({ path: extDocx })).status, 403);
    assert.equal((await handlers.apiOpenExternal({ path: extDocx })).status, 403);

    // POST /api/approve-external WITHOUT token MUST fail with 403
    const noTokenRes = await handlers.apiApproveExternal({ path: extDocx });
    assert.equal(noTokenRes.ok, false);
    assert.equal(noTokenRes.status, 403);

    // POST /api/approve-external with FORGED token MUST fail with 403
    const forgedRes = await handlers.apiApproveExternal({
      path: extDocx,
      token: '0'.repeat(64),
    });
    assert.equal(forgedRes.ok, false);
    assert.equal(forgedRes.status, 403);

    // Token issued for extDocx MUST NOT unlock siblingPdf (path-bound HMAC)
    const crossPathRes = await handlers.apiApproveExternal({
      path: siblingPdf,
      token: deepExt.externalPending.approvalToken,
    });
    assert.equal(crossPathRes.ok, false);
    assert.equal(crossPathRes.status, 403);

    // Valid token unlocks extDocx
    const approveRes = await handlers.apiApproveExternal({
      path: extDocx,
      token: deepExt.externalPending.approvalToken,
    });
    assert.equal(approveRes.ok, true);
    assert.equal(approveRes.status, 200);

    const okFile = await handlers.apiFile({ path: extDocx });
    assert.equal(okFile.status, 200);
    assert.equal(Buffer.from(okFile.body).toString('utf8'), 'PK\x03\x04docx-bytes');

    // Sibling file in same outside folder remains strictly blocked
    assert.equal((await handlers.apiFile({ path: siblingPdf })).status, 403);

    // Quote-to-AI formats Windrise Doc Lens header
    const quoteRes = await handlers.apiQuote({
      file: 'spec.pdf',
      location: 'p.2',
      excerpt: '关键条款摘录',
    });
    assert.equal(quoteRes.ok, true);
    assert.match(quotes[0], /\[Windrise Doc Lens\] spec\.pdf \(p\.2\)/);

    // Dynamic workspace sync
    const ws2 = path.join(tmp, 'workspace2');
    fs.mkdirSync(ws2, { recursive: true });
    fs.writeFileSync(path.join(ws2, 'notes.docx'), 'PK\x03\x04ws2');
    const syncRes = await handlers.apiSyncWorkspaces({
      workspaceUris: [pathToFileURL(ws2).href],
    });
    assert.equal(syncRes.ok, true);
    const listAfterSync = await handlers.apiFiles({});
    assert.ok(listAfterSync.files.some((f) => f.name === 'notes.docx'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('static asset handler blocks path traversal and serves 100% offline vendor & UI assets', async () => {
  const handlers = createViewerHandlers({ workspaceRoots: [], extraRoots: [] });

  assert.equal((await handlers.serveStatic('/vendor/../../package.json')).status, 403);
  assert.equal((await handlers.serveStatic('/vendor/%2e%2e/%2e%2e/plugin.json')).status, 403);
  assert.equal((await handlers.serveStatic('/..\\..\\plugin.json')).status, 403);

  const vendorPdf = await handlers.serveStatic('/vendor/pdf.min.js');
  assert.equal(vendorPdf.status, 200);
  assert.match(vendorPdf.contentType, /javascript/);

  const vendorCmap = await handlers.serveStatic('/vendor/cmaps/UniGB-UCS2-H.bcmap');
  assert.equal(vendorCmap.status, 200);
  assert.ok(vendorCmap.body.length > 100);

  const html = await handlers.serveStatic('/', { injectPreload: true });
  assert.equal(html.status, 200);
  const htmlText = Buffer.from(html.body).toString('utf8');
  assert.match(htmlText, /\/preload\.js/);
  assert.match(htmlText, /Windrise Doc Lens/);
  assert.match(htmlText, /\/vendor\/pdf\.min\.js/);
  assert.match(htmlText, /\/vendor\/docx-preview\.min\.js/);
  assert.doesNotMatch(htmlText, /https?:\/\//i);

  const appJsRes = await handlers.serveStatic('/app.js');
  assert.equal(appJsRes.status, 200);
  const appText = Buffer.from(appJsRes.body).toString('utf8');
  assert.match(appText, /\/api\/approve-external/);
  assert.match(appText, /\/_sidecar\/send-message/);
  assert.match(appText, /sidecar:\/\/windrise-doc-lens\/viewer\/\?file=<encodedPath>/);
});
