/**
 * Keystone control room (#640): one browser tab with the workbench, Qwen Code's tasks, Ollama and
 * Keystone's activity, each pane live and read-only. Everything runs in pinned containers bound to
 * this machine; the feeds are log files under ~/.keystone/logs, mounted read-only.
 *
 *   npm run control-room -- up      start and open http://localhost:6900
 *   npm run control-room -- down
 *   npm run control-room -- log <keystone|qwen> <line...>   append a line to a feed
 */
import { appendFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { projectRoot as root } from './lib/project.mjs';

export const LOGS = path.join(os.homedir(), '.keystone/logs');
const COMPOSE = path.join(root, 'ci/control-room/compose.yaml');
const cli = process.env.KEYSTONE_CONTAINER_CLI ?? 'docker';
const [command, ...argv] = process.argv.slice(2);

mkdirSync(LOGS, { recursive: true });
for (const f of ['qwen.log', 'keystone.log'])
  if (!existsSync(path.join(LOGS, f))) writeFileSync(path.join(LOGS, f), '');
const compose = (...args) =>
  spawnSync(cli, ['compose', '-f', COMPOSE, ...args], {
    stdio: 'inherit',
    env: { ...process.env, KEYSTONE_LOGS: LOGS },
  });

if (command === 'up') {
  if (compose('up', '-d', '--build').status !== 0) process.exit(1);
  console.log('control room: http://localhost:6900');
  if (process.platform === 'darwin') spawnSync('open', ['http://localhost:6900']);
} else if (command === 'down') {
  compose('down');
} else if (command === 'log' && ['keystone', 'qwen'].includes(argv[0])) {
  appendFileSync(
    path.join(LOGS, `${argv[0]}.log`),
    `${new Date().toTimeString().slice(0, 8)}  ${argv.slice(1).join(' ')}\n`,
  );
} else {
  console.error('usage: npm run control-room -- up | down | log <keystone|qwen> <line...>');
  process.exit(1);
}
