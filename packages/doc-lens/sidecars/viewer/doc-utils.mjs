import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ALLOWED_DOC_EXTS = new Set(['.docx', '.doc', '.pdf']);

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.venv',
  'venv',
  '__pycache__',
  '.cache',
]);

export function normalizeIncomingFilePath(rawInput, platform = process.platform) {
  if (typeof rawInput !== 'string') {
    return '';
  }
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.includes('\0')) {
    return '';
  }
  if (/^file:\/\//i.test(trimmed)) {
    try {
      let parsedPath = fileURLToPath(trimmed);
      if (platform === 'win32' && /^\/[A-Za-z]:/.test(parsedPath)) {
        parsedPath = parsedPath.slice(1).replace(/\//g, '\\');
      }
      return parsedPath;
    } catch {
      try {
        const u = new URL(trimmed);
        let decoded = decodeURIComponent(u.pathname || '');
        if (platform === 'win32' && /^\/[A-Za-z]:/.test(decoded)) {
          decoded = decoded.slice(1).replace(/\//g, '\\');
        }
        return decoded;
      } catch {
        return '';
      }
    }
  }
  if (platform === 'win32' && /^[A-Za-z]:\//.test(trimmed)) {
    return trimmed.replace(/\//g, '\\');
  }
  return trimmed;
}

export function isWithinRoot(candidatePath, rootPath, platform = process.platform) {
  if (!candidatePath || !rootPath) {
    return false;
  }
  const normCandidate = platform === 'win32' ? candidatePath.toLowerCase() : candidatePath;
  const normRoot = platform === 'win32' ? rootPath.toLowerCase() : rootPath;
  const pathImpl = platform === 'win32' ? path.win32 : path;
  const rel = pathImpl.relative(normRoot, normCandidate);
  return rel === '' || (!rel.startsWith('..') && !pathImpl.isAbsolute(rel));
}

function tryRealpath(targetPath) {
  try {
    return fs.realpathSync(targetPath);
  } catch {
    return path.resolve(targetPath);
  }
}

/**
 * Enforces .gemini directory isolation: inside ~/.gemini, only Antigravity artifact/scratch
 * directories (~/.gemini/antigravity/brain and ~/.gemini/antigravity/scratch) are document-readable.
 * Sensitive ~/.gemini subdirectories (such as config, windrise-agy, tokens, or settings) are isolated.
 */
export function isProtectedGeminiPath(
  candidatePath,
  { homeDir = os.homedir(), platform = process.platform } = {},
) {
  if (!candidatePath || !homeDir) {
    return false;
  }
  const pathImpl = platform === 'win32' ? path.win32 : path;
  const realHome = tryRealpath(homeDir);
  const geminiRoot = tryRealpath(pathImpl.join(realHome, '.gemini'));
  if (!isWithinRoot(candidatePath, geminiRoot, platform)) {
    return false;
  }
  const allowedBrain = tryRealpath(pathImpl.join(geminiRoot, 'antigravity', 'brain'));
  const allowedScratch = tryRealpath(pathImpl.join(geminiRoot, 'antigravity', 'scratch'));
  if (
    isWithinRoot(candidatePath, allowedBrain, platform) ||
    isWithinRoot(candidatePath, allowedScratch, platform)
  ) {
    return false;
  }
  return true;
}

export function canonicalizeRoots(roots = []) {
  const result = [];
  const seen = new Set();
  for (const entry of roots) {
    const rawPath = typeof entry === 'string' ? entry : entry?.path;
    const source = typeof entry === 'string' ? 'workspace' : (entry?.source ?? 'workspace');
    if (typeof rawPath !== 'string' || !rawPath.trim()) {
      continue;
    }
    try {
      const real = fs.realpathSync(rawPath);
      if (!fs.statSync(real).isDirectory()) {
        continue;
      }
      if (!seen.has(real)) {
        seen.add(real);
        result.push({ path: real, source });
      }
    } catch {
      // Skip nonexistent or unreadable roots
    }
  }
  return result;
}

export function discoverAllowedRoots({
  env = process.env,
  homeDir = os.homedir(),
  cwd = process.cwd(),
} = {}) {
  const rawRoots = [];
  const envWorkspaces = env.ANTIGRAVITY_WORKSPACE_PATHS;
  if (typeof envWorkspaces === 'string' && envWorkspaces.trim()) {
    const trimmed = envWorkspaces.trim();
    if (trimmed.startsWith('[')) {
      try {
        const arr = JSON.parse(trimmed);
        if (Array.isArray(arr)) {
          for (const item of arr) {
            rawRoots.push({ path: normalizeIncomingFilePath(String(item)), source: 'workspace' });
          }
        }
      } catch {
        // Ignore malformed JSON
      }
    } else {
      for (const part of trimmed.split(path.delimiter)) {
        rawRoots.push({ path: normalizeIncomingFilePath(part), source: 'workspace' });
      }
    }
  }

  if (cwd) {
    rawRoots.push({ path: cwd, source: 'workspace' });
  }

  const convId = typeof env.ANTIGRAVITY_CONVERSATION_ID === 'string'
    ? env.ANTIGRAVITY_CONVERSATION_ID.trim()
    : '';
  const brainBase = path.join(homeDir, '.gemini', 'antigravity', 'brain');
  if (convId && /^[A-Za-z0-9_-]{4,128}$/.test(convId)) {
    rawRoots.push({ path: path.join(brainBase, convId), source: 'artifact' });
  } else if (fs.existsSync(brainBase)) {
    rawRoots.push({ path: brainBase, source: 'artifact' });
  }
  rawRoots.push({ path: path.join(homeDir, '.gemini', 'antigravity', 'scratch'), source: 'scratch' });

  return canonicalizeRoots(rawRoots);
}

export function resolveSafeDocumentPath(
  rawPath,
  {
    allowedRoots = [],
    approvedFiles = new Set(),
    homeDir = os.homedir(),
    platform = process.platform,
  } = {},
) {
  const normalized = normalizeIncomingFilePath(rawPath, platform);
  if (!normalized || normalized.includes('\0')) {
    return { ok: false, status: 400, reason: 'Invalid file path' };
  }

  let realPath;
  let stat;
  try {
    realPath = fs.realpathSync(normalized);
    stat = fs.statSync(realPath);
  } catch {
    return { ok: false, status: 404, reason: 'File not found' };
  }

  if (!stat.isFile()) {
    return { ok: false, status: 400, reason: 'Target is not a file' };
  }

  const ext = path.extname(realPath).toLowerCase();
  if (!ALLOWED_DOC_EXTS.has(ext)) {
    return {
      ok: false,
      status: 403,
      reason: `Unsupported file extension "${ext || '(none)'}". Allowed: .docx, .doc, .pdf`,
    };
  }

  if (isProtectedGeminiPath(realPath, { homeDir, platform })) {
    return {
      ok: false,
      status: 403,
      reason: 'Access to protected .gemini configuration or state directory is forbidden.',
    };
  }

  const inAllowedRoot = allowedRoots.some((root) => {
    const rootPath = typeof root === 'string' ? root : root.path;
    return isWithinRoot(realPath, rootPath, platform);
  });
  const approved = approvedFiles.has(realPath);

  if (!inAllowedRoot && !approved) {
    return {
      ok: false,
      status: 403,
      reason: 'Document is outside active workspace roots and requires explicit approval.',
      externalPending: {
        path: realPath,
        name: path.basename(realPath),
        ext,
        size: stat.size,
        mtimeMs: stat.mtimeMs,
      },
    };
  }

  return {
    ok: true,
    realPath,
    name: path.basename(realPath),
    ext,
    size: stat.size,
    mtimeMs: stat.mtimeMs,
    inAllowedRoot,
    approved,
  };
}

export function scanDocuments(
  roots,
  { maxDepth = 4, maxFiles = 250, homeDir = os.homedir(), platform = process.platform } = {},
) {
  const found = [];
  const seenFiles = new Set();

  function walk(dir, depth, source) {
    if (depth > maxDepth || found.length >= maxFiles) {
      return;
    }
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (found.length >= maxFiles) {
        break;
      }
      if (entry.name.startsWith('.') && entry.name !== '.gemini') {
        continue;
      }
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name)) {
          continue;
        }
        walk(fullPath, depth + 1, source);
        continue;
      }
      if (!entry.isFile()) {
        continue;
      }
      const ext = path.extname(entry.name).toLowerCase();
      if (!ALLOWED_DOC_EXTS.has(ext)) {
        continue;
      }
      try {
        const real = fs.realpathSync(fullPath);
        if (seenFiles.has(real) || isProtectedGeminiPath(real, { homeDir, platform })) {
          continue;
        }
        const stat = fs.statSync(real);
        if (!stat.isFile()) {
          continue;
        }
        seenFiles.add(real);
        found.push({
          path: real,
          name: path.basename(real),
          ext,
          size: stat.size,
          mtimeMs: stat.mtimeMs,
          source,
        });
      } catch {
        // Ignore broken links or transient files
      }
    }
  }

  for (const entry of canonicalizeRoots(roots)) {
    walk(entry.path, 0, entry.source);
  }

  found.sort((a, b) => b.mtimeMs - a.mtimeMs || a.name.localeCompare(b.name));
  return found;
}

