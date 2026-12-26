/**
 * Local authenticated 127.0.0.1 HTTP + SSE Control Center server
 * for Windrise AGY Suite.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { CATALOG, CATEGORIES, PROFILES, resolveSelection } from './catalog.mjs';
import { detectEnvironment, resolvePaths } from './env.mjs';
import {
  createBackup,
  isPlainObject,
  listBackups,
  readKitState,
  restoreBackup,
} from './backup.mjs';
import {
  readAgyVitalsConfig,
  readCodexThemeConfig,
  updateAgyVitalsConfig,
  updateCodexThemeConfig,
} from './theme-config.mjs';
import {
  installComponents,
  setComponentEnabled,
  uninstallComponents,
  updateComponents,
} from './installer.mjs';
import { runDoctor } from './doctor.mjs';

const BIND_HOST = '127.0.0.1';
const SUITE_NAME = 'Windrise AGY Suite';
const COOKIE_NAMES = ['windrise_agy_token', 'agy_boost_token'];
const TOKEN_HEADERS = ['x-windrise-token', 'x-agy-boost-token'];
const MAX_JSON_BODY_BYTES = 64 * 1024;
const HARD_BODY_ABORT_BYTES = 4 * 1024 * 1024;
const MAX_RETAINED_JOBS = 50;

const ALLOWED_ACTIONS = new Set(['install', 'update', 'uninstall', 'doctor', 'backup', 'restore']);
const MUTATING_ACTIONS = new Set(['install', 'update', 'uninstall', 'backup', 'restore']);
const HOST_ALLOWLIST_RE = /^(127\.0\.0\.1|localhost)(?::(\d{1,5}))?$/i;
const JOB_STREAM_RE = /^\/api\/jobs\/([^/]+)\/stream$/;
const JOB_STATUS_RE = /^\/api\/jobs\/([^/]+)$/;

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_WEB_DIR = path.resolve(MODULE_DIR, '..', 'web');
const PKG_PATH = path.resolve(MODULE_DIR, '..', 'package.json');

function readSuiteVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(PKG_PATH, 'utf8'));
    return typeof pkg.version === 'string' ? pkg.version : '1.0.0';
  } catch {
    return '1.0.0';
  }
}

const SUITE_VERSION = readSuiteVersion();

const MIME_TYPES = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'application/javascript; charset=utf-8'],
  ['.mjs', 'application/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.ico', 'image/x-icon'],
  ['.txt', 'text/plain; charset=utf-8'],
]);

const BASE_SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
};

class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function timingSafeTokenEqual(candidate, expected) {
  if (typeof candidate !== 'string' || typeof expected !== 'string' || expected.length === 0) {
    return false;
  }
  const a = Buffer.from(candidate, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (typeof cookieHeader !== 'string' || cookieHeader.length === 0) {
    return cookies;
  }
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) {
      continue;
    }
    const name = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (name.length > 0) {
      cookies[name] = value;
    }
  }
  return cookies;
}

function isAllowedHost(hostHeader, boundPort) {
  if (typeof hostHeader !== 'string') {
    return false;
  }
  const match = HOST_ALLOWLIST_RE.exec(hostHeader.trim());
  if (!match) {
    return false;
  }
  const portPart = match[2];
  if (portPart !== undefined) {
    const parsedPort = Number(portPart);
    if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
      return false;
    }
  }
  if (boundPort > 0 && (portPart || '80') !== String(boundPort)) {
    return false;
  }
  return true;
}

function isAllowedOrigin(originHeader, boundPort) {
  if (originHeader === undefined) {
    return true;
  }
  if (typeof originHeader !== 'string' || originHeader.trim().length === 0 || originHeader === 'null') {
    return false;
  }
  let parsed;
  try {
    parsed = new URL(originHeader);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:') {
    return false;
  }
  if (parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost') {
    return false;
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/') {
    return false;
  }
  if (boundPort > 0 && (parsed.port || '80') !== String(boundPort)) {
    return false;
  }
  return true;
}

function isAuthorizedRequest(req, expectedToken) {
  for (const headerName of TOKEN_HEADERS) {
    const headerToken = req.headers[headerName];
    if (typeof headerToken === 'string' && timingSafeTokenEqual(headerToken, expectedToken)) {
      return true;
    }
  }
  const cookies = parseCookies(req.headers.cookie);
  for (const cookieName of COOKIE_NAMES) {
    const cookieToken = cookies[cookieName];
    if (typeof cookieToken === 'string' && timingSafeTokenEqual(cookieToken, expectedToken)) {
      return true;
    }
  }
  return false;
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    ...BASE_SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body, 'utf8'),
    ...extraHeaders,
  });
  res.end(body);
}

function readJsonBody(req, { maxBytes = MAX_JSON_BODY_BYTES, allowEmpty = false } = {}) {
  return new Promise((resolve, reject) => {
    const contentLengthHeader = req.headers['content-length'];
    let tooLarge = false;
    if (typeof contentLengthHeader === 'string' && contentLengthHeader.trim().length > 0) {
      const declared = Number(contentLengthHeader);
      if (Number.isFinite(declared) && declared > maxBytes) {
        tooLarge = true;
      }
    }

    const chunks = [];
    let totalBytes = 0;
    let settled = false;

    const fail = (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        tooLarge = true;
        chunks.length = 0;
        if (totalBytes > HARD_BODY_ABORT_BYTES) {
          req.destroy();
          fail(new HttpError(413, `Request body exceeds ${maxBytes} byte limit`));
        }
        return;
      }
      if (!tooLarge) {
        chunks.push(chunk);
      }
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      if (tooLarge) {
        reject(new HttpError(413, `Request body exceeds ${maxBytes} byte limit`));
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8');
      if (raw.trim().length === 0) {
        if (allowEmpty) {
          resolve({});
          return;
        }
        reject(new HttpError(400, 'Request body must be valid JSON'));
        return;
      }
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch {
        reject(new HttpError(400, 'Invalid JSON request body'));
        return;
      }
      if (!isPlainObject(parsed)) {
        reject(new HttpError(400, 'Request body must be a JSON object'));
        return;
      }
      resolve(parsed);
    });

    req.on('error', (err) => {
      fail(new HttpError(400, `Failed to read request body: ${err.message}`));
    });

    req.on('close', () => {
      if (!settled && !req.complete) {
        fail(new HttpError(400, 'Request aborted'));
      }
    });
  });
}

function hasPathTraversal(rawReqUrl) {
  if (typeof rawReqUrl !== 'string') {
    return true;
  }
  const qIndex = rawReqUrl.indexOf('?');
  const rawPath = qIndex === -1 ? rawReqUrl : rawReqUrl.slice(0, qIndex);
  if (rawPath.includes('\0') || rawPath.includes('\\')) {
    return true;
  }
  if (/(^|\/)\.\.(\/|$)/.test(rawPath)) {
    return true;
  }
  let decoded;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    return true;
  }
  if (decoded.includes('\0') || decoded.includes('\\') || /(^|\/)\.\.(\/|$)/.test(decoded)) {
    return true;
  }
  return false;
}

function formatSseFrame(evt) {
  return `id: ${evt.seq}\ndata: ${JSON.stringify(evt)}\n\n`;
}

function buildStateCatalog(doctor, platform) {
  const statusById = new Map((doctor?.components ?? []).map((comp) => [comp.id, comp]));
  return CATALOG.map((comp) => {
    const live = statusById.get(comp.id);
    const supported = comp.platforms.includes(platform);
    return {
      ...comp,
      installed: live?.installed ?? false,
      enabled: live?.enabled ?? false,
      managedByKit: live?.managedByKit ?? false,
      version: live?.version ?? null,
      status: live?.status ?? (supported ? 'not-installed' : 'unsupported'),
      details: live?.details ?? '',
      supported,
    };
  });
}

function safeReadConfig(readerFn, paths) {
  try {
    return { ok: true, config: readerFn(paths) };
  } catch (err) {
    return { ok: false, config: null, error: err instanceof Error ? err.message : String(err) };
  }
}

function safeReadState(paths) {
  try {
    return readKitState(paths);
  } catch {
    return { version: 1, installed: {}, managedComponents: {}, managedStatusLine: false };
  }
}

function validateJobPayload(action, body) {
  if (typeof action !== 'string' || !ALLOWED_ACTIONS.has(action)) {
    throw new HttpError(
      400,
      `Invalid job action "${action}": must be one of ${[...ALLOWED_ACTIONS].join(', ')}`,
    );
  }
  const components = body.components ?? body.only ?? body.ids;
  if (components !== undefined) {
    if (
      !Array.isArray(components) ||
      components.some((id) => typeof id !== 'string' || id.length === 0)
    ) {
      throw new HttpError(400, '"components" must be an array of non-empty strings');
    }
  }
  if (body.options !== undefined && !isPlainObject(body.options)) {
    throw new HttpError(400, '"options" must be a plain object');
  }
  const safeOptions = { ...(body.options ?? {}) };
  if (typeof body.profile === 'string' && safeOptions.profile === undefined) {
    safeOptions.profile = body.profile;
  }
  if (typeof body.mirror === 'string' && safeOptions.mirror === undefined) {
    safeOptions.mirror = body.mirror;
  }
  if (body.noCodexMetrics !== undefined && safeOptions.noCodexMetrics === undefined) {
    safeOptions.noCodexMetrics = Boolean(body.noCodexMetrics);
  }
  if (body.dryRun !== undefined && safeOptions.dryRun === undefined) {
    safeOptions.dryRun = Boolean(body.dryRun);
  }
  if (typeof body.label === 'string' && safeOptions.label === undefined) {
    safeOptions.label = body.label;
  }

  if (action === 'restore') {
    const backupId =
      typeof safeOptions.backupId === 'string'
        ? safeOptions.backupId.trim()
        : typeof body.backupId === 'string'
          ? body.backupId.trim()
          : '';
    if (!backupId) {
      throw new HttpError(400, 'restore action requires a non-empty "backupId"');
    }
    safeOptions.backupId = backupId;
  }

  return {
    action,
    components: Array.isArray(components) && components.length > 0 ? components : undefined,
    options: safeOptions,
  };
}

/**
 * Start the local authenticated 127.0.0.1 HTTP + SSE Control Center server.
 */
