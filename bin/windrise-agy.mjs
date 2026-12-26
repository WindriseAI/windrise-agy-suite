#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { resolveSelection } from '../src/catalog.mjs';
import { resolvePaths } from '../src/env.mjs';
import { createBackup, listBackups, readKitState, restoreBackup } from '../src/backup.mjs';
import {
  installComponents,
  setComponentEnabled,
  updateComponents,
  uninstallComponents,
} from '../src/installer.mjs';
import { runDoctor } from '../src/doctor.mjs';
import { startServer } from '../src/server.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PKG_PATH = path.resolve(__dirname, '..', 'package.json');
const PKG = JSON.parse(fs.readFileSync(PKG_PATH, 'utf8'));

function createFormatter() {
  const useColor =
    Boolean(process.stdout.isTTY) &&
    (process.env.NO_COLOR === undefined || process.env.NO_COLOR === '');

  const wrap = (code) => (text) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : String(text));

  return {
    bold: wrap('1'),
    dim: wrap('2'),
    green: wrap('32'),
    yellow: wrap('33'),
    red: wrap('31'),
    cyan: wrap('36'),
  };
}

const fmt = createFormatter();

function isInteractiveTty() {
  return Boolean(process.stdin.isTTY && process.stdout.isTTY);
}

function defaultMirrorFromEnv() {
  return process.env.WINDRISE_AGY_MIRROR ?? process.env.AGY_BOOST_MIRROR ?? '';
}

function printHelp() {
  const lines = [
    `${fmt.bold('Windrise AGY Suite')} (${fmt.cyan('windrise-agy')}) v${PKG.version} — 风起反重力全栈增效套件`,
    '',
    `${fmt.bold('Usage:')}`,
    '  windrise-agy [command] [options]',
    '',
    `${fmt.bold('Commands:')}`,
    '  ui         Launch the local Web Control Center (127.0.0.1) and open browser',
    '  install    Install selected components or profile (lite | full)',
    '  enable     Enable installed on-demand plugin(s) by component ID',
    '  disable    Disable installed plugin(s) to save daily quota without uninstalling',
    '  doctor     Run non-destructive health check, 17-component conflict audit, and rule budget',
    '  update     Update installed components while preserving user configs',
    '  uninstall  Cleanly uninstall selected or suite-managed components',
    '  backup     Create (or list) timestamped configuration snapshots under ~/.gemini/windrise-agy/backups',
    '  restore    Restore configuration files from a backup snapshot ID',
    '',
    `${fmt.bold('Global Options:')}`,
    '  -h, --help     Show this help message',
    '  -v, --version  Show version number',
    '',
    `${fmt.bold('Command Options:')}`,
    '  install   [--profile lite|full|custom] [--only id1,id2] [--skip id1]',
    '            [--mirror <prefix>] [--dry-run] [--yes] [--no-codex-metrics]',
    '  enable    <id1,id2>',
    '  disable   <id1,id2>',
    '  ui        [--port 0] [--no-open]',
    '  doctor    [--json]',
    '  update    [--only id1,id2] [--mirror <prefix>] [--dry-run] [--yes]',
    '  uninstall [--only id1,id2 | --all] [--include-preexisting] [--dry-run] [--yes]',
    '  backup    [--label <str>] [--list]',
    '  restore   <backup-id> [--yes]',
    '',
    `${fmt.bold('Examples:')}`,
    '  windrise-agy ui',
    '  windrise-agy install --profile full --dry-run --yes',
    '  windrise-agy install --profile full --mirror https://ghfast.top/ --yes',
    '  windrise-agy doctor --json',
    '  windrise-agy uninstall --all --yes',
  ];
  console.log(lines.join('\n'));
}

