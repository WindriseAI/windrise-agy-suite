/**
 * Strict schema-validated config readers and atomic patchers for
 * codex-theme and agy-vitals (agy-statusline).
 */

import fs from 'node:fs';
import { assertNoProtoPollution, isPlainObject, writeFileAtomic } from './backup.mjs';

const CODEX_TOP_KEYS = new Set(['preset', 'modules', 'fonts']);
const CODEX_PRESETS = new Set(['codex-pure-white', 'codex-dark']);
const CODEX_MODULE_KEYS = new Set([
  'theme',
  'i18n',
  'metrics',
  'quota',
  'quotaSidebar',
  'deadlockHealer',
  'zoomShortcuts',
  'promptSuggestions',
]);
const CODEX_FONT_KEYS = new Set(['mode', 'global', 'ui', 'chat', 'code']);
const CODEX_FONT_MODES = new Set(['global', 'per-area']);

const VITALS_TOP_KEYS = new Set([
  'enabled',
  'layout',
  'lowSpeedWarnTokS',
  'refreshIntervalMs',
  'modules',
]);
const VITALS_LAYOUTS = new Set(['compact', 'detailed']);
const VITALS_MODULE_KEYS = new Set(['session', 'quota', 'history', 'context', 'models']);

function getCodexFile(paths) {
  return paths.codexThemeConfigFile ?? paths.codexUserConfigPath;
}

function getVitalsFile(paths) {
  return paths.agyVitalsConfigFile ?? paths.agyStatuslineConfigPath;
}

function readJsonConfigStrict(filePath, label) {
  if (!filePath || !fs.existsSync(filePath)) {
    return {};
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(`Corrupted ${label} JSON parse error at ${filePath}: ${err.message}`);
  }
  if (!isPlainObject(parsed)) {
    throw new Error(`Corrupted ${label} JSON at ${filePath}: expected a plain JSON object`);
  }
  return parsed;
}

function validateCodexPatch(patch) {
  if (!isPlainObject(patch)) {
    throw new Error('codex-theme config patch must be a plain object');
  }
  assertNoProtoPollution(patch);

  const validated = {};

  for (const key of Object.keys(patch)) {
    if (!CODEX_TOP_KEYS.has(key)) {
      throw new Error(`Unknown codex-theme config key: "${key}"`);
    }
  }

  if (patch.preset !== undefined) {
    if (typeof patch.preset !== 'string' || !CODEX_PRESETS.has(patch.preset)) {
      throw new Error(
        `Invalid codex-theme preset "${patch.preset}": must be one of ${[...CODEX_PRESETS].join(', ')}`,
      );
    }
    validated.preset = patch.preset;
  }

  if (patch.modules !== undefined) {
    if (!isPlainObject(patch.modules)) {
      throw new Error('codex-theme "modules" must be a plain object');
    }
    const cleanModules = {};
    for (const [modKey, modVal] of Object.entries(patch.modules)) {
      if (!CODEX_MODULE_KEYS.has(modKey)) {
        throw new Error(`Unknown codex-theme module key: "${modKey}"`);
      }
      if (typeof modVal !== 'boolean') {
        throw new Error(`codex-theme module "${modKey}" must be a boolean`);
      }
      cleanModules[modKey] = modVal;
    }
    validated.modules = cleanModules;
  }

  if (patch.fonts !== undefined) {
    if (!isPlainObject(patch.fonts)) {
      throw new Error('codex-theme "fonts" must be a plain object');
    }
    const cleanFonts = {};
    for (const [fontKey, fontVal] of Object.entries(patch.fonts)) {
      if (!CODEX_FONT_KEYS.has(fontKey)) {
        throw new Error(`Unknown codex-theme font key: "${fontKey}"`);
      }
      if (typeof fontVal !== 'string') {
        throw new Error(`codex-theme font "${fontKey}" must be a string`);
      }
      if (fontKey === 'mode' && !CODEX_FONT_MODES.has(fontVal)) {
        throw new Error(
          `Invalid codex-theme fonts.mode "${fontVal}": must be one of ${[...CODEX_FONT_MODES].join(', ')}`,
        );
      }
      cleanFonts[fontKey] = fontVal;
    }
    validated.fonts = cleanFonts;
  }

  return validated;
}

