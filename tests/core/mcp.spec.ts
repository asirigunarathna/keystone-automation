import path from 'node:path';
import { expect, test } from '@playwright/test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { PROJECT_ROOT } from '../../src/core';

test('MCP server exposes read-only tools and refuses runs unless allowed (#23, ADR 0011)', async () => {
  const client = new Client({ name: 'keystone-selftest', version: '1.0.0' });
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k, v]) => k !== 'KEYSTONE_MCP_ALLOW_RUN' && v !== undefined),
  ) as Record<string, string>;
  await client.connect(
    new StdioClientTransport({
      command: 'node',
      args: [path.join(PROJECT_ROOT, 'scripts/mcp-server.mjs')],
      cwd: PROJECT_ROOT,
      env,
    }),
  );
  try {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      'keystone_failures',
      'keystone_list_tests',
      'keystone_run',
      'keystone_summary',
      'keystone_traceability',
    ]);
    const run = await client.callTool({ name: 'keystone_run', arguments: { client: 'demo', trigger: 'pr' } });
    expect((run.content as { text: string }[])[0]?.text).toContain('Refused');
  } finally {
    await client.close();
  }
});

test('an allowed run passes only allowlisted values: an environment the profile lacks is refused (#602)', async () => {
  const client = new Client({ name: 'keystone-selftest', version: '1.0.0' });
  const env = Object.fromEntries(
    Object.entries({ ...process.env, KEYSTONE_MCP_ALLOW_RUN: 'true' }).filter(([, v]) => v !== undefined),
  ) as Record<string, string>;
  await client.connect(
    new StdioClientTransport({
      command: 'node',
      args: [path.join(PROJECT_ROOT, 'scripts/mcp-server.mjs')],
      cwd: PROJECT_ROOT,
      env,
    }),
  );
  try {
    const call = async (args: Record<string, string>) =>
      ((await client.callTool({ name: 'keystone_run', arguments: args })).content as { text: string }[])[0]
        ?.text;
    expect(await call({ client: 'nobody', trigger: 'pr' })).toContain('Refused: no client "nobody"');
    expect(await call({ client: 'demo', trigger: 'pr', env: 'prod-x' })).toContain(
      'Refused: no environment "prod-x" in the client\'s profile.',
    );
  } finally {
    await client.close();
  }
});