function parseCsvIds(raw, flagName) {
  if (typeof raw !== 'string' || raw.trim() === '') {
    throw new Error(`Flag ${flagName} requires a comma-separated list of component IDs`);
  }
  const items = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (items.length === 0) {
    throw new Error(`Flag ${flagName} requires at least one component ID`);
  }
  return items;
}

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  const valueFlags = new Set(['profile', 'only', 'skip', 'mirror', 'port', 'label']);

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      flags.help = true;
      continue;
    }
    if (arg === '-v' || arg === '--version') {
      flags.version = true;
      continue;
    }
    if (arg === '-y' || arg === '--yes') {
      flags.yes = true;
      continue;
    }

    if (arg.startsWith('--')) {
      const eqIdx = arg.indexOf('=');
      const rawName = eqIdx === -1 ? arg.slice(2) : arg.slice(2, eqIdx);
      const inlineVal = eqIdx === -1 ? null : arg.slice(eqIdx + 1);

      if (valueFlags.has(rawName)) {
        if (inlineVal !== null) {
          flags[rawName] = inlineVal;
        } else {
          if (i + 1 >= argv.length) {
            throw new Error(`Option --${rawName} requires a value`);
          }
          i += 1;
          flags[rawName] = argv[i];
        }
      } else {
        if (inlineVal !== null) {
          throw new Error(`Option --${rawName} does not take a value`);
        }
        flags[rawName] = true;
      }
      continue;
    }

    if (arg.startsWith('-') && arg.length > 1) {
      throw new Error(`Unknown option: ${arg}`);
    }

    positionals.push(arg);
  }

  return { positionals, flags };
}

function assertAllowedFlags(flags, allowed) {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(flags)) {
    if (!allowedSet.has(key)) {
      throw new Error(`Unknown or unsupported option: --${key}`);
    }
  }
}

async function promptConfirm(question, defaultYes = false) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    const suffix = defaultYes ? '[Y/n]' : '[y/N]';
    const answer = (await rl.question(`${question} ${suffix} `)).trim().toLowerCase();
    if (answer === '') {
      return defaultYes;
    }
    return answer === 'y' || answer === 'yes';
  } finally {
    rl.close();
  }
}

function printComponentEvent(evt) {
  if (!evt || typeof evt !== 'object') {
    return;
  }
  if (evt.type === 'backup') {
    console.log(fmt.dim(`  [backup] ${evt.message}`));
    return;
  }
  if (evt.type === 'component') {
    if (evt.status === 'running') {
      console.log(fmt.cyan(`  [..] ${evt.message}`));
    } else if (evt.status === 'done') {
      console.log(fmt.green(`  [OK] ${evt.message}`));
    } else if (evt.status === 'skipped') {
      console.log(fmt.yellow(`  [--] ${evt.componentId}: ${evt.message}`));
    } else if (evt.status === 'planned') {
      console.log(fmt.cyan(`  [plan] ${evt.message}`));
    } else if (evt.status === 'error') {
      console.error(fmt.red(`  [ERR] ${evt.message}`));
    }
    return;
  }
  if (evt.type === 'warning' && evt.message) {
    console.log(fmt.yellow(`  [warn] ${evt.message}`));
    return;
  }
  if (evt.type === 'log' && evt.message) {
    console.log(fmt.dim(`    ${evt.message}`));
  }
}

function printOperationSummary(result, { actionLabel, dryRun = false } = {}) {
  if (Array.isArray(result.warnings) && result.warnings.length > 0) {
    console.log('');
    for (const warning of result.warnings) {
      console.log(fmt.yellow(`Warning: ${warning}`));
    }
  }
  if (Array.isArray(result.results)) {
    for (const item of result.results) {
      if (Array.isArray(item.warnings) && item.warnings.length > 0) {
        for (const warning of item.warnings) {
          console.log(fmt.yellow(`Warning (${item.id}): ${warning}`));
        }
      }
    }
  }

  if (dryRun) {
    console.log('');
    for (const item of result.results) {
      if (item.status === 'planned' && Array.isArray(item.plannedActions)) {
        console.log(`${fmt.bold(item.id)}:`);
        for (const step of item.plannedActions) {
          console.log(`  - ${step}`);
        }
      }
    }
    console.log('');
    console.log(fmt.dim(`Dry-run ${actionLabel} complete. No files were modified.`));
    return;
  }

  if (result.backupId) {
    console.log('');
    console.log(`Backup snapshot: ${fmt.bold(result.backupId)}`);
  }

  if (result.restartRequired) {
    console.log(
      fmt.yellow('Restart Antigravity Desktop / CLI to load updated plugins and settings.'),
    );
  }
}

