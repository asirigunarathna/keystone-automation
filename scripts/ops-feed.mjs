#!/usr/bin/env node
/**
 * Operations feed for the control room (#640): CI/CD on this Mac's runners versus GitHub's cloud,
 * open pull requests and their checks, the container stack, the local model server, memory and lanes,
 * and the last day's alerts — one JSON file the Operations pane reads (~/.keystone/logs/ops.json).
 *
 *   node scripts/ops-feed.mjs once          one snapshot
 *   node scripts/ops-feed.mjs loop [secs]   a snapshot every 120 s (control-room up starts it)
 *
 * GitHub over REST only (the GraphQL quota is shared with the owner); finished runs and settled
 * checks are cached, so a quiet loop costs a handful of calls.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { held, freeGB } from './lanes.mjs';
import { tool } from './lib/bin.mjs';

const LOGS = path.join(os.homedir(), '.keystone/logs');
const REPOS = ['asirigunarathna/keystone-automation', 'asirigunarathna/keystone-ai-dlc-demo'];
const NTFY = 'http://127.0.0.1:6902/keystone';
const OLLAMA = 'http://127.0.0.1:11434';

const api = (url) =>
  JSON.parse(execFileSync(tool('gh'), ['api', url], { encoding: 'utf8', maxBuffer: 32e6 }));
const jobsCache = new Map();
const checksCache = new Map();

/** Where a run's jobs ran: on this Mac (self-hosted) or on GitHub's cloud, cached once the run ends. */
function placement(repo, run) {
  if (jobsCache.has(run.id)) return jobsCache.get(run.id);
  const jobs = api(`repos/${repo}/actions/runs/${run.id}/jobs?per_page=50`).jobs ?? [];
  const where = jobs.length
    ? jobs.every((j) => j.labels.includes('self-hosted'))
      ? 'local'
      : jobs.some((j) => j.labels.includes('self-hosted'))
        ? 'mixed'
        : 'cloud'
    : 'waiting';
  const out = { where, runners: [...new Set(jobs.map((j) => j.runner_name).filter(Boolean))] };
  if (run.status === 'completed') jobsCache.set(run.id, out);
  return out;
}

function checks(repo, sha) {
  if (checksCache.has(sha)) return checksCache.get(sha);
  const runs = api(`repos/${repo}/commits/${sha}/check-runs?per_page=100`).check_runs ?? [];
  const count = (f) => runs.filter(f).length;
  const out = {
    passed: count((c) => ['success', 'skipped', 'neutral'].includes(c.conclusion)),
    failed: runs
      .filter((c) => ['failure', 'timed_out', 'cancelled', 'action_required'].includes(c.conclusion))
      .map((c) => c.name),
    pending: count((c) => c.status !== 'completed'),
  };
  if (!out.pending) checksCache.set(sha, out);
  return out;
}

function ci() {
  return REPOS.map((repo) => {
    try {
      const runners = (api(`repos/${repo}/actions/runners`).runners ?? []).map((r) => ({
        name: r.name,
        status: r.status,
        busy: r.busy,
      }));
      const runs = (api(`repos/${repo}/actions/runs?per_page=12`).workflow_runs ?? []).map((r) => ({
        id: r.id,
        workflow: r.name,
        branch: r.head_branch,
        event: r.event,
        status: r.status,
        conclusion: r.conclusion,
        started: r.run_started_at,
        updated: r.updated_at,
        url: r.html_url,
        ...placement(repo, r),
      }));
      const prs = api(`repos/${repo}/pulls?state=open&per_page=30`).map((p) => ({
        number: p.number,
        title: p.title,
        branch: p.head.ref,
        url: p.html_url,
        draft: p.draft,
        checks: checks(repo, p.head.sha),
      }));
      return { repo, runners, runs, prs };
    } catch (e) {
      return { repo, error: String(e.message).split('\n')[0] };
    }
  });
}

