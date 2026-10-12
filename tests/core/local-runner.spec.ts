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
  expect(deploy).toContain("inputs.runner == 'local'");
});
