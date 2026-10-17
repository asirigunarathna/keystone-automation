/**
 * Keystone control room (#640): one browser tab with the workbench, Qwen Code's tasks, Ollama and
 * Keystone's activity, each pane live and read-only. Everything runs in pinned containers bound to
 * this machine; the feeds are log files under ~/.keystone/logs, mounted read-only.
 *
 *   npm run control-room -- up      start and open http://localhost:6900
 *   npm run control-room -- down
 *   npm run control-room -- log <keystone|qwen|instructions> <line...>   append a line to a feed
 *   npm run control-room -- say <agent> <kind> <text...>                 a turn in the Conversation pane
 */
import { appendFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { Buffer } from 'node:buffer';
import os from 'node:os';
import path from 'node:path';
import { projectRoot as root } from './lib/project.mjs';
import { password } from './workbench.mjs';

export const LOGS = path.join(os.homedir(), '.keystone/logs');
const COMPOSE = path.join(root, 'ci/control-room/compose.yaml');
const cli = process.env.KEYSTONE_CONTAINER_CLI ?? 'docker';
const [command, ...argv] = process.argv.slice(2);

mkdirSync(LOGS, { recursive: true });
for (const f of ['qwen.log', 'keystone.log', 'instructions.log', 'agents.jsonl'])
  if (!existsSync(path.join(LOGS, f))) writeFileSync(path.join(LOGS, f), '');
// One login for every pane (user keystone, the workbench's Keychain password). nginx gets a hashed
// copy to check against and, through its environment only, the credential it signs in to the
// workbench with; no plain password is written to a file.
function credentials() {
  const pw = password();
  const hash = spawnSync('openssl', ['passwd', '-apr1', '-stdin'], {
    input: pw,
    encoding: 'utf8',
  }).stdout.trim();
  if (!hash) throw new Error('control room: openssl could not hash the password');
  const file = path.join(os.homedir(), '.keystone/control-room/htpasswd');
  mkdirSync(path.dirname(file), { recursive: true });
  // The workbench's own user name works too, so one name and one password open everything.
  writeFileSync(file, `keystone:${hash}\nkasm_user:${hash}\n`, { mode: 0o644 });
  return { KEYSTONE_HTPASSWD: file, WORKBENCH_AUTH: Buffer.from(`kasm_user:${pw}`).toString('base64') };
}
const compose = (...args) =>
  spawnSync(cli, ['compose', '-f', COMPOSE, ...args], {
    stdio: 'inherit',
    env: {
      ...process.env,
      KEYSTONE_LOGS: LOGS,
      ...(args[0] === 'up' ? credentials() : { KEYSTONE_HTPASSWD: '/dev/null', WORKBENCH_AUTH: 'unused' }),
    },
  });

if (command === 'up') {
  if (compose('up', '-d', '--build').status !== 0) process.exit(1);
  // A workbench that is already running joins the front door's network.
  spawnSync(cli, ['network', 'connect', 'keystone-control-room_default', 'keystone-workbench'], {
    stdio: 'ignore',
  });
  console.log(
    'control room: http://localhost:6900  (user kasm_user or keystone; password: security find-generic-password -s keystone-workbench -w)',
  );
  if (process.platform === 'darwin') spawnSync('open', ['http://localhost:6900']);
} else if (command === 'down') {
  compose('down');
} else if (command === 'say' && argv.length >= 3) {
  // One turn in the Conversation pane: npm run control-room -- say <agent> <kind> <text...>
  appendFileSync(
    path.join(LOGS, 'agents.jsonl'),
    `${JSON.stringify({ t: new Date().toISOString(), agent: argv[0], kind: argv[1], text: argv.slice(2).join(' ') })}\n`,
  );
} else if (command === 'log' && ['keystone', 'qwen', 'instructions'].includes(argv[0])) {
  const line = argv.slice(1).join(' ');
  appendFileSync(path.join(LOGS, `${argv[0]}.log`), `${new Date().toTimeString().slice(0, 8)}  ${line}\n`);
  // Keystone activity is Claude's work: it appears in the Conversation pane as Claude's actions.
  if (argv[0] === 'keystone')
    appendFileSync(
      path.join(LOGS, 'agents.jsonl'),
      `${JSON.stringify({ t: new Date().toISOString(), agent: 'claude', kind: 'action', text: line })}\n`,
    );
} else {
  console.error('usage: npm run control-room -- up | down | log <keystone|qwen> <line...>');
  process.exit(1);
}