function stack() {
  const ps = spawnSync(tool('docker'), ['ps', '-a', '--format', '{{json .}}'], { encoding: 'utf8' });
  if (ps.status !== 0) return { error: 'container engine not answering' };
  const stats = spawnSync(tool('docker'), ['stats', '--no-stream', '--format', '{{json .}}'], {
    encoding: 'utf8',
  });
  const mem = Object.fromEntries(
    (stats.stdout ?? '')
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l))
      .map((s) => [s.Name, { mem: s.MemUsage.split(' / ')[0], cpu: s.CPUPerc }]),
  );
  const containers = ps.stdout
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l))
    .map((c) => ({
      name: c.Names,
      image: c.Image.split('@')[0],
      state: c.State,
      status: c.Status,
      health: c.Status.match(/\((healthy|unhealthy|health: starting)\)/)?.[1] ?? null,
      group: c.Labels.includes('com.docker.compose.project=')
        ? c.Labels.match(/com\.docker\.compose\.project=([^,]+)/)[1]
        : c.Labels.includes('keystone.runner=1')
          ? 'runners'
          : 'other',
      ...mem[c.Names],
    }));
  return { containers };
}

async function model() {
  try {
    const [tags, ps] = await Promise.all(
      ['tags', 'ps'].map((p) =>
        fetch(`${OLLAMA}/api/${p}`, { signal: AbortSignal.timeout(3000) }).then((r) => r.json()),
      ),
    );
    return { up: true, installed: tags.models?.length ?? 0, loaded: (ps.models ?? []).map((m) => m.name) };
  } catch {
    return { up: false };
  }
}

async function alerts() {
  try {
    const text = await (
      await fetch(`${NTFY}/json?poll=1&since=24h`, { signal: AbortSignal.timeout(3000) })
    ).text();
    return text
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l))
      .filter((m) => m.event === 'message')
      .map((m) => ({ time: m.time, title: m.title ?? '', message: m.message, priority: m.priority ?? 3 }))
      .reverse();
  } catch {
    return null;
  }
}

export async function snapshot() {
  const [m, a] = await Promise.all([model(), alerts()]);
  return {
    at: new Date().toISOString(),
    ci: ci(),
    stack: stack(),
    model: m,
    memory: { freeGB: freeGB(), totalGB: Math.round(os.totalmem() / 2 ** 30) },
    lanes: held(),
    alerts: a,
  };
}

async function write() {
  mkdirSync(LOGS, { recursive: true });
  const s = await snapshot();
  writeFileSync(path.join(LOGS, 'ops.json'), JSON.stringify(s));
  return s;
}

const [command = 'once', every = '120'] = process.argv.slice(2);
if (import.meta.url === `file://${process.argv[1]}`) {
  if (command === 'loop') {
    // One pass now, then one every interval, until control-room down (SIGTERM) or Ctrl-C; a pass in
    // progress finishes first, then nothing more is scheduled and the process ends.
    let stopped = false;
    let timer;
    let n = 0;
    const pass = async () => {
      await write().catch((e) => console.error(`ops feed: ${e.message}`));
      // The board pane's feed every 15th pass (30 min): one item-list call on the shared quota.
      if (n++ % 15 === 0)
        spawnSync(
          process.execPath,
          [path.join(import.meta.dirname, 'board.mjs'), 'feed', path.join(LOGS, 'board.json')],
          {
            stdio: 'ignore',
          },
        );
      if (!stopped) timer = setTimeout(pass, Math.max(60, Number(every)) * 1000);
    };
    for (const signal of ['SIGTERM', 'SIGINT'])
      process.on(signal, () => {
        stopped = true;
        clearTimeout(timer);
      });
    await pass();
  } else {
    const s = await write();
    console.log(
      `ops feed: ${s.ci.map((c) => `${c.repo.split('/')[1]} ${c.runs?.length ?? 'error'} runs`).join(', ')}, ${s.stack.containers?.length ?? 0} containers → ${path.join(LOGS, 'ops.json')}`,
    );
  }
}
