import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeMirrorPrefix,
  rewriteGitHubUrl,
  buildReleaseBaseUrl,
} from '../src/mirror.mjs';

test('normalizeMirrorPrefix normalizes trailing slash and rejects non-http(s) prefixes', () => {
  assert.equal(normalizeMirrorPrefix(''), '');
  assert.equal(normalizeMirrorPrefix('   '), '');
  assert.equal(normalizeMirrorPrefix('https://ghfast.top'), 'https://ghfast.top/');
  assert.equal(normalizeMirrorPrefix('https://gh-proxy.com/'), 'https://gh-proxy.com/');
  assert.throws(() => normalizeMirrorPrefix('ftp://mirror.invalid/'), /http/i);
  assert.throws(() => normalizeMirrorPrefix('javascript:alert(1)'), /http/i);
});

test('rewriteGitHubUrl rewrites GitHub URLs without double-prefixing', () => {
  const repoUrl = 'https://github.com/WindriseAI/windrise-agy-suite.git';
  assert.equal(rewriteGitHubUrl(repoUrl, ''), repoUrl);
  const rewritten = rewriteGitHubUrl(repoUrl, 'https://ghfast.top');
  assert.equal(rewritten, 'https://ghfast.top/https://github.com/WindriseAI/windrise-agy-suite.git');
  assert.equal(rewriteGitHubUrl(rewritten, 'https://ghfast.top/'), rewritten);
});

test('buildReleaseBaseUrl supports latest and pinned tags with and without mirror', () => {
  const latestDirect = buildReleaseBaseUrl('2fa0/agy-vitals', 'latest', '');
  assert.equal(latestDirect, 'https://github.com/2fa0/agy-vitals/releases/latest/download');

  const pinnedMirrored = buildReleaseBaseUrl(
    'burnerous/antigravity-sidecar-studio',
    'v1.5.2',
    'https://gh-proxy.com'
  );
  assert.equal(
    pinnedMirrored,
    'https://gh-proxy.com/https://github.com/burnerous/antigravity-sidecar-studio/releases/download/v1.5.2'
  );
});