function openBrowser(url) {
  let child;
  if (process.platform === 'darwin') {
    child = spawn('open', [url], { detached: true, stdio: 'ignore' });
  } else if (process.platform === 'win32') {
    child = spawn('cmd', ['/c', 'start', '', url], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
  } else {
    child = spawn('xdg-open', [url], { detached: true, stdio: 'ignore' });
  }
  child.on('error', (err) => {
    console.warn(fmt.yellow(`Could not open browser automatically: ${err.message}`));
  });
  child.unref();
}

async function handleInstall(flags) {
  assertAllowedFlags(flags, [
    'help',
    'profile',
    'only',
    'skip',
    'mirror',
    'dry-run',
    'yes',
    'no-codex-metrics',
  ]);

  const dryRun = Boolean(flags['dry-run']);
  const yes = Boolean(flags.yes);
  const noCodexMetrics = Boolean(flags['no-codex-metrics']);
  const mirror = typeof flags.mirror === 'string' ? flags.mirror : defaultMirrorFromEnv();
  const only = flags.only !== undefined ? parseCsvIds(flags.only, '--only') : undefined;
  const skip = flags.skip !== undefined ? parseCsvIds(flags.skip, '--skip') : [];
  const profile = flags.profile;

  const paths = resolvePaths();
  let installedIds = [];
  try {
    const state = readKitState(paths);
    installedIds = Object.keys(state.installed ?? {});
  } catch {
    installedIds = [];
  }

  const preview = resolveSelection({
    profile,
    only,
    skip,
    installedIds,
    noCodexMetrics,
  });

  console.log(
    fmt.bold(
      `Windrise AGY Suite install plan: ${preview.components.length} component(s) [${preview.components.map((c) => c.id).join(', ')}], ~${preview.estimatedRuleTokens} always-on rule tokens (${preview.estimatedRuleBytes} B)`,
    ),
  );
  for (const w of preview.warnings) {
    console.log(fmt.yellow(`Warning: ${w}`));
  }
  if (preview.codexModules.length > 0) {
    console.log(`codex-theme modules: ${preview.codexModules.join(',')}`);
  }

  if (!dryRun && !yes && isInteractiveTty() && preview.components.length > 0) {
    const confirmed = await promptConfirm('Proceed with installation?', true);
    if (!confirmed) {
      console.log('Installation cancelled.');
      return 0;
    }
  }

  const result = await installComponents({
    plan: preview,
    mirror,
    dryRun,
    paths,
    onEvent: printComponentEvent,
  });

  printOperationSummary(result, { actionLabel: 'install', dryRun });
  return result.ok ? 0 : 1;
}

async function handleUi(flags) {
  assertAllowedFlags(flags, ['help', 'port', 'no-open']);

  let port = 0;
  if (flags.port !== undefined) {
    const parsed = Number(flags.port);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
      throw new Error(`Invalid port: ${flags.port} (expected integer 0..65535)`);
    }
    port = parsed;
  }

  const noOpen = Boolean(flags['no-open']);
  const { url, close } = await startServer({ port });

  console.log('');
  console.log(fmt.bold('Windrise AGY Suite — Web Control Center'));
  console.log(`URL: ${fmt.cyan(url)}`);
  console.log(fmt.dim('Keep this terminal open while using the Web Console. Press Ctrl+C to stop.'));

  if (!noOpen) {
    openBrowser(url);
  }

  await new Promise((resolve) => {
    let closing = false;
    const shutdown = async () => {
      if (closing) {
        return;
      }
      closing = true;
      console.log('\nShutting down Windrise AGY Suite Web Control Center...');
      try {
        await close();
      } catch {
        // Ignore close errors during shutdown
      }
      resolve();
    };

    process.once('SIGINT', () => {
      void shutdown();
    });
    process.once('SIGTERM', () => {
      void shutdown();
    });
  });

  return 0;
}

