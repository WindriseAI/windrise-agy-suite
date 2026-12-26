import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  canonicalizeRoots,
  convertLegacyDoc,
  discoverAllowedRoots,
  isWithinRoot,
  normalizeIncomingFilePath,
  resolveSafeDocumentPath,
  scanDocuments,
} from './doc-utils.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const VENDOR_DIR = path.join(__dirname, 'vendor');

const MIME_MAP = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'application/javascript; charset=utf-8'],
  ['.mjs', 'application/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.bcmap', 'application/octet-stream'],
  ['.properties', 'text/plain; charset=utf-8'],
  ['.pdf', 'application/pdf'],
  ['.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  ['.doc', 'application/msword'],
]);

function hasTraversal(rawPath) {
  let decoded = rawPath;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    return true;
  }
  return (
    rawPath.includes('\0') ||
    decoded.includes('\0') ||
    rawPath.includes('\\') ||
    decoded.includes('\\') ||
    decoded.split('/').some((seg) => seg === '..')
  );
}

function defaultOpenExternal(realPath, { reveal = false, platform = process.platform } = {}) {
  let cmd;
  let args;
  if (platform === 'darwin') {
    cmd = 'open';
    args = reveal ? ['-R', realPath] : [realPath];
  } else if (platform === 'win32') {
    if (reveal) {
      cmd = 'explorer.exe';
      args = [`/select,${realPath}`];
    } else {
      cmd = 'cmd';
      args = ['/c', 'start', '', realPath];
    }
  } else {
    cmd = 'xdg-open';
    args = [reveal ? path.dirname(realPath) : realPath];
  }

  const child = spawn(cmd, args, {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
}

export function createViewerHandlers({
  workspaceRoots,
  extraRoots,
  publicDir = PUBLIC_DIR,
  vendorDir = VENDOR_DIR,
  platform = process.platform,
  env = process.env,
  homeDir = os.homedir(),
  cwd = process.cwd(),
  openExternalFn = defaultOpenExternal,
  sendMessageFn = null,
} = {}) {
  const approvedFiles = new Set();
  const approvalSecret = crypto.randomBytes(32);
  let syncedWorkspaceRoots = null;

  function issueApprovalToken(realPath) {
    const keyPath = platform === 'win32' ? String(realPath).toLowerCase() : String(realPath);
    return crypto
      .createHmac('sha256', approvalSecret)
      .update(`windrise-doc-lens:approve:${keyPath}`)
      .digest('hex');
  }

  function verifyApprovalToken(realPath, candidateToken) {
    if (typeof candidateToken !== 'string' || !/^[0-9a-f]{64}$/i.test(candidateToken.trim())) {
      return false;
    }
    const expected = Buffer.from(issueApprovalToken(realPath), 'hex');
    const actual = Buffer.from(candidateToken.trim().toLowerCase(), 'hex');
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  }

  function getAllowedRoots() {
    const baseRoots = [];
    if (Array.isArray(syncedWorkspaceRoots)) {
      for (const p of syncedWorkspaceRoots) {
        baseRoots.push({ path: p, source: 'workspace' });
      }
    }
    if (Array.isArray(workspaceRoots) || Array.isArray(extraRoots)) {
      baseRoots.push(...(workspaceRoots ?? []), ...(extraRoots ?? []));
      return canonicalizeRoots(baseRoots);
    }
    baseRoots.push(...discoverAllowedRoots({ env, homeDir, cwd }));
    return canonicalizeRoots(baseRoots);
  }

  async function apiSyncWorkspaces(data = {}) {
    const uris = Array.isArray(data?.workspaceUris) ? data.workspaceUris : [];
    const next = [];
    for (const item of uris) {
      const normalized = normalizeIncomingFilePath(String(item ?? ''), platform);
      if (normalized) {
        next.push(normalized);
      }
    }
    syncedWorkspaceRoots = canonicalizeRoots(next.map((p) => ({ path: p, source: 'workspace' }))).map(
      (r) => r.path,
    );
    return { status: 200, ok: true, roots: syncedWorkspaceRoots };
  }

  function buildDocResponsePayload(resolved) {
    return {
      path: resolved.realPath,
      name: resolved.name,
      ext: resolved.ext,
      size: resolved.size,
      mtimeMs: resolved.mtimeMs,
      inAllowedRoot: resolved.inAllowedRoot,
      approved: resolved.approved,
    };
  }

  async function apiFiles(params = {}) {
    const roots = getAllowedRoots();
    const files = scanDocuments(roots, { homeDir, platform });
    for (const approvedPath of approvedFiles) {
      if (files.some((f) => f.path === approvedPath)) {
        continue;
      }
      const check = resolveSafeDocumentPath(approvedPath, {
        allowedRoots: roots,
        approvedFiles,
        homeDir,
        platform,
      });
      if (check.ok) {
        files.unshift({
          ...buildDocResponsePayload(check),
          source: 'approved',
        });
      }
    }

    let selectedFile = null;
    let externalPending = null;
    let fileError = null;

    if (typeof params.file === 'string' && params.file.trim()) {
      const check = resolveSafeDocumentPath(params.file, {
        allowedRoots: roots,
        approvedFiles,
        homeDir,
        platform,
      });
      if (check.ok) {
        selectedFile = buildDocResponsePayload(check);
      } else if (check.externalPending) {
        externalPending = {
          ...check.externalPending,
          approvalToken: issueApprovalToken(check.externalPending.path),
        };
      } else {
        fileError = check.reason;
      }
    }

    return {
      ok: true,
      platform,
      roots: roots.map((r) => r.path),
      files,
      selectedFile,
      externalPending,
      fileError,
    };
  }

  async function apiApproveExternal(data = {}) {
    const rawPath = normalizeIncomingFilePath(data?.path ?? '', platform);
    if (!rawPath) {
      return { status: 400, ok: false, error: 'Missing file path' };
    }
    const roots = getAllowedRoots();
    const probe = resolveSafeDocumentPath(rawPath, {
      allowedRoots: roots,
      approvedFiles: new Set(),
      homeDir,
      platform,
    });
    if (probe.ok) {
      return { status: 200, ok: true, file: buildDocResponsePayload(probe) };
    }
    if (probe.externalPending) {
      const token = data?.token ?? data?.approvalToken ?? '';
      if (!verifyApprovalToken(probe.externalPending.path, token)) {
        return {
          status: 403,
          ok: false,
          error: 'Invalid or missing external approval token',
        };
      }
      approvedFiles.add(probe.externalPending.path);
      return {
        status: 200,
        ok: true,
        file: {
          ...probe.externalPending,
          inAllowedRoot: false,
          approved: true,
        },
      };
    }
    return { status: probe.status || 403, ok: false, error: probe.reason };
  }

  async function apiMeta(params = {}) {
    const check = resolveSafeDocumentPath(params.path ?? '', {
      allowedRoots: getAllowedRoots(),
      approvedFiles,
      homeDir,
      platform,
    });
    if (!check.ok) {
      return { status: check.status, ok: false, error: check.reason };
    }
    return {
      status: 200,
      ok: true,
      file: buildDocResponsePayload(check),
    };
  }

  async function apiFile(params = {}) {
    const check = resolveSafeDocumentPath(params.path ?? '', {
      allowedRoots: getAllowedRoots(),
      approvedFiles,
      homeDir,
      platform,
    });
    if (!check.ok) {
      return {
        status: check.status,
        contentType: 'application/json; charset=utf-8',
        body: JSON.stringify({ ok: false, error: check.reason }),
      };
    }

    if (check.ext === '.doc') {
      const converted = convertLegacyDoc(check.realPath, { platform });
      return {
        status: 200,
        contentType: 'application/json; charset=utf-8',
        body: JSON.stringify({ ok: true, ext: '.doc', name: check.name, ...converted }),
      };
    }

    const bytes = fs.readFileSync(check.realPath);
    return {
      status: 200,
      contentType: MIME_MAP.get(check.ext) || 'application/octet-stream',
      body: bytes,
      headers: {
        'Cache-Control': 'no-store',
      },
    };
  }

  async function apiOpenExternal(data = {}) {
    const check = resolveSafeDocumentPath(data?.path ?? '', {
      allowedRoots: getAllowedRoots(),
      approvedFiles,
      homeDir,
      platform,
    });
    if (!check.ok) {
      return { status: check.status, ok: false, error: check.reason };
    }
    openExternalFn(check.realPath, { reveal: Boolean(data?.reveal), platform });
    return { status: 200, ok: true };
  }

  async function apiQuote(data = {}) {
    const rawMessage = typeof data?.message === 'string' ? data.message.trim() : '';
    const excerpt = typeof data?.excerpt === 'string' ? data.excerpt.trim() : '';
    const file = typeof data?.file === 'string' ? data.file.trim() : '';
    const location = typeof data?.location === 'string' ? data.location.trim() : '';

    if (!excerpt && !rawMessage) {
      return { status: 400, ok: false, error: 'Missing excerpt text' };
    }
    if (typeof sendMessageFn !== 'function') {
      return { status: 503, ok: false, error: 'Antigravity conversation bridge is not active' };
    }

    let formatted = rawMessage;
    if (!formatted) {
      const header = file
        ? `> [Windrise Doc Lens] ${path.basename(file)}${location ? ` (${location})` : ''}`
        : '> [Windrise Doc Lens] Quote';
      const quoted = excerpt
        .split(/\r?\n/)
        .slice(0, 40)
        .map((line) => `> ${line}`)
        .join('\n');
      formatted = `${header}\n${quoted}`;
    }

    await sendMessageFn(formatted);
    return { status: 200, ok: true };
  }

  async function serveStatic(urlPathname, { injectPreload = false } = {}) {
    const cleanPath = String(urlPathname || '/').split('?')[0];
    if (hasTraversal(cleanPath)) {
      return { status: 403, contentType: 'text/plain; charset=utf-8', body: 'Forbidden' };
    }

    const isVendor = cleanPath.startsWith('/vendor/');
    const baseDir = isVendor ? vendorDir : publicDir;
    const rel = isVendor
      ? cleanPath.slice('/vendor/'.length)
      : cleanPath === '/'
        ? 'index.html'
        : cleanPath.replace(/^\/+/, '');

    let realBase;
    let realTarget;
    try {
      realBase = fs.realpathSync(baseDir);
      realTarget = fs.realpathSync(path.resolve(baseDir, rel));
    } catch {
      return { status: 404, contentType: 'text/plain; charset=utf-8', body: 'Not found' };
    }

    if (!isWithinRoot(realTarget, realBase, platform) || !fs.statSync(realTarget).isFile()) {
      return { status: 403, contentType: 'text/plain; charset=utf-8', body: 'Forbidden' };
    }

    const ext = path.extname(realTarget).toLowerCase();
    const contentType = MIME_MAP.get(ext) || 'application/octet-stream';

    if (ext === '.html' && injectPreload) {
      let html = fs.readFileSync(realTarget, 'utf8');
      if (!html.includes('/preload.js')) {
        html = html.replace('</head>', '  <script src="/preload.js"></script>\n</head>');
      }
      return { status: 200, contentType, body: html };
    }

    return {
      status: 200,
      contentType,
      body: fs.readFileSync(realTarget),
    };
  }

  return {
    apiFiles,
    apiSyncWorkspaces,
    apiApproveExternal,
    apiMeta,
    apiFile,
    apiOpenExternal,
    apiQuote,
    issueApprovalToken,
    verifyApprovalToken,
    serveStatic,
  };
}

function collectFilesRecursively(baseDir, prefix = '') {
  const routes = [];
  if (!fs.existsSync(baseDir)) {
    return routes;
  }
  for (const entry of fs.readdirSync(baseDir, { withFileTypes: true })) {
    const full = path.join(baseDir, entry.name);
    const route = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) {
      routes.push(...collectFilesRecursively(full, route));
    } else if (entry.isFile()) {
      routes.push(route);
    }
  }
  return routes;
}

async function loadSidecarSdk() {
  try {
    return await import('sidecar_sdk');
  } catch {
    const sdkPath = path.join(os.homedir(), '.gemini', 'config', 'node_modules', 'sidecar_sdk', 'index.mjs');
    return await import(pathToFileURL(sdkPath).href);
  }
}

export async function startSidecar() {
  const { Response, SidecarApp } = await loadSidecarSdk();
  const app = new SidecarApp();

  const handlers = createViewerHandlers({
    sendMessageFn: async (message) => {
      const convId = app.config.conversationId;
      if (!convId) {
        throw new Error('No active conversation ID');
      }
      return app.sendMessage(convId, message);
    },
  });

  const toJsonResponse = (res) =>
    new Response(JSON.stringify(res), {
      status: res.status || 200,
      contentType: 'application/json; charset=utf-8',
    });

  app.page('/', async () => {
    const res = await handlers.serveStatic('/', { injectPreload: true });
    return new Response(res.body, { contentType: res.contentType, status: res.status });
  });

  for (const route of collectFilesRecursively(PUBLIC_DIR, '')) {
    if (route === '/index.html') {
      continue;
    }
    app.page(route, async () => {
      const res = await handlers.serveStatic(route);
      return new Response(res.body, { contentType: res.contentType, status: res.status });
    });
  }

  for (const route of collectFilesRecursively(VENDOR_DIR, '/vendor')) {
    app.page(route, async () => {
      const res = await handlers.serveStatic(route);
      return new Response(res.body, { contentType: res.contentType, status: res.status });
    });
  }

  app.api('/api/files', (data) => handlers.apiFiles(data), 'GET');
  app.api('/api/meta', async (data) => toJsonResponse(await handlers.apiMeta(data)), 'GET');
  app.api('/api/file', async (data) => {
    const res = await handlers.apiFile(data);
    return new Response(res.body, {
      status: res.status,
      contentType: res.contentType,
      headers: res.headers,
    });
  }, 'GET');
  app.api('/api/sync-workspaces', async (data) => toJsonResponse(await handlers.apiSyncWorkspaces(data)), 'POST');
  app.api('/api/approve-external', async (data) => toJsonResponse(await handlers.apiApproveExternal(data)), 'POST');
  app.api('/api/open-external', async (data) => toJsonResponse(await handlers.apiOpenExternal(data)), 'POST');
  app.api('/api/quote', async (data) => toJsonResponse(await handlers.apiQuote(data)), 'POST');
  app.api('/_sidecar/send-message', async (data) => toJsonResponse(await handlers.apiQuote(data)), 'POST');

  await app.run();
  return app;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  startSidecar().catch((err) => {
    console.error('[windrise-doc-lens] Failed to start sidecar:', err);
    process.exit(1);
  });
}