function stripDangerousHtml(html) {
  return String(html || '')
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, 'blocked:');
}

export function convertLegacyDoc(
  realPath,
  { platform = process.platform, execFileSyncImpl = execFileSync } = {},
) {
  if (platform === 'darwin') {
    try {
      const rawHtml = execFileSyncImpl('textutil', ['-convert', 'html', '-stdout', realPath], {
        encoding: 'utf8',
        maxBuffer: 12 * 1024 * 1024,
        timeout: 15000,
      });
      return {
        mode: 'html',
        html: stripDangerousHtml(rawHtml),
      };
    } catch (err) {
      return {
        mode: 'fallback',
        reason: `macOS textutil could not convert legacy .doc (${err.message}). You can open it directly in your default Word app.`,
      };
    }
  }

  const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'windrise-doc-lens-conv-'));
  try {
    const sofficeBin = platform === 'win32' ? 'soffice.exe' : 'soffice';
    for (const cmd of [sofficeBin, 'libreoffice']) {
      try {
        execFileSyncImpl(
          cmd,
          ['--headless', '--convert-to', 'pdf', '--outdir', tmpOut, realPath],
          { encoding: 'utf8', timeout: 25000, windowsHide: true },
        );
        const generated = fs
          .readdirSync(tmpOut)
          .find((name) => name.toLowerCase().endsWith('.pdf'));
        if (generated) {
          const pdfBuf = fs.readFileSync(path.join(tmpOut, generated));
          return {
            mode: 'pdf',
            pdfBase64: pdfBuf.toString('base64'),
          };
        }
      } catch {
        // Try next candidate
      }
    }
  } finally {
    fs.rmSync(tmpOut, { recursive: true, force: true });
  }

  return {
    mode: 'fallback',
    reason:
      'Legacy binary .doc preview on Windows/Linux requires LibreOffice (soffice) or opening with your default system app.',
  };
}
