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
