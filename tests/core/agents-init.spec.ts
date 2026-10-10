import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';
import { defineKeystoneConfig } from '../../src/runner/config';

/** Agent-assisted authoring (#46): the client's own agent, Keystone's read-only MCP server, drafts for review. */
interface Tool {
  AGENTS: Record<string, { licence: string; loop?: string }>;
  configureAgent: (root: string, name: string) => { wrote?: string; instructions?: string };
}
const load = async () =>
  (await import(pathToFileURL(path.join(PROJECT_ROOT, 'scripts/agents-init.mjs')).href)) as Tool;
const read = (root: string, file: string) => fs.readFileSync(path.join(root, file), 'utf8');

test('open-source agents come first and Playwright test agents are used where Playwright ships them', async () => {
  const { AGENTS } = await load();
  expect(Object.keys(AGENTS).slice(0, 4)).toEqual(['opencode', 'continue', 'goose', 'cline']);
  expect(
    Object.values(AGENTS)
      .slice(0, 4)
      .every((a) => a.licence.startsWith('open source')),
  ).toBe(true);
  expect(
    Object.fromEntries(
      Object.entries(AGENTS)
        .filter(([, a]) => a.loop)
        .map(([n, a]) => [n, a.loop]),
    ),
  ).toEqual({
    opencode: 'opencode',
    claude: 'claude',
    codex: 'codex',
    copilot: 'copilot',
    vscode: 'vscode',
  });
});

test('each agent gets Keystone’s MCP server in its own project config, merged with what is there', async ({}, info) => {
  const { configureAgent } = await load();
  const root = info.outputPath('repo');
  fs.mkdirSync(path.join(root, '.vscode'), { recursive: true });
  fs.writeFileSync(
    path.join(root, '.vscode/mcp.json'),
    JSON.stringify({ servers: { other: { command: 'x' } } }),
  );
  expect(configureAgent(root, 'opencode').wrote).toBe('opencode.json');
  expect(JSON.parse(read(root, 'opencode.json')).mcp.keystone).toEqual({
    type: 'local',
    command: ['npx', 'keystone', 'mcp'],
    enabled: true,
  });
  configureAgent(root, 'copilot');
  expect(JSON.parse(read(root, '.vscode/mcp.json')).servers).toEqual({
    other: { command: 'x' },
    keystone: { type: 'stdio', command: 'npx', args: ['keystone', 'mcp'] },
  });
  configureAgent(root, 'claude');
  expect(JSON.parse(read(root, '.mcp.json')).mcpServers.keystone).toEqual({
    command: 'npx',
    args: ['keystone', 'mcp'],
  });
  configureAgent(root, 'continue');
  expect(read(root, '.continue/mcpServers/keystone.yaml')).toContain('command: npx');
  expect(configureAgent(root, 'goose')).toMatchObject({
    wrote: undefined,
    instructions: expect.stringContaining('npx keystone mcp'),
  });
  expect(() => configureAgent(root, 'skynet')).toThrow(/Unknown agent/);
});

test('agent drafts never run until a person renames them', () => {
  expect(defineKeystoneConfig().testIgnore).toEqual(['**/*.draft.spec.ts']);
  // The client rules say the same thing the runner enforces.
  expect(fs.readFileSync(path.join(PROJECT_ROOT, 'templates/client/AGENTS.md'), 'utf8')).toContain(
    '.draft.spec.ts',
  );
});