function validateVitalsPatch(patch) {
  if (!isPlainObject(patch)) {
    throw new Error('agy-vitals config patch must be a plain object');
  }
  assertNoProtoPollution(patch);

  const validated = {};

  for (const key of Object.keys(patch)) {
    if (!VITALS_TOP_KEYS.has(key)) {
      throw new Error(`Unknown agy-vitals config key: "${key}"`);
    }
  }

  if (patch.enabled !== undefined) {
    if (typeof patch.enabled !== 'boolean') {
      throw new Error('agy-vitals "enabled" must be a boolean');
    }
    validated.enabled = patch.enabled;
  }

  if (patch.layout !== undefined) {
    if (typeof patch.layout !== 'string' || !VITALS_LAYOUTS.has(patch.layout)) {
      throw new Error(
        `Invalid agy-vitals layout "${patch.layout}": must be one of ${[...VITALS_LAYOUTS].join(', ')}`,
      );
    }
    validated.layout = patch.layout;
  }

  if (patch.lowSpeedWarnTokS !== undefined) {
    if (
      typeof patch.lowSpeedWarnTokS !== 'number' ||
      !Number.isInteger(patch.lowSpeedWarnTokS) ||
      patch.lowSpeedWarnTokS < 10 ||
      patch.lowSpeedWarnTokS > 500
    ) {
      throw new Error('agy-vitals "lowSpeedWarnTokS" must be an integer between 10 and 500');
    }
    validated.lowSpeedWarnTokS = patch.lowSpeedWarnTokS;
  }

  if (patch.refreshIntervalMs !== undefined) {
    if (
      typeof patch.refreshIntervalMs !== 'number' ||
      !Number.isInteger(patch.refreshIntervalMs) ||
      patch.refreshIntervalMs < 100 ||
      patch.refreshIntervalMs > 300000
    ) {
      throw new Error('agy-vitals "refreshIntervalMs" must be an integer between 100 and 300000');
    }
    validated.refreshIntervalMs = patch.refreshIntervalMs;
  }

  if (patch.modules !== undefined) {
    if (!isPlainObject(patch.modules)) {
      throw new Error('agy-vitals "modules" must be a plain object');
    }
    const cleanModules = {};
    for (const [modKey, modVal] of Object.entries(patch.modules)) {
      if (!VITALS_MODULE_KEYS.has(modKey)) {
        throw new Error(`Unknown agy-vitals module key: "${modKey}"`);
      }
      if (typeof modVal !== 'boolean') {
        throw new Error(`agy-vitals module "${modKey}" must be a boolean`);
      }
      cleanModules[modKey] = modVal;
    }
    validated.modules = cleanModules;
  }

  return validated;
}

/**
 * Strictly read ~/.gemini/antigravity/codex-theme/user/config.json.
 * Returns {} when absent, throws descriptive Error on malformed JSON.
 *
 * @param {ReturnType<import('./env.mjs').resolvePaths>} paths
 * @returns {object}
 */
export function readCodexThemeConfig(paths) {
  return readJsonConfigStrict(getCodexFile(paths), 'codex-theme config');
}

/**
 * Validate whitelisted fields and atomically merge into codex-theme user config.
 * Preserves non-whitelisted upstream keys on disk and refuses malformed JSON or prototype pollution.
 *
 * @param {ReturnType<import('./env.mjs').resolvePaths>} paths
 * @param {object} patch
 * @returns {object}
 */
export function updateCodexThemeConfig(paths, patch) {
  const validated = validateCodexPatch(patch);
  const current = readCodexThemeConfig(paths);
  const next = { ...current };

  if (validated.preset !== undefined) {
    next.preset = validated.preset;
  }
  if (validated.modules !== undefined) {
    const existingModules = isPlainObject(current.modules) ? current.modules : {};
    next.modules = { ...existingModules, ...validated.modules };
  }
  if (validated.fonts !== undefined) {
    const existingFonts = isPlainObject(current.fonts) ? current.fonts : {};
    next.fonts = { ...existingFonts, ...validated.fonts };
  }

  writeFileAtomic(getCodexFile(paths), `${JSON.stringify(next, null, 2)}\n`);
  return next;
}

/**
 * Strictly read ~/.gemini/agy-statusline/config.json.
 * Returns {} when absent, throws descriptive Error on malformed JSON.
 *
 * @param {ReturnType<import('./env.mjs').resolvePaths>} paths
 * @returns {object}
 */
export function readAgyVitalsConfig(paths) {
  return readJsonConfigStrict(getVitalsFile(paths), 'agy-vitals config');
}

/**
 * Validate whitelisted fields and atomically merge into agy-vitals config.
 * Preserves non-whitelisted upstream keys on disk and refuses malformed JSON or prototype pollution.
 *
 * @param {ReturnType<import('./env.mjs').resolvePaths>} paths
 * @param {object} patch
 * @returns {object}
 */
export function updateAgyVitalsConfig(paths, patch) {
  const validated = validateVitalsPatch(patch);
  const current = readAgyVitalsConfig(paths);
  const next = { ...current };

  if (validated.enabled !== undefined) {
    next.enabled = validated.enabled;
  }
  if (validated.layout !== undefined) {
    next.layout = validated.layout;
  }
  if (validated.lowSpeedWarnTokS !== undefined) {
    next.lowSpeedWarnTokS = validated.lowSpeedWarnTokS;
  }
  if (validated.refreshIntervalMs !== undefined) {
    next.refreshIntervalMs = validated.refreshIntervalMs;
  }
  if (validated.modules !== undefined) {
    const existingModules = isPlainObject(current.modules) ? current.modules : {};
    next.modules = { ...existingModules, ...validated.modules };
  }

  writeFileAtomic(getVitalsFile(paths), `${JSON.stringify(next, null, 2)}\n`);
  return next;
}
