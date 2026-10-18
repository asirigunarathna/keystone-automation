/**
 * Keystone control room (#640): one browser tab with the workbench, Qwen Code's tasks, Ollama and
 * Keystone's activity, each pane live and read-only. Everything runs in pinned containers bound to
 * this machine; the feeds are log files under ~/.keystone/logs, mounted read-only.
 *
 *   npm run control-room -- up [--client <repo>]   start and open http://localhost:6900
 *   npm run control-room -- board   refresh the board pane from the live board
 *   npm run control-room -- notify  send a real Keystone notification to the Notifications pane
 *   npm run control-room -- down
 *   npm run control-room -- test [playwright args]   browser tests live in the Browser and Mobile panes
 *   npm run control-room -- log <keystone|qwen|instructions> <line...>   append a line to a feed
 *   npm run control-room -- say <agent> <kind> <text...>                 a turn in the Conversation pane
 */
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { Buffer } from 'node:buffer';
import os from 'node:os';
import path from 'node:path';
import { projectRoot as root } from './lib/project.mjs';
import { password } from './workbench.mjs';
import { acquire, release } from './lanes.mjs';
import { nodeBin, packageArgs, tool } from './lib/bin.mjs';

export const LOGS = path.join(os.homedir(), '.keystone/logs');
/**
 * The main checkout, also from a worktree (git's common directory is the main checkout's .git):
 * sibling repositories such as the client resolve next to it, never next to a worktree (I-041).
 */
const MAIN_CHECKOUT = path.dirname(
  path.resolve(
    root,
    spawnSync(tool('git'), ['-C', root, 'rev-parse', '--git-common-dir'], {
      encoding: 'utf8',
    }).stdout.trim() || '.git',
  ),
);
/** The notification server's message cache (7 days), kept across restarts. */
const NTFY_CACHE = path.join(os.homedir(), '.keystone/control-room/ntfy');
/** The pages the front door serves: a copy of ci/control-room/site, refreshed by every up (I-040). */
export const SITE = path.join(os.homedir(), '.keystone/control-room/site');
const COMPOSE = path.join(root, 'ci/control-room/compose.yaml');
// Commands by absolute path, never through PATH (scripts/lib/bin.mjs).
const cli = tool(process.env.KEYSTONE_CONTAINER_CLI ?? 'docker');
const [command, ...argv] = process.argv.slice(2);

mkdirSync(LOGS, { recursive: true });
for (const f of ['qwen.log', 'keystone.log', 'instructions.log', 'agents.jsonl'])
  if (!existsSync(path.join(LOGS, f))) writeFileSync(path.join(LOGS, f), '');
// One login for every pane (user keystone, the workbench's Keychain password). nginx gets a hashed
// copy to check against and, through its environment only, the credential it signs in to the
// workbench with; no plain password is written to a file.
function credentials() {
  const pw = password();
  const hash = spawnSync(tool('openssl'), ['passwd', '-apr1', '-stdin'], {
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
      KEYSTONE_SITE: SITE,
      KEYSTONE_NTFY: NTFY_CACHE,
      // The client whose AI-DLC progress the dashboard shows (--client <path>, default keystone-ai-dlc-demo, the one client demo: docs/demo-releases.md).
      KEYSTONE_CLIENT_REPO: path.resolve(
        argv.includes('--client')
          ? argv[argv.indexOf('--client') + 1]
          : path.join(MAIN_CHECKOUT, '../keystone-ai-dlc-demo'),
      ),
      ...(args[0] === 'up' ? credentials() : { KEYSTONE_HTPASSWD: '/dev/null', WORKBENCH_AUTH: 'unused' }),
    },
  });

/** Refreshes the board pane's feed through the owner's gh login on this machine (#640). */
function board() {
  const r = spawnSync(
    nodeBin,
    [path.join(root, 'scripts/board.mjs'), 'feed', path.join(LOGS, 'board.json')],
    {
      encoding: 'utf8',
    },
  );
  console.log(
    r.status === 0 ? r.stdout.trim() : `board feed not refreshed: ${r.stderr.trim().split('\n').pop()}`,
  );
}