async function handleDoctor(flags) {
  assertAllowedFlags(flags, ['help', 'json']);

  const report = await runDoctor();
  if (flags.json) {
    console.log(JSON.stringify(report, null, 2));
    return report.ok ? 0 : 1;
  }

  const { environment, components, ruleBudget, contextFootprint, conflicts, warnings } = report;
  console.log(fmt.bold('Windrise AGY Suite — Environment & Health Check'));
  console.log(`Platform: ${environment.platform} (${environment.arch})`);
  console.log(`Node.js:  ${environment.nodeVersion} (${environment.nodeOk ? 'OK' : 'Requires >= 20'})`);
  console.log(`Desktop:  ${environment.antigravityVersion ?? 'Not detected'}`);
  console.log(`agy CLI:  ${environment.agyPath ?? 'Not found (Desktop auto-discovery fallback)'}`);
  console.log(`git:      ${environment.gitPath ?? 'Not found'}`);
  console.log(`rg:       ${environment.rgPath ?? 'Not found'}`);
  console.log('');

  console.log(fmt.bold('Components (17):'));
  for (const comp of components) {
    const tag =
      comp.status === 'ok'
        ? fmt.green('[ok]')
        : comp.status === 'warning' || comp.status === 'error'
          ? fmt.red(`[${comp.status}]`)
          : fmt.dim(`[${comp.status}]`);
    const ver = comp.version ? ` v${comp.version}` : '';
    const mgmt = comp.managedByKit ? ' (suite-managed)' : comp.installed ? ' (pre-existing)' : '';
    console.log(`  ${tag} ${comp.id}${ver}${mgmt} — ${comp.details}`);
  }

  console.log('');
  console.log(
    fmt.bold(
      `Always-on Rule Budget: ${ruleBudget.totalBytes} bytes (~${ruleBudget.estimatedTokens} / ${ruleBudget.tokenBudgetLimit} tokens across ${ruleBudget.files.length} file(s))`,
    ),
  );
  for (const file of ruleBudget.files) {
    console.log(`  - ${file.plugin}/${file.file}: ${file.bytes} bytes`);
  }
  if (contextFootprint && contextFootprint.totalBytes !== ruleBudget.totalBytes) {
    console.log(
      fmt.bold(
        `Effective Active Context: ${contextFootprint.totalBytes} bytes (~${contextFootprint.estimatedTokens} tokens)`,
      ),
    );
  }

  if (Array.isArray(conflicts) && conflicts.length > 0) {
    console.log('');
    console.log(fmt.yellow('Overlap Conflicts:'));
    for (const c of conflicts) {
      console.log(fmt.yellow(`  ! ${c.message}`));
    }
  }

  if (warnings.length > 0) {
    console.log('');
    console.log(fmt.yellow('Warnings:'));
    for (const warning of warnings) {
      console.log(fmt.yellow(`  ! ${warning}`));
    }
  }

  console.log('');
  console.log(report.ok ? fmt.green('Doctor status: OK') : fmt.red('Doctor status: Actionable issues found'));
  return report.ok ? 0 : 1;
}

