#!/usr/bin/env node
import { getConfigPath } from '../src/config.mjs';
import { runInjectOnce, runRemoveOnce, runStatusOnce, startWatchDaemon } from '../src/daemon.mjs';

function parseArgs(argv) {
  const args = argv.slice(2);
  let command = 'status';
  const flags = {
    port: null,
    portFile: null,
    configPath: null,
    json: false,
    help: false,
    pollIntervalMs: null,
  };

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!a.startsWith('-') && i === 0) {
      command = a;
      continue;
    }
    if (a === '-h' || a === '--help' || a === 'help') {
      flags.help = true;
    } else if (a === '--json') {
      flags.json = true;
    } else if (a === '--watch') {
      command = 'watch';
    } else if (a === '--port' && args[i + 1]) {
      flags.port = Number(args[++i]);
    } else if (a === '--port-file' && args[i + 1]) {
      flags.portFile = args[++i];
    } else if (a === '--config' && args[i + 1]) {
      flags.configPath = args[++i];
    } else if (a === '--poll-ms' && args[i + 1]) {
      flags.pollIntervalMs = Number(args[++i]);
    } else if (!a.startsWith('-')) {
      command = a;
    }
  }
  return { command, flags };
}

function printHelp() {
  process.stdout.write(`Orca Prism Suite — Lossless CDP Optical UI Injector for Orca

Usage:
  orca-prism <command> [options]

Commands:
  inject        Inject Obsidian Prism optical UI & motion suite into running Orca pages
  remove        Cleanly remove Orca Prism from all running Orca pages (lossless restore)
  status        Show CDP bridge, daemon, and per-window injection status
  watch         Run persistent background daemon watching DevToolsActivePort & new windows

Options:
  --port <num>          Override CDP port (default: auto-read Orca DevToolsActivePort)
  --port-file <path>    Override path to DevToolsActivePort file
  --config <path>       Override config.json path (default: ${getConfigPath()})
  --poll-ms <ms>        Poll interval in watch mode (default: 1500)
  --json                Output machine-readable JSON
  -h, --help            Show this help message
`);
}

async function main() {
  const { command, flags } = parseArgs(process.argv);
  if (flags.help) {
    printHelp();
    return;
  }

  const commonOpts = {
    port: flags.port,
    portFile: flags.portFile,
    configPath: flags.configPath,
    pollIntervalMs: flags.pollIntervalMs,
  };

  if (command === 'inject') {
    const res = await runInjectOnce(commonOpts);
    if (flags.json) {
      process.stdout.write(JSON.stringify(res, null, 2) + '\n');
    } else if (!res.ok && res.reason === 'no-devtools-port') {
      process.stderr.write(
        'Orca CDP port not found. Launch Orca via Orca Prism.app (with --remote-debugging-port=0).\n'
      );
      process.exitCode = 1;
    } else {
      process.stdout.write(
        `Orca Prism injected on port ${res.port} (build ${res.buildHash}): ${res.targets.length} page(s)\n`
      );
      for (const t of res.targets) {
        process.stdout.write(
          `  - [${t.ok ? 'OK' : 'ERR'}] ${t.title || t.targetId} (${t.url})${t.error ? `: ${t.error}` : ''}\n`
        );
      }
      if (!res.ok) process.exitCode = 1;
    }
    return;
  }

  if (command === 'remove') {
    const res = await runRemoveOnce(commonOpts);
    if (flags.json) {
      process.stdout.write(JSON.stringify(res, null, 2) + '\n');
    } else if (!res.ok && res.reason === 'no-devtools-port') {
      process.stdout.write('No active Orca CDP port found; nothing to remove.\n');
    } else {
      process.stdout.write(`Orca Prism removed on port ${res.port}: ${res.targets.length} page(s)\n`);
      for (const t of res.targets) {
        process.stdout.write(`  - [${t.ok ? 'OK' : 'ERR'}] ${t.title || t.targetId}\n`);
      }
    }
    return;
  }

  if (command === 'status') {
    const res = await runStatusOnce(commonOpts);
    if (flags.json) {
      process.stdout.write(JSON.stringify(res, null, 2) + '\n');
    } else {
      process.stdout.write(`Daemon: ${res.daemonRunning ? `running (PID ${res.daemonPid})` : 'stopped'}\n`);
      process.stdout.write(`CDP Bridge: ${res.cdpConnected ? `connected (127.0.0.1:${res.port})` : 'disconnected'}\n`);
      process.stdout.write(`Config: ${res.configPath}\n`);
      if (res.targets.length) {
        process.stdout.write(`Orca Pages (${res.targets.length}):\n`);
        for (const t of res.targets) {
          const st = t.status;
          process.stdout.write(
            `  - ${t.title || t.targetId}: ${st?.active ? `active (v${st.version}, ${st.buildHash})` : 'inactive'}\n`
          );
        }
      }
    }
    return;
  }

  if (command === 'watch') {
    await startWatchDaemon(commonOpts);
    return;
  }

  process.stderr.write(`Unknown command: ${command}\n\n`);
  printHelp();
  process.exitCode = 2;
}

main().catch((err) => {
  process.stderr.write(`orca-prism error: ${err?.message || err}\n`);
  process.exit(1);
});
