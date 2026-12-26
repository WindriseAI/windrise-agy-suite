import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolvePaths } from '../src/env.mjs';
import { startServer } from '../src/server.mjs';

function makeTempHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'windrise-agy-server-'));
}

test('server binds strictly to 127.0.0.1, enforces CSRF/Origin/Host, and serves Shared Contract APIs', async () => {
  const homeDir = makeTempHome();
  const paths = resolvePaths({ homeDir, platform: 'win32' });
  const srv = await startServer({ port: 0, paths });

  try {
    assert.ok(srv.url.startsWith('http://127.0.0.1:'));
    const baseUrl = `http://127.0.0.1:${srv.port}`;

    // 1. Unauthenticated API request rejected
    const unauth = await fetch(`${baseUrl}/api/status`);
    assert.equal(unauth.status, 403);

    // 2. Evil Origin rejected even with valid token
    const evilOrigin = await fetch(`${baseUrl}/api/status`, {
      headers: {
        'X-Windrise-Token': srv.token,
        Origin: 'https://evil.example.com',
      },
    });
    assert.equal(evilOrigin.status, 403);

    // 3. GET /api/status with X-Windrise-Token returns full 17-component payload
    const statusRes = await fetch(`${baseUrl}/api/status`, {
      headers: { 'X-Windrise-Token': srv.token },
    });
    assert.equal(statusRes.status, 200);
    const statusJson = await statusRes.json();
    assert.equal(statusJson.suiteName, 'Windrise AGY Suite');
    assert.equal(statusJson.catalog.length, 17);
    assert.ok(statusJson.csrfToken);

    // 4. Backward-compatible X-Agy-Boost-Token header also accepted
    const compatRes = await fetch(`${baseUrl}/api/status`, {
      headers: { 'X-Agy-Boost-Token': srv.token },
    });
    assert.equal(compatRes.status, 200);

    // 5. POST /api/plan returns conflict warnings
    const planRes = await fetch(`${baseUrl}/api/plan`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Windrise-Token': srv.token,
      },
      body: JSON.stringify({
        profile: 'custom',
        only: ['codex-theme', 'agy-powertools'],
      }),
    });
    assert.equal(planRes.status, 200);
    const planJson = await planRes.json();
    assert.ok(Array.isArray(planJson.warnings) && planJson.warnings.length > 0);

    // 6. GET /api/doctor returns structured health report
    const docRes = await fetch(`${baseUrl}/api/doctor`, {
      headers: { 'X-Windrise-Token': srv.token },
    });
    assert.equal(docRes.status, 200);
    const docJson = await docRes.json();
    assert.ok(docJson.ruleBudget);
    assert.ok(Array.isArray(docJson.conflicts));

    // 7. Static Web Control Center assets are zero-CDN and contain expected mount IDs
    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(html.includes('Windrise AGY Suite'));
    assert.ok(html.includes('id="component-grid"'));
    assert.ok(html.includes('id="rule-budget-box"'));
    assert.ok(html.includes('id="conflict-panel"'));
    assert.ok(!/https?:\/\/cdn\./i.test(html), 'Web UI must not reference external CDNs');
    assert.ok(!/stellisle-app/i.test(html), 'Web UI must not contain legacy brand');

    const cssRes = await fetch(`${baseUrl}/styles.css`);
    assert.equal(cssRes.status, 200);
    const jsRes = await fetch(`${baseUrl}/app.js`);
    assert.equal(jsRes.status, 200);
  } finally {
    await srv.close();
    fs.rmSync(homeDir, { recursive: true, force: true });
  }
});