export async function startServer({
  port = 0,
  webDir = DEFAULT_WEB_DIR,
  paths,
  env = process.env,
  platform = process.platform,
  arch = process.arch,
  installerFns = {},
  doctorFn = runDoctor,
  token,
} = {}) {
  const effectiveToken =
    typeof token === 'string' && token.length > 0 ? token : crypto.randomBytes(32).toString('hex');
  const effectivePaths = paths ?? resolvePaths({ env, platform });
  const derivedHomeDir =
    effectivePaths?.homeDir ??
    (effectivePaths?.geminiDir ? path.dirname(effectivePaths.geminiDir) : undefined);
  const resolvedWebDir = path.resolve(webDir);

  const installFn = installerFns.installComponents ?? installComponents;
  const updateFn = installerFns.updateComponents ?? updateComponents;
  const uninstallFn = installerFns.uninstallComponents ?? uninstallComponents;
  const setEnabledFn = installerFns.setComponentEnabled ?? setComponentEnabled;
  const createBackupFn = installerFns.createBackup ?? createBackup;
  const restoreBackupFn = installerFns.restoreBackup ?? restoreBackup;
  const listBackupsFn = installerFns.listBackups ?? listBackups;

  const jobs = new Map();
  const globalSubscribers = new Set();
  let globalSeq = 0;
  let activeMutatingJobId = null;
  let boundPort = 0;

  function pushJobEvent(job, payload) {
    globalSeq += 1;
    const evt = {
      seq: job.events.length + 1,
      globalSeq,
      jobId: job.id,
      timestamp: new Date().toISOString(),
      ...payload,
    };
    job.events.push(evt);
    const frame = formatSseFrame(evt);
    for (const sub of job.subscribers) {
      if (!sub.writableEnded && !sub.destroyed) {
        sub.write(frame);
      }
    }
    for (const sub of globalSubscribers) {
      if (!sub.writableEnded && !sub.destroyed) {
        sub.write(frame);
      }
    }
    return evt;
  }

  function pruneOldJobs() {
    if (jobs.size <= MAX_RETAINED_JOBS) {
      return;
    }
    for (const [id, job] of jobs) {
      if (jobs.size <= MAX_RETAINED_JOBS) {
        break;
      }
      if (job.status !== 'running' && job.subscribers.size === 0) {
        jobs.delete(id);
      }
    }
  }

  function finishJob(job, { ok, summary = null, error = null, message }) {
    job.status = ok ? 'done' : 'error';
    job.finishedAt = new Date().toISOString();
    job.result = summary;
    job.error = error;
    job.message = message;

    pushJobEvent(job, {
      type: ok ? 'done' : 'error',
      status: job.status,
      action: job.action,
      ok,
      summary,
      error,
      message,
    });

    for (const sub of job.subscribers) {
      if (!sub.writableEnded && !sub.destroyed) {
        sub.end();
      }
    }
    job.subscribers.clear();
    pruneOldJobs();
  }

  async function executeJob(job, { action, components, options }) {
    let lastCompleteMessage = null;
    const forwardEvent = (evt) => {
      if (!evt || typeof evt !== 'object') {
        return;
      }
      if (evt.type === 'complete') {
        if (typeof evt.message === 'string') {
          lastCompleteMessage = evt.message;
        }
        pushJobEvent(job, {
          type: 'log',
          message: evt.message ?? `${action} finished.`,
        });
        return;
      }
      pushJobEvent(job, evt);
    };

    let outcomeOk = true;
    let summary = null;
    let errorMsg = null;
    let finalMessage = `${action} completed.`;

    try {
      if (action === 'install') {
        let selection;
        if (Array.isArray(components) && components.length > 0) {
          selection = {
            profile: options.profile ?? 'custom',
            only: components,
            skip: options.skip,
            noCodexMetrics: Boolean(options.noCodexMetrics),
          };
        } else if (typeof options.profile === 'string') {
          selection = {
            profile: options.profile,
            only: options.only,
            skip: options.skip,
            noCodexMetrics: Boolean(options.noCodexMetrics),
          };
        } else if (Array.isArray(options.only)) {
          selection = {
            profile: 'custom',
            only: options.only,
            skip: options.skip,
            noCodexMetrics: Boolean(options.noCodexMetrics),
          };
        } else {
          selection = {
            profile: 'full',
            skip: options.skip,
            noCodexMetrics: Boolean(options.noCodexMetrics),
          };
        }

        summary = await installFn({
          selection,
          mirror: typeof options.mirror === 'string' ? options.mirror : '',
          dryRun: Boolean(options.dryRun),
          paths: effectivePaths,
          env,
          platform,
          arch,
          onEvent: forwardEvent,
        });
        outcomeOk = summary?.ok !== false;
        finalMessage =
          lastCompleteMessage ??
          (outcomeOk ? 'Installation completed successfully.' : 'Installation completed with errors.');
      } else if (action === 'update') {
        const only = Array.isArray(components) && components.length > 0 ? components : options.only;
        summary = await updateFn({
          only,
          mirror: typeof options.mirror === 'string' ? options.mirror : '',
          dryRun: Boolean(options.dryRun),
          paths: effectivePaths,
          env,
          platform,
          arch,
          onEvent: forwardEvent,
        });
        outcomeOk = summary?.ok !== false;
        finalMessage =
          lastCompleteMessage ??
          (outcomeOk ? 'Update completed successfully.' : 'Update completed with errors.');
      } else if (action === 'uninstall') {
        const only = Array.isArray(components) ? components : options.only;
        const hasOnly = Array.isArray(only) && only.length > 0;
        const all = !hasOnly && options.all === true;
        summary = await uninstallFn({
          only,
          all,
          includePreexisting: Boolean(options.includePreexisting),
          dryRun: Boolean(options.dryRun),
          paths: effectivePaths,
          env,
          platform,
          arch,
          onEvent: forwardEvent,
        });
        outcomeOk = summary?.ok !== false;
        finalMessage =
          lastCompleteMessage ??
          (outcomeOk ? 'Uninstall completed successfully.' : 'Uninstall completed with errors.');
      } else if (action === 'doctor') {
        pushJobEvent(job, { type: 'start', message: 'Running health check (doctor)...' });
        summary = await doctorFn({ paths: effectivePaths, env, platform, arch });
        outcomeOk = summary?.ok !== false;
        finalMessage = outcomeOk
          ? 'Doctor checks passed with no actionable issues.'
          : 'Doctor detected actionable issues.';
      } else if (action === 'backup') {
        pushJobEvent(job, { type: 'start', message: 'Creating backup snapshot...' });
        const label = typeof options.label === 'string' ? options.label : 'manual';
        summary = await createBackupFn(effectivePaths, label);
        pushJobEvent(job, {
          type: 'backup',
          message: `Created backup snapshot ${summary.id} (${summary.files.length} file(s))`,
          backup: summary,
        });
        outcomeOk = true;
        finalMessage = `Backup snapshot ${summary.id} created.`;
      } else if (action === 'restore') {
        const backupId = options.backupId;
        pushJobEvent(job, { type: 'start', message: `Restoring backup snapshot ${backupId}...` });
        summary = await restoreBackupFn(effectivePaths, backupId);
        outcomeOk = true;
        finalMessage = `Restored ${summary.restored.length} file(s) from ${backupId}.`;
      }
    } catch (err) {
      outcomeOk = false;
      errorMsg = err instanceof Error ? err.message : String(err);
      finalMessage = `${action} failed: ${errorMsg}`;
      pushJobEvent(job, { type: 'log', message: finalMessage });
    } finally {
      if (job.mutating && activeMutatingJobId === job.id) {
        activeMutatingJobId = null;
      }
      finishJob(job, {
        ok: outcomeOk,
        summary,
        error: errorMsg,
        message: finalMessage,
      });
    }
  }

  function enqueueJob(res, { action, components, options }) {
    const mutating = MUTATING_ACTIONS.has(action);
    if (mutating && activeMutatingJobId !== null) {
      sendJson(res, 409, {
        error: 'Another mutating job is already running',
        activeJobId: activeMutatingJobId,
      });
      return;
    }

    const job = {
      id: crypto.randomUUID(),
      action,
      mutating,
      status: 'running',
      startedAt: new Date().toISOString(),
      finishedAt: null,
      message: null,
      events: [],
      subscribers: new Set(),
      result: null,
      error: null,
    };

    jobs.set(job.id, job);
    if (mutating) {
      activeMutatingJobId = job.id;
    }

    queueMicrotask(() => {
      void executeJob(job, { action, components, options });
    });

    sendJson(res, 202, { ok: true, jobId: job.id });
  }

  function handleStaticAsset(req, res, url, extraHeaders = {}) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(res, 405, { error: 'Method not allowed' });
      return;
    }

    if (hasPathTraversal(req.url)) {
      sendJson(res, 403, { error: 'Forbidden path' });
      return;
    }

    let decodedPathname;
    try {
      decodedPathname = decodeURIComponent(url.pathname);
    } catch {
      sendJson(res, 400, { error: 'Malformed request path' });
      return;
    }

    const relativePath =
      decodedPathname === '/' ? 'index.html' : decodedPathname.replace(/^\/+/, '');
    const candidatePath = path.resolve(resolvedWebDir, relativePath);
    if (candidatePath !== resolvedWebDir && !candidatePath.startsWith(`${resolvedWebDir}${path.sep}`)) {
      sendJson(res, 403, { error: 'Forbidden path' });
      return;
    }

    let stat;
    try {
      stat = fs.statSync(candidatePath);
    } catch {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }
    if (!stat.isFile()) {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }

    let realRoot;
    let realTarget;
    try {
      realRoot = fs.realpathSync(resolvedWebDir);
      realTarget = fs.realpathSync(candidatePath);
    } catch {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }
    if (realTarget !== realRoot && !realTarget.startsWith(`${realRoot}${path.sep}`)) {
      sendJson(res, 403, { error: 'Forbidden path' });
      return;
    }

    const ext = path.extname(realTarget).toLowerCase();
    const contentType = MIME_TYPES.get(ext) ?? 'application/octet-stream';
    const content = fs.readFileSync(realTarget);
    res.writeHead(200, {
      ...BASE_SECURITY_HEADERS,
      'Content-Type': contentType,
      'Content-Length': content.length,
      'Cache-Control': 'no-store',
      ...extraHeaders,
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    res.end(content);
  }

  async function handleToggleRoute(req, res, forcedEnabled) {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method not allowed' });
      return;
    }
    if (activeMutatingJobId !== null) {
      sendJson(res, 409, {
        error: 'Another mutating job is already running',
        activeJobId: activeMutatingJobId,
      });
      return;
    }
    const body = await readJsonBody(req);
    const enabled = typeof forcedEnabled === 'boolean' ? forcedEnabled : body.enabled;
    const ids = Array.isArray(body.components) && body.components.length > 0
      ? body.components
      : typeof body.id === 'string' && body.id.length > 0
        ? [body.id]
        : [];
    if (ids.length === 0) {
      sendJson(res, 400, { error: 'Component "id" or "components" array is required' });
      return;
    }

    try {
      const results = [];
      for (const id of ids) {
        const item = await setEnabledFn({
          id,
          enabled,
          paths: effectivePaths,
          env,
          platform,
          arch,
        });
        results.push(item);
      }
      sendJson(res, 200, { ok: true, result: results[0], results });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const isDiskCorrupt =
        message.startsWith('Malformed ') ||
        message.startsWith('Corrupted ') ||
        (message.startsWith('Invalid ') && message.includes(' JSON '));
      sendJson(res, isDiskCorrupt ? 409 : 400, { error: message });
    }
  }

  async function handleRequest(req, res) {
    try {
      if (!isAllowedHost(req.headers.host, boundPort)) {
        sendJson(res, 403, { error: 'Forbidden: invalid Host header' });
        return;
      }

      if (!isAllowedOrigin(req.headers.origin, boundPort)) {
        sendJson(res, 403, { error: 'Forbidden: invalid Origin header' });
        return;
      }

      let url;
      try {
        url = new URL(req.url ?? '/', `http://${BIND_HOST}:${boundPort || 80}`);
      } catch {
        sendJson(res, 400, { error: 'Malformed request URL' });
        return;
      }

      // Bootstrap session cookies when launched via /?token=<hex> while keeping index.html 200 OK
      if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname === '/' && url.searchParams.has('token')) {
        const candidate = url.searchParams.get('token');
        if (!timingSafeTokenEqual(candidate, effectiveToken)) {
          sendJson(res, 403, { error: 'Forbidden: invalid token' });
          return;
        }
        const cookies = COOKIE_NAMES.map(
          (name) => `${name}=${effectiveToken}; HttpOnly; SameSite=Strict; Path=/`,
        );
        handleStaticAsset(req, res, url, { 'Set-Cookie': cookies });
        return;
      }

      // Static zero-CDN Web Control Center assets
      if (!url.pathname.startsWith('/api/')) {
        handleStaticAsset(req, res, url);
        return;
      }

      // All /api/* endpoints strictly require token / cookie authentication
      if (!isAuthorizedRequest(req, effectiveToken)) {
        sendJson(res, 403, { error: 'Forbidden: missing or invalid authentication token' });
        return;
      }

      // GET /api/status (Shared Contract v1) & legacy GET /api/state
      if (url.pathname === '/api/status' || url.pathname === '/api/state') {
        if (req.method !== 'GET') {
          sendJson(res, 405, { error: 'Method not allowed' });
          return;
        }
        const doctor = await doctorFn({ paths: effectivePaths, env, platform, arch });
        const environment =
          doctor?.environment ??
          {
            ...detectEnvironment({ homeDir: derivedHomeDir, platform, arch, env }),
            paths: effectivePaths,
          };
        const kitState = safeReadState(effectivePaths);
        const catalog = buildStateCatalog(doctor, environment.platform ?? platform);
        const installedIds = catalog.filter((c) => c.installed).map((c) => c.id);
        const backups = await listBackupsFn(effectivePaths);
        const configs = {
          codexTheme: safeReadConfig(readCodexThemeConfig, effectivePaths),
          agyVitals: safeReadConfig(readAgyVitalsConfig, effectivePaths),
        };
        sendJson(res, 200, {
          suiteName: SUITE_NAME,
          version: SUITE_VERSION,
          csrfToken: effectiveToken,
          env: environment,
          environment,
          catalog,
          profiles: PROFILES,
          categories: CATEGORIES,
          state: kitState,
          installedIds,
          backups,
          doctor,
          configs,
        });
        return;
      }

      // GET /api/doctor
      if (url.pathname === '/api/doctor') {
        if (req.method === 'GET') {
          const report = await doctorFn({ paths: effectivePaths, env, platform, arch });
          sendJson(res, 200, report);
          return;
        }
        if (req.method === 'POST') {
          const body = await readJsonBody(req, { allowEmpty: true });
          const validated = validateJobPayload('doctor', body);
          enqueueJob(res, validated);
          return;
        }
        sendJson(res, 405, { error: 'Method not allowed' });
        return;
      }

      // POST /api/plan
      if (url.pathname === '/api/plan') {
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'Method not allowed' });
          return;
        }
        const body = await readJsonBody(req, { allowEmpty: true });
        const kitState = safeReadState(effectivePaths);
        const installedIds = Object.keys(kitState.installed ?? {});
        try {
          const plan = resolveSelection({
            profile: body.profile,
            only: Array.isArray(body.only) ? body.only : undefined,
            skip: Array.isArray(body.skip) ? body.skip : [],
            platform,
            installedIds,
            noCodexMetrics: Boolean(body.noCodexMetrics),
          });
          sendJson(res, 200, plan);
        } catch (err) {
          sendJson(res, 400, { error: err instanceof Error ? err.message : String(err) });
        }
        return;
      }

      // Direct v2 action endpoints: POST /api/install, /api/update, /api/uninstall, /api/backup, /api/restore
      for (const directAction of ['install', 'update', 'uninstall', 'backup', 'restore']) {
        if (url.pathname === `/api/${directAction}`) {
          if (req.method !== 'POST') {
            sendJson(res, 405, { error: 'Method not allowed' });
            return;
          }
          const body = await readJsonBody(req, { allowEmpty: true });
          const validated = validateJobPayload(directAction, body);
          enqueueJob(res, validated);
          return;
        }
      }

      // POST /api/enable & POST /api/disable & legacy POST /api/plugins/toggle
      if (url.pathname === '/api/enable') {
        await handleToggleRoute(req, res, true);
        return;
      }
      if (url.pathname === '/api/disable') {
        await handleToggleRoute(req, res, false);
        return;
      }
      if (url.pathname === '/api/plugins/toggle') {
        await handleToggleRoute(req, res, undefined);
        return;
      }

      // POST /api/jobs
      if (url.pathname === '/api/jobs') {
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'Method not allowed' });
          return;
        }
        const body = await readJsonBody(req);
        const validated = validateJobPayload(body.action, body);
        enqueueJob(res, validated);
        return;
      }

      // GET /api/events (global SSE stream)
      if (url.pathname === '/api/events') {
        if (req.method !== 'GET') {
          sendJson(res, 405, { error: 'Method not allowed' });
          return;
        }
        res.writeHead(200, {
          ...BASE_SECURITY_HEADERS,
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        });
        res.flushHeaders?.();
        globalSubscribers.add(res);
        req.on('close', () => {
          globalSubscribers.delete(res);
        });
        return;
      }

      // GET /api/jobs/:id/stream
      const streamMatch = JOB_STREAM_RE.exec(url.pathname);
      if (streamMatch) {
        if (req.method !== 'GET') {
          sendJson(res, 405, { error: 'Method not allowed' });
          return;
        }
        let jobId;
        try {
          jobId = decodeURIComponent(streamMatch[1]);
        } catch {
          sendJson(res, 400, { error: 'Invalid job ID encoding' });
          return;
        }
        const job = jobs.get(jobId);
        if (!job) {
          sendJson(res, 404, { error: `Job not found: ${jobId}` });
          return;
        }

        res.writeHead(200, {
          ...BASE_SECURITY_HEADERS,
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        });
        res.flushHeaders?.();

        for (const evt of job.events) {
          if (!res.writableEnded && !res.destroyed) {
            res.write(formatSseFrame(evt));
          }
        }

        if (job.status !== 'running') {
          res.end();
          return;
        }

        job.subscribers.add(res);
        req.on('close', () => {
          job.subscribers.delete(res);
        });
        return;
      }

      // GET /api/jobs/:id
      const jobMatch = JOB_STATUS_RE.exec(url.pathname);
      if (jobMatch) {
        if (req.method !== 'GET') {
          sendJson(res, 405, { error: 'Method not allowed' });
          return;
        }
        let jobId;
        try {
          jobId = decodeURIComponent(jobMatch[1]);
        } catch {
          sendJson(res, 400, { error: 'Invalid job ID encoding' });
          return;
        }
        const job = jobs.get(jobId);
        if (!job) {
          sendJson(res, 404, { error: `Job not found: ${jobId}` });
          return;
        }
        sendJson(res, 200, {
          id: job.id,
          jobId: job.id,
          action: job.action,
          status: job.status,
          ok: job.status === 'done',
          startedAt: job.startedAt,
          finishedAt: job.finishedAt,
          message: job.message,
          error: job.error,
          result: job.result,
          events: job.events,
        });
        return;
      }

      // POST /api/config/codex-theme
      if (url.pathname === '/api/config/codex-theme') {
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'Method not allowed' });
          return;
        }
        const body = await readJsonBody(req);
        try {
          const config = updateCodexThemeConfig(effectivePaths, body);
          sendJson(res, 200, { ok: true, config });
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          const isDiskCorrupt =
            message.startsWith('Malformed ') ||
            message.startsWith('Corrupted ') ||
            (message.startsWith('Invalid ') && message.includes(' JSON '));
          sendJson(res, isDiskCorrupt ? 409 : 400, { error: message });
        }
        return;
      }

      // POST /api/config/agy-vitals
      if (url.pathname === '/api/config/agy-vitals') {
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'Method not allowed' });
          return;
        }
        const body = await readJsonBody(req);
        try {
          const config = updateAgyVitalsConfig(effectivePaths, body);
          sendJson(res, 200, { ok: true, config });
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          const isDiskCorrupt =
            message.startsWith('Malformed ') ||
            message.startsWith('Corrupted ') ||
            (message.startsWith('Invalid ') && message.includes(' JSON '));
          sendJson(res, isDiskCorrupt ? 409 : 400, { error: message });
        }
        return;
      }

      sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      if (res.headersSent) {
        if (!res.writableEnded) {
          res.end();
        }
        return;
      }
      if (err instanceof HttpError) {
        sendJson(res, err.statusCode, { error: err.message });
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      sendJson(res, 500, { error: message });
    }
  }

  const server = http.createServer((req, res) => {
    void handleRequest(req, res);
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, BIND_HOST, () => {
      server.off('error', reject);
      resolve();
    });
  });

  const addr = server.address();
  boundPort = typeof addr === 'object' && addr ? addr.port : port;
  const url = `http://${BIND_HOST}:${boundPort}/?token=${effectiveToken}`;

  function close() {
    for (const sub of globalSubscribers) {
      if (!sub.writableEnded && !sub.destroyed) {
        sub.end();
      }
    }
    globalSubscribers.clear();
    for (const job of jobs.values()) {
      for (const sub of job.subscribers) {
        if (!sub.writableEnded && !sub.destroyed) {
          sub.end();
        }
      }
      job.subscribers.clear();
    }
    return new Promise((resolve, reject) => {
      server.close((err) => {
        if (err) {
          reject(err);
          return;
        }
        resolve();
      });
      server.closeAllConnections?.();
    });
  }

  return {
    server,
    port: boundPort,
    token: effectiveToken,
    url,
    close,
  };
}
