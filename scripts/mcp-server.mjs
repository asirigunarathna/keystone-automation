/**
 * Keystone MCP server (#23, ADR 0011): any MCP-capable agent reads Keystone's deterministic outputs.
 * It exposes results and commands; it makes no decisions. Read-only unless the owner sets
 * KEYSTONE_MCP_ALLOW_RUN=true, which enables keystone_run within the run policy.
 *
 *   node scripts/mcp-server.mjs            (stdio; register it in the agent's MCP config)
 *
 * Every response is bounded (MAX_CHARS) so agent use stays cheap (SUS-001).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { projectRoot as root } from './lib/project.mjs';
import { nodeBin, packageArgs } from './lib/bin.mjs';

/** What an agent may start (ADR 0011): run-policy triggers on the local or container target. */
const RUN_TRIGGERS = ['pre-push', 'pr', 'pre-stage', 'stage', 'main', 'nightly'];
const RUN_TARGETS = ['local', 'container'];

const MAX_CHARS = 8_000;
const allowRun = process.env.KEYSTONE_MCP_ALLOW_RUN === 'true';

const bounded = (text) =>
  text.length <= MAX_CHARS ? text : `${text.slice(0, MAX_CHARS)}\n… (truncated; see the file in reports/)`;
const reply = (text) => ({ content: [{ type: 'text', text: bounded(text) }] });
const readReport = (name) => {
  const file = path.join(root, 'reports', name);
  return existsSync(file) ? readFileSync(file, 'utf8') : undefined;
};

const server = new McpServer({ name: 'keystone', version: '1.0.0' });

server.registerTool(
  'keystone_summary',
  {
    description:
      'Summary of the latest Keystone run: status, counts, API layers, requirements, known failures, amber findings.',
  },
  async () => reply(readReport('summary.md') ?? 'No run yet: run tests first (npm run ks -- run …).'),
);

server.registerTool(
  'keystone_failures',
  {
    description:
      'Failures of the latest run: title, location, failing step with expected vs actual, error and trace path.',
  },
  async () => {
    const json = readReport('summary.json');
    if (!json) return reply('No run yet.');
    const { failures = [], omittedFailures = 0 } = JSON.parse(json);
    return reply(
      failures.length
        ? JSON.stringify({ failures, omittedFailures }, null, 2)
        : 'No failures in the latest run.',
    );
  },
);

server.registerTool(
  'keystone_traceability',
  { description: 'Requirement-level traceability of the latest run: requirement → cases → outcome.' },
  async () => reply(readReport('traceability.md') ?? 'No requirement tags (@req) in the latest run.'),
);

server.registerTool(
  'keystone_list_tests',
  {
    description: 'Lists the cases a client and run-policy trigger would run, without running them.',
    inputSchema: { client: z.string().optional(), trigger: z.string().optional() },
  },
  async ({ client, trigger }) => {
    const env = {
      ...process.env,
      ...(client ? { CLIENT: client } : {}),
      ...(trigger ? { RUN_TRIGGER: trigger } : {}),
    };
    const out = spawnSync(nodeBin, packageArgs('@playwright/test', 'playwright', ['test', '--list']), {
      cwd: root,
      env,
      encoding: 'utf8',
    });
    return reply(out.status === 0 ? out.stdout : `Listing failed: ${out.stderr}`);
  },
);

server.registerTool(
  'keystone_run',
  {
    description: allowRun
      ? 'Runs a run-policy trigger for a client on the local or container target, then returns the summary.'
      : 'Disabled: the owner has not allowed agent-started runs (KEYSTONE_MCP_ALLOW_RUN).',
    inputSchema: {
      client: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'a client name: lower-case letters, digits, dashes'),
      trigger: z.enum(RUN_TRIGGERS),
      env: z
        .string()
        .regex(/^[a-z0-9][a-z0-9-]*$/)
        .optional(),
      target: z.enum(RUN_TARGETS).default('local'),
    },
  },
  async ({ client, trigger, env, target }) => {
    if (!allowRun)
      return reply(
        'Refused: agent-started runs are off (ADR 0011). Ask the owner to set KEYSTONE_MCP_ALLOW_RUN=true.',
      );
    // In the Keystone repo, ks picks the target (local or container); a client framework runs Playwright here.
    const ks = path.join(import.meta.dirname, 'ks.mjs');
    // Only a client folder that exists here is passed on: the value comes from the folder list,
    // never from the agent's text.
    const clients = path.join(root, 'clients');
    const known = existsSync(clients)
      ? readdirSync(clients, { withFileTypes: true })
          .filter((d) => d.isDirectory())
          .map((d) => d.name)
          .find((name) => name === client)
      : undefined;
    if (existsSync(ks) && !known) return reply(`Refused: no client "${client}" in this repository.`);
    // Every value passed on is a constant from an allowlist, never the agent's text (#602): the
    // trigger and target from the run policy, the environment from the client's own profile.
    const runTrigger = RUN_TRIGGERS.find((t) => t === trigger);
    const runTarget = RUN_TARGETS.find((t) => t === target);
    const profileFile = known ? path.join(clients, known, 'profile.json') : path.join(root, 'profile.json');
    const environments = existsSync(profileFile)
      ? (JSON.parse(readFileSync(profileFile, 'utf8')).environments ?? [])
      : [];
    const runEnv = env ? environments.find((e) => e === env) : undefined;
    if (!runTrigger || !runTarget) return reply('Refused: unknown trigger or target.');
    if (env && !runEnv) return reply(`Refused: no environment "${env}" in the client's profile.`);
    const run = existsSync(ks)
      ? spawnSync(
          nodeBin,
          [
            ks,
            'run',
            '--client',
            known,
            '--trigger',
            runTrigger,
            '--target',
            runTarget,
            ...(runEnv ? ['--env', runEnv] : []),
          ],
          { cwd: root, encoding: 'utf8' },
        )
      : spawnSync(nodeBin, packageArgs('@playwright/test', 'playwright', ['test']), {
          cwd: root,
          encoding: 'utf8',
          env: { ...process.env, RUN_TRIGGER: runTrigger, ...(runEnv ? { TEST_ENV: runEnv } : {}) },
        });
    return reply(`exit ${run.status}\n\n${readReport('summary.md') ?? run.stderr}`);
  },
);

await server.connect(new StdioServerTransport());