/**
 * The Operations pane's collector (scripts/ops-feed.mjs), one detached loop on the host: CI on this
 * Mac versus the cloud, pull requests, the stack, the model, memory, lanes and alerts every 2 minutes,
 * and the board every 30. It runs from the main checkout, so removing a worktree never stops it.
 */
const OPS_PID = path.join(LOGS, 'ops-feed.pid');
function stopOps() {
  try {
    process.kill(Number(readFileSync(OPS_PID, 'utf8')));
  } catch {
    /* not running */
  }
  rmSync(OPS_PID, { force: true });
}
function startOps() {
  stopOps();
  const home = existsSync(path.join(MAIN_CHECKOUT, 'scripts/ops-feed.mjs')) ? MAIN_CHECKOUT : root;
  const log = openSync(path.join(LOGS, 'ops-feed.log'), 'a');
  const child = spawn(nodeBin, [path.join(home, 'scripts/ops-feed.mjs'), 'loop', '120'], {
    cwd: home,
    detached: true,
    stdio: ['ignore', log, log],
  });
  child.unref();
  writeFileSync(OPS_PID, String(child.pid));
  console.log(`operations feed: every 2 min from ${home} (pid ${child.pid})`);
}

/**
 * Quality 360 (#656) reads the KPI catalogue and which rules each KPI measures: copied into the served
 * site, so the owner's room shows the catalogue of the checkout it was started from.
 */
function quality360() {
  const data = path.join(SITE, 'data');
  mkdirSync(data, { recursive: true });
  cpSync(path.join(root, 'catalogue/kpis.json'), path.join(data, 'kpis.json'));
  const byKpi = {};
  for (const f of readdirSync(path.join(root, 'rules')).filter((n) => n.endsWith('.json'))) {
    const file = JSON.parse(readFileSync(path.join(root, 'rules', f), 'utf8'));
    for (const r of Array.isArray(file) ? file : file.rules)
      for (const k of r.measures ?? []) (byKpi[k] ??= []).push({ id: r.id, title: r.title });
  }
  writeFileSync(path.join(data, 'kpi-rules.json'), JSON.stringify(byKpi));
}