async function handleToggle(positionals, flags, enabled) {
  assertAllowedFlags(flags, ['help']);
  const rawIds = positionals.slice(1).join(',');
  const ids = parseCsvIds(rawIds, enabled ? 'enable <id1,id2>' : 'disable <id1,id2>');
  const paths = resolvePaths();
  let allOk = true;
  for (const id of ids) {
    const res = await setComponentEnabled({ id, enabled, paths });
    const verb = enabled ? fmt.green('[enabled]') : fmt.yellow('[disabled]');
    console.log(`${verb} ${res.id} (${res.pluginDirName})`);
    for (const w of res.warnings) {
      console.log(fmt.yellow(`  Warning: ${w}`));
    }
    if (!res.ok) {
      allOk = false;
    }
  }
  return allOk ? 0 : 1;
}

async function handleUpdate(flags) {
  assertAllowedFlags(flags, ['help', 'only', 'mirror', 'dry-run', 'yes']);

  const dryRun = Boolean(flags['dry-run']);
  const yes = Boolean(flags.yes);
  const mirror = typeof flags.mirror === 'string' ? flags.mirror : defaultMirrorFromEnv();
  const only = flags.only !== undefined ? parseCsvIds(flags.only, '--only') : undefined;

  if (!dryRun && !yes && isInteractiveTty()) {
    const confirmed = await promptConfirm('Update installed components now?', true);
    if (!confirmed) {
      console.log('Update cancelled.');
      return 0;
    }
  }

  const result = await updateComponents({
    only,
    mirror,
    dryRun,
    onEvent: printComponentEvent,
  });

  printOperationSummary(result, { actionLabel: 'update', dryRun });
  return result.ok ? 0 : 1;
}

async function handleUninstall(flags) {
  assertAllowedFlags(flags, ['help', 'only', 'all', 'include-preexisting', 'dry-run', 'yes']);

  const dryRun = Boolean(flags['dry-run']);
  const yes = Boolean(flags.yes);
  const all = Boolean(flags.all);
  const includePreexisting = Boolean(flags['include-preexisting']);
  const only = flags.only !== undefined ? parseCsvIds(flags.only, '--only') : undefined;

  if (!all && (!only || only.length === 0)) {
    throw new Error('Specify --only id1,id2 or --all to uninstall components');
  }

  if (all && !dryRun && !yes) {
    if (!isInteractiveTty()) {
      throw new Error('Refusing "uninstall --all" without --yes in non-interactive mode');
    }
    const confirmed = await promptConfirm(
      'Uninstall all Windrise AGY Suite managed components?',
      false,
    );
    if (!confirmed) {
      console.log('Uninstall cancelled.');
      return 0;
    }
  }

  const result = await uninstallComponents({
    only,
    all,
    includePreexisting,
    dryRun,
    onEvent: printComponentEvent,
  });

  if (result.results.length === 0) {
    console.log('No matching components to uninstall.');
  } else {
    printOperationSummary(result, { actionLabel: 'uninstall', dryRun });
  }
  return result.ok ? 0 : 1;
}

function handleBackup(flags) {
  assertAllowedFlags(flags, ['help', 'label', 'list']);

  const paths = resolvePaths();
  if (flags.list) {
    const backups = listBackups(paths);
    if (backups.length === 0) {
      console.log('No backup snapshots found.');
      return 0;
    }
    console.log(fmt.bold(`Backup snapshots (${backups.length}):`));
    for (const item of backups) {
      console.log(`  - ${item.id} (${item.createdAt}, ${item.files.length} file(s))`);
    }
    return 0;
  }

  const label = typeof flags.label === 'string' ? flags.label : undefined;
  const created = createBackup(paths, label);
  console.log(fmt.green(`Created backup: ${created.id}`));
  console.log(`Directory: ${created.dir}`);
  console.log(`Files (${created.files.length}): ${created.files.join(', ') || 'none'}`);
  return 0;
}

