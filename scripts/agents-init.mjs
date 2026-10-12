/**
 * Agent-assisted authoring for client repositories (#46, ADR 0011, ADR 0017): connects the team's
 * own coding agent to this framework. Keystone never calls a model; the agent is the client's tool,
 * opted into by running this command, and everything it writes is a draft for review.
 *
 *   npx keystone agents init --agent <opencode|claude|codex|copilot|vscode|continue|goose|cline> [--no-playwright]
 *   npx keystone agents list
 *
 * Writes the agent's project-level MCP configuration for Keystone's read-only MCP server
 * (npx keystone mcp), adds Playwright's planner, generator and healer agents where Playwright
 * supports the agent (npx playwright init-agents --loop), and leaves AGENTS.md (authoring rules)
 * in place. Open-source agents first: OpenCode, Continue, Goose and Cline run with local models
 * through Ollama at no cost.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { nodeBin, packageArgs } from './lib/bin.mjs';

const SERVER = { command: 'npx', args: ['keystone', 'mcp'] };

/** Agents, their licence, Playwright loop (when Playwright ships agents for it) and MCP config. */
export const AGENTS = {
  opencode: {
    licence: 'open source (MIT)',
    loop: 'opencode',
    file: 'opencode.json',
    config: (current) => ({
      $schema: 'https://opencode.ai/config.json',
      ...current,
      mcp: {
        ...(current.mcp ?? {}),
        keystone: { type: 'local', command: [SERVER.command, ...SERVER.args], enabled: true },
      },
    }),
  },
  continue: {
    licence: 'open source (Apache-2.0)',
    file: '.continue/mcpServers/keystone.yaml',
    text: `name: Keystone\nversion: 0.0.1\nschema: v1\nmcpServers:\n  - name: keystone\n    command: ${SERVER.command}\n    args: [${SERVER.args.join(', ')}]\n`,
  },
  goose: {
    licence: 'open source (Apache-2.0)',
    instructions: `goose configure → Add Extension → Command-line Extension: name keystone, command "${SERVER.command} ${SERVER.args.join(' ')}"`,
  },
  cline: {
    licence: 'open source (Apache-2.0)',
    instructions: `Cline → MCP Servers → Configure: add "keystone": { "command": "${SERVER.command}", "args": ${JSON.stringify(SERVER.args)} }`,
  },
  claude: {
    licence: 'commercial',
    loop: 'claude',
    file: '.mcp.json',
    config: (current) => ({ ...current, mcpServers: { ...(current.mcpServers ?? {}), keystone: SERVER } }),
  },
  codex: {
    licence: 'open source CLI (Apache-2.0), commercial models',
    loop: 'codex',
    instructions: `~/.codex/config.toml:\n[mcp_servers.keystone]\ncommand = "${SERVER.command}"\nargs = ${JSON.stringify(SERVER.args)}`,
  },
  copilot: {
    licence: 'commercial',
    loop: 'copilot',
    file: '.vscode/mcp.json',
    config: (current) => ({
      ...current,
      servers: { ...(current.servers ?? {}), keystone: { type: 'stdio', ...SERVER } },
    }),
  },
  vscode: {
    licence: 'editor open source (MIT); agent depends on the chosen extension',
    loop: 'vscode',
    file: '.vscode/mcp.json',
    config: (current) => ({
      ...current,
      servers: { ...(current.servers ?? {}), keystone: { type: 'stdio', ...SERVER } },
    }),
  },
};

/** Writes or merges one agent's MCP configuration; returns what was done, for the report. */
export function configureAgent(root, name) {
  const agent = AGENTS[name];
  if (!agent) throw new Error(`Unknown agent "${name}" (known: ${Object.keys(AGENTS).join(', ')})`);
  if (!agent.file) return { name, wrote: undefined, instructions: agent.instructions };
  const file = path.join(root, agent.file);
  mkdirSync(path.dirname(file), { recursive: true });
  if (agent.text) {
    writeFileSync(file, agent.text);
  } else {
    const current = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
    writeFileSync(file, `${JSON.stringify(agent.config(current), null, 2)}\n`);
  }
  return { name, wrote: agent.file, instructions: agent.instructions };
}

function main() {
  const [command, ...argv] = process.argv.slice(2);
  const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
  const root = process.env.KEYSTONE_ROOT ?? process.cwd();
  if (command === 'list') {
    for (const [name, a] of Object.entries(AGENTS))
      console.log(`${name.padEnd(9)} ${a.licence}${a.loop ? ' · Playwright test agents' : ''}`);
    return;
  }
  const name = opt('agent');
  if (command !== 'init' || !name) {
    console.error(
      `Usage: npx keystone agents init --agent <${Object.keys(AGENTS).join('|')}> [--no-playwright] | agents list`,
    );
    process.exit(1);
  }
  const done = configureAgent(root, name);
  if (done.wrote) console.log(`MCP: Keystone's read-only server added to ${done.wrote}`);
  if (done.instructions) console.log(`MCP: register Keystone in ${name}:\n${done.instructions}`);
  const loop = AGENTS[name].loop;
  if (loop && !argv.includes('--no-playwright')) {
    const r = spawnSync(
      nodeBin,
      packageArgs('@playwright/test', 'playwright', ['init-agents', `--loop=${loop}`]),
      {
        cwd: root,
        stdio: 'inherit',
      },
    );
    if (r.status !== 0) process.exit(r.status ?? 1);
  }
  console.log(
    'Rules for the agent: AGENTS.md. Drafts are *.draft.spec.ts and never run until a person reviews and renames them.',
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
