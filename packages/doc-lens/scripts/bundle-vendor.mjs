#!/usr/bin/env node
/**
 * Syncs prebuilt offline browser vendor assets for pdfjs-dist, docx-preview, jszip, and dompurify
 * into sidecars/viewer/vendor/ so windrise-doc-lens runs 100% offline with zero runtime npm install or CDN access.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const VENDOR_DIR = path.join(ROOT_DIR, 'sidecars', 'viewer', 'vendor');

const STUDIO_NODE_MODULES = path.join(
  os.homedir(),
  '.gemini',
  'config',
  'plugins',
  'antigravity-sidecar-studio',
  'sidecars',
  'studio',
  'node_modules',
);

function findModulesSource() {
  const candidates = [
    process.env.WINDRISE_DOC_LENS_NODE_MODULES,
    path.join(ROOT_DIR, 'node_modules'),
    STUDIO_NODE_MODULES,
  ].filter(Boolean);

  for (const dir of candidates) {
    if (
      fs.existsSync(path.join(dir, 'pdfjs-dist', 'build', 'pdf.min.js')) &&
      fs.existsSync(path.join(dir, 'docx-preview', 'dist', 'docx-preview.min.js')) &&
      fs.existsSync(path.join(dir, 'jszip', 'dist', 'jszip.min.js')) &&
      fs.existsSync(path.join(dir, 'dompurify', 'dist', 'purify.min.js'))
    ) {
      return dir;
    }
  }
  return null;
}

function main() {
  let tmpInstallDir = null;
  let srcModules = findModulesSource();

  if (!srcModules) {
    tmpInstallDir = fs.mkdtempSync(path.join(os.tmpdir(), 'windrise-doc-lens-vendor-'));
    console.log('Installing vendor packages into temp directory via npm...');
    execFileSync(
      process.platform === 'win32' ? 'npm.cmd' : 'npm',
      [
        'install',
        '--no-save',
        '--prefix',
        tmpInstallDir,
        'pdfjs-dist@3.11.174',
        'docx-preview@0.4.1',
        'jszip@3.10.2',
        'dompurify@3.4.18',
      ],
      { stdio: 'inherit' },
    );
    srcModules = path.join(tmpInstallDir, 'node_modules');
  }

  try {
    fs.rmSync(VENDOR_DIR, { recursive: true, force: true });
    fs.mkdirSync(VENDOR_DIR, { recursive: true });

    const files = [
      ['pdfjs-dist/build/pdf.min.js', 'pdf.min.js'],
      ['pdfjs-dist/build/pdf.worker.min.js', 'pdf.worker.min.js'],
      ['pdfjs-dist/web/pdf_viewer.css', 'pdf_viewer.css'],
      ['docx-preview/dist/docx-preview.min.js', 'docx-preview.min.js'],
      ['jszip/dist/jszip.min.js', 'jszip.min.js'],
      ['dompurify/dist/purify.min.js', 'purify.min.js'],
    ];

    for (const [relSrc, relDst] of files) {
      const src = path.join(srcModules, relSrc);
      const dst = path.join(VENDOR_DIR, relDst);
      fs.copyFileSync(src, dst);
      console.log(`Copied ${relDst}`);
    }

    const cmapsSrc = path.join(srcModules, 'pdfjs-dist', 'cmaps');
    const cmapsDst = path.join(VENDOR_DIR, 'cmaps');
    fs.cpSync(cmapsSrc, cmapsDst, { recursive: true });
    console.log('Copied pdfjs-dist/cmaps');
  } finally {
    if (tmpInstallDir) {
      fs.rmSync(tmpInstallDir, { recursive: true, force: true });
    }
  }
}

main();
