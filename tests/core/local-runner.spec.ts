import path from 'node:path';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

/** Local runner (#223): the container is ephemeral, gets no host socket and never sees the token in argv. */
test('the runner container is ephemeral, socket-free and keeps the token out of argv', async () => {
  const { runnerContainerArgs } = (await import(
    pathToFileURL(path.join(PROJECT_ROOT, 'scripts/local-runner.mjs')).href
  )) as {
    runnerContainerArgs: (o: Record<string, string>) => string[];
  };
  const args = runnerContainerArgs({ repo: 'acme/tests', name: 'keystone-runner-mac-1', labels: 'keystone' });
  const script = args.at(-1)!;
  expect(args.slice(0, 2)).toEqual(['run', '--rm']);
  expect(args).toContain('RUNNER_TOKEN'); // passed by name: docker reads the value from the environment
  expect(args.join(' ')).not.toMatch(/docker\.sock|--privileged|-v |--volume/);
  expect(script).toContain('--ephemeral');
  expect(script).toContain('--url https://github.com/acme/tests');
  expect(script).toContain('--token "$RUNNER_TOKEN"');
  expect(script).toContain('unset RUNNER_TOKEN && ./run.sh');
});

test('Keystone CI sends work to a local runner only on an explicit dispatch', () => {
  const ci = fs.readFileSync(path.join(PROJECT_ROOT, '.github/workflows/ci.yml'), 'utf8');
  expect(ci).toContain(
    "runs-on: ${{ inputs.runner == 'local' && fromJSON('[\"self-hosted\",\"keystone\"]') || 'ubuntu-latest' }}",
  );
  expect(ci.match(/self-hosted/g)).toHaveLength(1);
});

test('host networking only when asked, and still no socket or privileges (#261)', async () => {
  const { runnerContainerArgs } = (await import(
    pathToFileURL(path.join(PROJECT_ROOT, 'scripts/local-runner.mjs')).href
  )) as {
    runnerContainerArgs: (o: Record<string, string | boolean>) => string[];
  };
  const plain = runnerContainerArgs({ repo: 'acme/tests', name: 'r', labels: 'keystone' });
  const host = runnerContainerArgs({ repo: 'acme/tests', name: 'r', labels: 'keystone', hostNetwork: true });
  expect(plain).not.toContain('--network');
  expect(host.slice(2, 4)).toEqual(['--network', 'host']);
  expect(host.join(' ')).not.toMatch(/docker\.sock|--privileged|-v |--volume/);
});

test('the deploy template verifies only the deployed service, on the runner the team chooses (#261)', () => {
  const deploy = fs.readFileSync(path.join(PROJECT_ROOT, 'templates/ci/keystone-deploy.yml'), 'utf8');
  expect(deploy).toContain('KEYSTONE_SERVICE: ${{ inputs.service }}');
  // Client frameworks have the runtime's keystone CLI, not the Keystone repo's npm scripts.
  expect(deploy).toContain('./node_modules/.bin/keystone deploy');
  expect(deploy).not.toContain('npm run -s ks');
  expect(deploy).toContain("inputs.runner == 'local'");
});

test('workflows and CI templates never paste inputs or event data into a run script (script injection, S7630)', () => {
  const files = ['templates/ci', '.github/workflows'].flatMap((dir) =>
    fs
      .readdirSync(path.join(PROJECT_ROOT, dir))
      .filter((f) => f.endsWith('.yml'))
      .map((f) => path.join(dir, f)),
  );
  for (const file of files) {
    const text = fs.readFileSync(path.join(PROJECT_ROOT, file), 'utf8');
    // A one-line run is that line; a block run (| or >) is every following line indented deeper than its key.
    const lines = text.split('\n');
    const scripts: string[] = [];
    lines.forEach((line, i) => {
      const run = /^(\s*)(- )?run:\s*(.*)$/.exec(line);
      if (!run) return;
      const keyIndent = (run[1] ?? '').length + (run[2] ? 2 : 0);
      if (!/^[|>]/.test(run[3] ?? '')) return void scripts.push(run[3] ?? '');
      const body: string[] = [];
      for (const next of lines.slice(i + 1)) {
        if (next.trim() && next.length - next.trimStart().length <= keyIndent) break;
        body.push(next);
      }
      scripts.push(body.join('\n'));
    });
    for (const script of scripts)
      expect(script, `${file}: ${script.slice(0, 80)}`).not.toMatch(/\$\{\{\s*(inputs|github\.event)\./);
  }
});