if (command === 'up') {
  board();
  // The pages are served from a copy, so switching branches in the repository never breaks the room.
  rmSync(SITE, { recursive: true, force: true });
  cpSync(path.join(root, 'ci/control-room/site'), SITE, { recursive: true });
  mkdirSync(path.join(SITE, 'feeds'), { recursive: true });
  mkdirSync(NTFY_CACHE, { recursive: true });
  quality360();
  if (compose('up', '-d', '--build', '--force-recreate', 'web').status !== 0) process.exit(1);
  if (compose('up', '-d', '--build').status !== 0) process.exit(1);
  // nginx builds its routes from the template only at start; an unchanged service is not recreated.
  compose('restart', 'web');
  // A workbench that is already running joins the front door's network.
  spawnSync(cli, ['network', 'connect', 'keystone-control-room_default', 'keystone-workbench'], {
    stdio: 'ignore',
  });
  console.log(
    'control room: http://localhost:6900  (user kasm_user or keystone; password: security find-generic-password -s keystone-workbench -w)',
  );
  startOps();
  if (process.platform === 'darwin') spawnSync(tool('open'), ['http://localhost:6900']);
} else if (command === 'board') {
  // The board feed on demand; up refreshes it too. One item-list call: refresh sparingly.
  board();
} else if (command === 'notify') {
  // Proves the path end to end: Keystone's ntfy notifier posts a failed run to the control room's
  // server and the message is read back from it (tests/live/ntfy.live.spec.ts).
  const r = spawnSync(
    nodeBin,
    packageArgs('@playwright/test', 'playwright', [
      'test',
      'tests/live/ntfy.live.spec.ts',
      '--project=framework',
    ]),
    {
      cwd: root,
      stdio: 'inherit',
      env: { ...process.env, KEYSTONE_LIVE: '1', NTFY_SERVER: 'http://127.0.0.1:6902' },
    },
  );
  process.exit(r.status ?? 1);
} else if (command === 'down') {
  stopOps();
  compose('down');
} else if (command === 'test') {
  // Browser tests headed in the viewer: desktop projects on screen 1 (Browser pane), phone projects on
  // screen 2 (Mobile pane). The test code runs here; localhost targets reach the browsers through the
  // connection (exposed loopback). Extra arguments pass to Playwright, e.g. a spec or --grep.
  // --project takes exact names here (a wildcard selected every project), so they come from the config.
  const listed = spawnSync(
    nodeBin,
    packageArgs('@playwright/test', 'playwright', ['test', '--list', '--reporter=json']),
    {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  const names = JSON.parse(listed.stdout).config.projects.map((p) => p.name);
  const pick = (prefix) =>
    names.filter((n) => n.startsWith(prefix) && !n.endsWith('-isolated')).map((n) => `--project=${n}`);
  const say = (text) =>
    appendFileSync(
      path.join(LOGS, 'agents.jsonl'),
      `${JSON.stringify({ t: new Date().toISOString(), agent: 'claude', kind: 'action', text })}\n`,
    );
  // What each screen shows, for its pane's label (site/viewer.html reads feeds/viewer.json).
  const { devices } = await import('@playwright/test');
  const slug = (d) =>
    d
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  const label = (project) => {
    const device = Object.keys(devices).find((d) => `mobile-${slug(d)}` === project);
    const d = device
      ? devices[device]
      : { defaultBrowserType: project.replace(/^web-/, ''), viewport: { width: 1280, height: 720 } };
    const engine =
      { chromium: 'Chromium', webkit: 'WebKit', firefox: 'Firefox' }[d.defaultBrowserType] ??
      d.defaultBrowserType;
    return `${device ?? 'Desktop'} · ${engine} · ${d.viewport.width}×${d.viewport.height}`;
  };
  const showing = {};
  const publish = () => writeFileSync(path.join(LOGS, 'viewer.json'), JSON.stringify(showing));
  let failed = false;
  // Both screens run browsers, so the whole run holds the browser lane: no emulator or simulator
  // runs beside it (scripts/lanes.mjs).
  await acquire('browser', process.pid, 'control-room test (viewer)');
  // One project at a time, so each pane always names the one device it is showing.
  for (const [screen, port, projects] of [
    ['browser', 3001, pick('web-')],
    ['mobile', 3002, pick('mobile-')],
  ])
    for (const project of projects) {
      const name = project.slice('--project='.length);
      showing[screen] = { device: label(name), project: name, since: new Date().toISOString() };
      publish();
      say(`${screen} pane: ${showing[screen].device} (${name}) running headed in the viewer`);
      const r = spawnSync(
        nodeBin,
        packageArgs('@playwright/test', 'playwright', ['test', project, '--headed', '--workers=1', ...argv]),
        {
          cwd: root,
          stdio: 'inherit',
          env: {
            ...process.env,
            PW_TEST_CONNECT_WS_ENDPOINT: `ws://127.0.0.1:${port}/`,
            // Slow enough to follow (ms per action); KEYSTONE_WATCH=0 runs at full speed.
            KEYSTONE_WATCH: process.env.KEYSTONE_WATCH ?? '400',
            PW_TEST_CONNECT_EXPOSE_NETWORK: '<loopback>',
          },
        },
      );
      // A failing test is a finding, not a fault of the run: the report gives expected and actual.
      say(
        `${screen} pane: ${name} ${r.status === 0 ? 'all passed' : 'finished with failing tests: each is a finding with expected and actual in the report'}`,
      );
      failed ||= r.status !== 0;
      delete showing[screen];
      publish();
    }
  release('browser');
  process.exit(failed ? 1 : 0);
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