async function handleRestore(positionals, flags) {
  assertAllowedFlags(flags, ['help', 'yes']);

  const paths = resolvePaths();
  let backupId = positionals[1];

  if (!backupId) {
    const backups = listBackups(paths);
    if (backups.length === 0) {
      console.error(fmt.red('No backup snapshots found to restore.'));
      return 1;
    }
    if (!isInteractiveTty()) {
      console.error('Usage: windrise-agy restore <backup-id> [--yes]');
      console.error('Available backups:');
      for (const b of backups) {
        console.error(`  ${b.id}`);
      }
      return 1;
    }

    console.log(fmt.bold('Available backups:'));
    backups.forEach((b, idx) => {
      console.log(`  ${idx + 1}) ${b.id} (${b.files.length} file(s))`);
    });
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    try {
      const answer = (await rl.question('Select backup number or ID (blank to cancel): ')).trim();
      if (!answer) {
        console.log('Restore cancelled.');
        return 0;
      }
      const num = Number(answer);
      backupId =
        Number.isInteger(num) && num >= 1 && num <= backups.length ? backups[num - 1].id : answer;
    } finally {
      rl.close();
    }
  }

  if (!flags.yes) {
    if (!isInteractiveTty()) {
      throw new Error('Refusing "restore" without --yes in non-interactive mode');
    }
    const confirmed = await promptConfirm(
      `Restore snapshot "${backupId}" and overwrite current configs?`,
      false,
    );
    if (!confirmed) {
      console.log('Restore cancelled.');
      return 0;
    }
  }

  const { restored } = restoreBackup(paths, backupId);
  console.log(fmt.green(`Restored backup ${backupId}:`));
  console.log(`Files (${restored.length}): ${restored.join(', ') || 'none'}`);
  return 0;
}

async function runInteractiveMenu() {
  console.log('');
  console.log(fmt.bold(`Windrise AGY Suite v${PKG.version}`));
  console.log('  1) Launch Web Console (Recommended)');
  console.log('  2) Install Full Profile');
  console.log('  3) Install Lite Profile');
  console.log('  4) Run Health Check (doctor)');
  console.log('  5) Update Installed');
  console.log('  6) Uninstall');
  console.log('  0) Exit');
  console.log('');

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  let choice;
  try {
    choice = (await rl.question('Choose an option [1]: ')).trim();
  } finally {
    rl.close();
  }

  const selected = choice === '' ? '1' : choice;
  if (selected === '1') return handleUi({});
  if (selected === '2') return handleInstall({ profile: 'full' });
  if (selected === '3') return handleInstall({ profile: 'lite' });
  if (selected === '4') return handleDoctor({});
  if (selected === '5') return handleUpdate({});
  if (selected === '6') return handleUninstall({ all: true });
  if (selected === '0') return 0;

  console.error(fmt.red(`Invalid selection: ${selected}`));
  return 1;
}

async function main() {
  const { positionals, flags } = parseArgs(process.argv.slice(2));
  const command = positionals[0];

  if (flags.version && !command) {
    console.log(`Windrise AGY Suite v${PKG.version}`);
    return 0;
  }

  if (flags.help || command === 'help') {
    printHelp();
    return 0;
  }

  if (!command) {
    if (isInteractiveTty()) {
      return runInteractiveMenu();
    }
    printHelp();
    return 0;
  }

  switch (command) {
    case 'install':
      return handleInstall(flags);
    case 'enable':
      return handleToggle(positionals, flags, true);
    case 'disable':
      return handleToggle(positionals, flags, false);
    case 'ui':
      return handleUi(flags);
    case 'doctor':
      return handleDoctor(flags);
    case 'update':
      return handleUpdate(flags);
    case 'uninstall':
      return handleUninstall(flags);
    case 'backup':
      return handleBackup(flags);
    case 'restore':
      return handleRestore(positionals, flags);
    default:
      throw new Error(`Unknown command: ${command}. Run "windrise-agy --help" for usage.`);
  }
}

try {
  const code = await main();
  if (typeof code === 'number' && code !== 0) {
    process.exitCode = code;
  }
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  console.error(fmt.red(`Error: ${message}`));
  process.exitCode = 1;
}
