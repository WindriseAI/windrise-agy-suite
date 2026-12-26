import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG, PROFILES, getComponent, resolveSelection } from '../src/catalog.mjs';

const EXPECTED_IDS = [
  'agy-fast',
  'agy-memory',
  'context-mode',
  'windrise-doc-lens',
  'agy-vitals',
  'context-intelligence',
  'agy-capsule',
  'agy-powertools',
  'codex-theme',
  'sidecar-studio',
  'agy-pin-projects',
  'agy-postman',
  'finder-explorer',
  'action-launchpad',
  'superpowers',
  'humanizer',
  'everything-antigravity',
];

const EXPECTED_CATEGORIES = new Set([
  'core',
  'telemetry',
  'sidecar',
  'appearance',
  'workflow',
  'security',
]);

test('CATALOG contains all 17 curated components across 6 categories with required contract fields', () => {
  assert.equal(CATALOG.length, 17);
  assert.deepEqual(
    CATALOG.map((c) => c.id),
    EXPECTED_IDS
  );

  for (const comp of CATALOG) {
    assert.ok(EXPECTED_CATEGORIES.has(comp.category), `Invalid category for ${comp.id}: ${comp.category}`);
    assert.equal(typeof comp.upstreamRepo, 'string');
    assert.ok(comp.upstreamRepo.includes('/'), `Invalid upstreamRepo for ${comp.id}`);
    assert.equal(typeof comp.strategy, 'string');
    assert.ok(Array.isArray(comp.profiles), `profiles must be array for ${comp.id}`);
    assert.equal(typeof comp.estimatedRuleBytes, 'number');
  }

  const docLens = getComponent('windrise-doc-lens');
  assert.equal(docLens.strategy, 'bundled-plugin');
  assert.equal(docLens.bundled, true);
  assert.equal(docLens.bundledPath, 'packages/doc-lens');
  assert.equal(docLens.upstreamRepo, 'WindriseAI/windrise-agy-suite');

  const capsule = getComponent('agy-capsule');
  assert.equal(capsule.pluginSubdir, 'agy-capsule');
  assert.equal(capsule.upstreamRepo, 'Lumidarin/agy-capsule');

  const sidecar = getComponent('sidecar-studio');
  assert.equal(sidecar.pinnedReleaseTag, 'v1.5.2');
  assert.equal(sidecar.pinnedAsset, 'antigravity-sidecar-studio-v1.5.2-offline.zip');
});

test('PROFILES defines lite and full consistently and excludes on-demand/experimental defaults', () => {
  assert.ok(PROFILES.lite);
  assert.ok(PROFILES.full);

  const liteIds = CATALOG.filter((c) => c.profiles.includes('lite')).map((c) => c.id);
  assert.deepEqual(liteIds, ['agy-fast', 'agy-memory', 'context-mode', 'windrise-doc-lens', 'agy-vitals']);

  const fullIds = CATALOG.filter((c) => c.profiles.includes('full')).map((c) => c.id);
  assert.ok(fullIds.includes('context-mode'));
  assert.ok(fullIds.includes('context-intelligence'));
  assert.ok(fullIds.includes('agy-powertools'));
  assert.ok(fullIds.includes('windrise-doc-lens'));
  assert.ok(!fullIds.includes('codex-theme'), 'codex-theme should not default alongside agy-powertools');
  assert.ok(!fullIds.includes('superpowers'));
  assert.ok(!fullIds.includes('humanizer'));
  assert.ok(!fullIds.includes('everything-antigravity'));
  assert.ok(!fullIds.includes('action-launchpad'));
});

test('full profile on darwin includes finder-explorer while win32 auto-skips it', () => {
  const darwinPlan = resolveSelection({ profile: 'full', platform: 'darwin' });
  const darwinIds = darwinPlan.components.map((c) => c.id);
  assert.ok(darwinIds.includes('finder-explorer'));
  assert.ok(darwinIds.includes('windrise-doc-lens'));
  assert.ok(darwinIds.includes('sidecar-studio'));
  assert.ok(
    darwinPlan.warnings.some((w) => /windrise-doc-lens|sidecar-studio/i.test(w)),
    'Expected complementary note for windrise-doc-lens + sidecar-studio'
  );

  const winPlan = resolveSelection({ profile: 'full', platform: 'win32' });
  const winIds = winPlan.components.map((c) => c.id);
  assert.ok(!winIds.includes('finder-explorer'));
  assert.ok(winPlan.skipped.some((s) => s.id === 'finder-explorer'));
});

test('conflict guard: codex-theme paired with agy-vitals / agy-powertools / agy-capsule disables metrics and warns', () => {
  for (const partner of ['agy-vitals', 'agy-powertools', 'agy-capsule']) {
    const plan = resolveSelection({
      profile: 'custom',
      only: ['codex-theme', partner],
      platform: 'win32',
    });
    assert.deepEqual(plan.codexModules, ['theme', 'i18n', 'fixes']);
    assert.ok(plan.warnings.length > 0, `Expected warning for codex-theme + ${partner}`);
  }

  const powertoolsPair = resolveSelection({
    profile: 'custom',
    only: ['codex-theme', 'agy-powertools'],
    platform: 'win32',
  });
  assert.ok(
    powertoolsPair.warnings.some((w) => /agy-powertools/i.test(w) && /codex-theme/i.test(w)),
    'Expected appearance/i18n layering warning for agy-powertools + codex-theme'
  );
});

test('conflict guard: agy-capsule with agy-vitals or agy-powertools emits HUD overlap warning', () => {
  for (const partner of ['agy-vitals', 'agy-powertools']) {
    const plan = resolveSelection({
      profile: 'custom',
      only: ['agy-capsule', partner],
      platform: 'win32',
    });
    assert.ok(
      plan.warnings.some((w) => /agy-capsule/i.test(w)),
      `Expected HUD overlap warning for agy-capsule + ${partner}`
    );
  }
});

test('experimental and high-quota on-demand components emit explicit warnings', () => {
  const plan = resolveSelection({
    profile: 'custom',
    only: ['action-launchpad', 'superpowers', 'humanizer'],
    platform: 'win32',
  });
  assert.ok(plan.warnings.some((w) => /action-launchpad/i.test(w)));
  assert.ok(plan.warnings.some((w) => /superpowers/i.test(w)));
  assert.ok(plan.warnings.some((w) => /humanizer/i.test(w)));
});

test('unknown component id or profile throws descriptive Error', () => {
  assert.throws(() => getComponent('non-existent-component'), /unknown|not found/i);
  assert.throws(() => resolveSelection({ profile: 'non-existent-profile', platform: 'win32' }), /unknown|profile/i);
});
