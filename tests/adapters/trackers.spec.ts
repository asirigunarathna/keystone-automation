import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';
import type { AdapterContext, Tracker } from '../../src/core';
import {
  azureBoards,
  giteaIssues,
  githubIssues,
  gitlabIssues,
  jira,
  linear,
  redmine,
} from '../../src/adapters';
import { ticketType } from '../../src/adapters/trackers/shared';

/**
 * Tracker adapters (#488) against local stand-ins that answer like each tool's API: tickets are
 * read and typed, a defect is filed once per fingerprint, comments land on the right ticket.
 */
interface Seen {
  method: string;
  url: string;
  headers: http.IncomingHttpHeaders;
  body: unknown;
}

/** Routes "METHOD /path" (prefix with *) to a reply; a function reply sees the request. */
async function standIn(routes: Record<string, unknown | ((s: Seen) => unknown)>) {
  const seen: Seen[] = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => (raw += d));
    req.on('end', () => {
      const s = {
        method: req.method!,
        url: req.url!,
        headers: req.headers,
        body: raw ? JSON.parse(raw) : undefined,
      };
      seen.push(s);
      const key = `${req.method} ${req.url!.split('?')[0]}`;
      const route = Object.keys(routes).find(
        (r) => r === key || (r.endsWith('*') && key.startsWith(r.slice(0, -1))),
      );
      const reply = route ? routes[route] : { message: `no route ${key}` };
      res.writeHead(route ? 200 : 404, { 'content-type': 'application/json' });
      res.end(JSON.stringify(typeof reply === 'function' ? (reply as (s: Seen) => unknown)(s) : reply));
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { url, seen, close: () => new Promise<void>((r) => server.close(() => r())) };
}

const tracker = (
  a: { create: (c: AdapterContext) => unknown },
  options: Record<string, unknown>,
  secrets: Record<string, string>,
) =>
  a.create({
    options,
    secrets: { get: (k: string) => secrets[k] },
    log: { info: () => {}, warn: () => {}, error: () => {}, debug: () => {} },
  } as unknown as AdapterContext) as Tracker;

const DRAFT = {
  title: 'Checkout total ignores the voucher',
  body: 'Step: apply voucher\nExpected: Total 90\nActual: Total 100',
  fingerprint: 'checkout-voucher-total',
};

test('type names from every tracker map to epic, story, task, bug or other', () => {
  expect(
    ['Epic', 'User Story', 'Feature', 'Task', 'Sub-task', 'Bug', 'Incident', 'Spike'].map((n) =>
      ticketType(n),
    ),
  ).toEqual(['epic', 'story', 'story', 'task', 'task', 'bug', 'bug', 'other']);
  expect(ticketType(undefined, 'priority:high', 'keystone-defect')).toBe('bug');
});

test('GitHub Issues: reads issues without pull requests, files once per fingerprint, comments', async () => {
  const existing = {
    number: 7,
    title: 'old',
    state: 'open',
    html_url: 'https://gh/7',
    labels: [{ name: 'keystone-defect' }],
    updated_at: '2026-10-10T00:00:00Z',
    body: 'x\n\nkeystone-defect: other-defect-1',
  };
  const tool = await standIn({
    'GET /repos/acme/forge/issues': (s: Seen) =>
      s.url.includes('labels=keystone-defect')
        ? [existing]
        : [
            {
              number: 1,
              title: 'Checkout epic',
              state: 'open',
              html_url: 'https://gh/1',
              labels: [],
              type: { name: 'Epic' },
              updated_at: '2026-10-11T00:00:00Z',
            },
            {
              number: 2,
              title: 'Pay by card',
              state: 'closed',
              html_url: 'https://gh/2',
              labels: ['story'],
              updated_at: '2026-10-10T00:00:00Z',
            },
            {
              number: 3,
              title: 'a PR',
              state: 'open',
              html_url: 'https://gh/3',
              labels: [],
              pull_request: {},
              updated_at: '2026-10-10T00:00:00Z',
            },
          ],
    'POST /repos/acme/forge/issues': (s: Seen) => ({
      number: 8,
      title: DRAFT.title,
      state: 'open',
      html_url: 'https://gh/8',
      labels: (s.body as { labels: string[] }).labels.map((name) => ({ name })),
      updated_at: '2026-10-11T00:00:00Z',
      body: (s.body as { body: string }).body,
    }),
    'POST /repos/acme/forge/issues/8/comments': {},
  });
  try {
    const gh = tracker(githubIssues, { repo: 'acme/forge', url: tool.url }, { GITHUB_TOKEN: 't0k' });
    const tickets = await gh.tickets({ since: new Date('2026-10-01T00:00:00Z'), limit: 10 });
    expect(tickets.map((t) => [t.key, t.type, t.open])).toEqual([
      ['#1', 'epic', true],
      ['#2', 'story', false],
    ]);
    expect(tool.seen[0]!.url).toContain('since=2026-10-01T00%3A00%3A00.000Z');
    expect(tool.seen[0]!.headers.authorization).toBe('Bearer t0k');
    expect((await gh.tickets({ types: ['epic'] })).map((t) => t.key)).toEqual(['#1']);
    const filed = await gh.fileDefect(DRAFT);
    expect(filed).toMatchObject({ key: '#8', type: 'bug', created: true });
    const created = tool.seen.find((s) => s.method === 'POST')!.body as { body: string; labels: string[] };
    expect(created.body).toContain('keystone-defect: checkout-voucher-total');
    expect(created.labels).toEqual(['keystone-defect']);
    await gh.comment('#8', 'Re-verified: still failing');
    expect(tool.seen.at(-1)).toMatchObject({
      url: '/repos/acme/forge/issues/8/comments',
      body: { body: 'Re-verified: still failing' },
    });
    // The same defect again returns the open ticket instead of filing a duplicate.
    existing.body = `x\n\nkeystone-defect: ${DRAFT.fingerprint}`;
    expect(await gh.fileDefect(DRAFT)).toMatchObject({ key: '#7', created: false });
    await expect(gh.fileDefect({ ...DRAFT, fingerprint: 'Bad Print' })).rejects.toThrow('must be 8–64');
  } finally {
    await tool.close();
  }
});

test('GitLab, Gitea and Redmine (open source) read, file and comment through their APIs', async () => {
  const tool = await standIn({
    'GET /api/v4/projects/acme%2Fforge/issues': [
      {
        iid: 4,
        title: 'Login story',
        state: 'opened',
        web_url: 'https://gl/4',
        labels: ['story'],
        issue_type: 'issue',
        updated_at: '2026-10-11T00:00:00Z',
        epic: { iid: 2 },
      },
    ],
    'POST /api/v4/projects/acme%2Fforge/issues': {
      iid: 5,
      title: DRAFT.title,
      state: 'opened',
      web_url: 'https://gl/5',
      labels: ['keystone-defect'],
      updated_at: '2026-10-11T00:00:00Z',
    },
    'POST /api/v4/projects/acme%2Fforge/issues/5/notes': {},
    'GET /api/v1/repos/acme/forge/issues': [],
    'GET /api/v1/repos/acme/forge/labels': [{ id: 11, name: 'bug' }],
    'POST /api/v1/repos/acme/forge/labels': { id: 12 },
    'POST /api/v1/repos/acme/forge/issues': {
      number: 9,
      title: DRAFT.title,
      state: 'open',
      html_url: 'https://gt/9',
      labels: [{ id: 12, name: 'keystone-defect' }],
      updated_at: '2026-10-11T00:00:00Z',
    },
    'GET /issues.json': {
      issues: [
        {
          id: 31,
          subject: 'Export to CSV',
          status: { name: 'Closed', is_closed: true },
          tracker: { name: 'Feature' },
          parent: { id: 30 },
          updated_on: '2026-10-11T00:00:00Z',
        },
      ],
    },
    'POST /issues.json': {
      issue: {
        id: 32,
        subject: DRAFT.title,
        status: { name: 'New' },
        tracker: { name: 'Bug' },
        updated_on: '2026-10-11T00:00:00Z',
      },
    },
    'PUT /issues/32.json': {},
  });
  try {
    const gl = tracker(gitlabIssues, { project: 'acme/forge', url: tool.url }, { GITLAB_TOKEN: 'glt' });
    expect(await gl.tickets()).toEqual([
      expect.objectContaining({ key: '#4', type: 'story', parent: '&2', open: true }),
    ]);
    expect(await gl.fileDefect(DRAFT)).toMatchObject({ key: '#5', created: true });
    await gl.comment('#5', 'evidence');
    expect(tool.seen.find((s) => s.url.startsWith('/api/v4'))!.headers['private-token']).toBe('glt');

    const gt = tracker(giteaIssues, { repo: 'acme/forge', url: tool.url }, { GITEA_TOKEN: 'gtt' });
    expect(await gt.fileDefect(DRAFT)).toMatchObject({ key: '#9', created: true });
    const giteaCreate = tool.seen.find(
      (s) => s.method === 'POST' && s.url === '/api/v1/repos/acme/forge/issues',
    )!;
    expect(giteaCreate.body).toMatchObject({ labels: [12] }); // the defect label is created once, then used by id
    expect(giteaCreate.headers.authorization).toBe('token gtt');

    const rm = tracker(
      redmine,
      { url: tool.url, project: 'forge', bugTrackerId: 1 },
      { REDMINE_API_KEY: 'rmk' },
    );
    expect(await rm.tickets()).toEqual([
      expect.objectContaining({ key: '31', type: 'story', open: false, parent: '30' }),
    ]);
    expect(await rm.fileDefect(DRAFT)).toMatchObject({ key: '32', created: true });
    expect(tool.seen.find((s) => s.method === 'POST' && s.url === '/issues.json')!.body).toMatchObject({
      issue: { project_id: 'forge', tracker_id: 1, subject: DRAFT.title },
    });
    await rm.comment('32', 'still failing');
    expect(tool.seen.at(-1)).toMatchObject({ method: 'PUT', body: { issue: { notes: 'still failing' } } });
  } finally {
    await tool.close();
  }
});

test('Jira, Azure Boards and Linear read typed tickets with parents and file defects', async () => {
  const tool = await standIn({
    'POST /rest/api/3/search/jql': (s: Seen) =>
      (s.body as { jql: string }).jql.includes('labels')
        ? { issues: [] }
        : {
            issues: [
              {
                key: 'ACME-2',
                fields: {
                  summary: 'Pay by card',
                  status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
                  issuetype: { name: 'Story' },
                  labels: [],
                  parent: { key: 'ACME-1' },
                  updated: '2026-10-11',
                },
              },
            ],
          },
    'POST /rest/api/3/issue': { key: 'ACME-9' },
    'POST /rest/api/3/issue/ACME-9/comment': {},
    'POST /acme/Forge/_apis/wit/wiql': { workItems: [{ id: 101 }] },
    'GET /acme/Forge/_apis/wit/workitems': {
      value: [
        {
          id: 101,
          fields: {
            'System.Title': 'Checkout',
            'System.State': 'Active',
            'System.WorkItemType': 'Epic',
            'System.Tags': 'web; checkout',
          },
        },
      ],
    },
    'POST /acme/Forge/_apis/wit/workitems/$Bug': {
      id: 102,
      fields: {
        'System.Title': DRAFT.title,
        'System.State': 'New',
        'System.WorkItemType': 'Bug',
        'System.Tags': 'keystone-defect',
      },
    },
    'POST /graphql': (s: Seen) => {
      const q = (s.body as { query: string }).query;
      if (q.includes('issueCreate'))
        return {
          data: {
            issueCreate: {
              issue: {
                identifier: 'ENG-9',
                title: DRAFT.title,
                url: 'https://linear/ENG-9',
                updatedAt: '2026-10-11',
                state: { name: 'Todo', type: 'unstarted' },
                labels: { nodes: [{ name: 'keystone-defect' }] },
              },
            },
          },
        };
      if (q.includes('teams('))
        return {
          data: { teams: { nodes: [{ id: 'team-1' }] }, issueLabels: { nodes: [{ id: 'label-1' }] } },
        };
      return {
        data: {
          issues: {
            nodes: [
              {
                identifier: 'ENG-3',
                title: 'Sub task',
                url: 'https://linear/ENG-3',
                updatedAt: '2026-10-11',
                state: { name: 'Done', type: 'completed' },
                labels: { nodes: [{ name: 'Task' }] },
                parent: { identifier: 'ENG-1' },
              },
            ],
          },
        },
      };
    },
  });
  try {
    const jr = tracker(
      jira,
      { url: tool.url, project: 'ACME' },
      { JIRA_EMAIL: 'qa@acme.test', JIRA_API_TOKEN: 'jt' },
    );
    expect(await jr.tickets({ since: new Date('2026-10-01T08:30:00Z') })).toEqual([
      expect.objectContaining({ key: 'ACME-2', type: 'story', parent: 'ACME-1', open: true }),
    ]);
    expect((tool.seen[0]!.body as { jql: string }).jql).toBe(
      'project = "ACME" AND updated >= "2026-10-01 08:30" ORDER BY updated DESC',
    );
    expect(await jr.fileDefect(DRAFT)).toMatchObject({ key: 'ACME-9', type: 'bug', created: true });
    const jiraIssue = tool.seen.find((s) => s.url === '/rest/api/3/issue')!.body as {
      fields: Record<string, unknown>;
    };
    expect(jiraIssue.fields).toMatchObject({
      project: { key: 'ACME' },
      issuetype: { name: 'Bug' },
      labels: ['keystone-defect'],
    });
    expect(JSON.stringify(jiraIssue.fields.description)).toContain('keystone-defect: checkout-voucher-total');

    const az = tracker(
      azureBoards,
      { org: `${tool.url}/acme`, project: 'Forge' },
      { AZURE_DEVOPS_PAT: 'pat' },
    );
    expect(await az.tickets()).toEqual([
      expect.objectContaining({ key: '101', type: 'epic', labels: ['web', 'checkout'] }),
    ]);
    // No open defect carries the fingerprint, so a Bug work item is created from a JSON patch.
    expect(await az.fileDefect(DRAFT)).toMatchObject({ key: '102', type: 'bug', created: true });
    const patch = tool.seen.find((s) => s.url.includes('$Bug'))!;
    expect(patch.headers['content-type']).toBe('application/json-patch+json');
    expect(JSON.stringify(patch.body)).toContain('keystone-defect: checkout-voucher-total');

    const ln = tracker(linear, { team: 'ENG', url: tool.url }, { LINEAR_API_KEY: 'lin' });
    expect(await ln.tickets()).toEqual([
      expect.objectContaining({ key: 'ENG-3', type: 'task', open: false, parent: 'ENG-1' }),
    ]);
    expect(await ln.fileDefect(DRAFT)).toMatchObject({ key: 'ENG-9', created: true });
  } finally {
    await tool.close();
  }
});

test('a tracker without its credential says which secret it needs', async () => {
  await expect(
    tracker(jira, { url: 'https://acme.atlassian.net', project: 'ACME' }, {}).tickets(),
  ).rejects.toThrow('Jira needs the secret JIRA_EMAIL');
  expect(() => tracker(githubIssues, {}, {})).toThrow('github-issues needs options.repo');
});

test('a fingerprint matches only its own line: acme-1 never takes the ticket of acme-10', async () => {
  const ten = {
    number: 10,
    title: 'ACME-10',
    state: 'open',
    html_url: 'https://gh/10',
    labels: [{ name: 'keystone-defect' }],
    updated_at: '2026-10-11T00:00:00Z',
    body: 'x\n\nkeystone-defect: keystone-acme-10',
  };
  const tool = await standIn({
    'GET /repos/acme/forge/issues': [ten],
    'POST /repos/acme/forge/issues': {
      number: 11,
      title: 'ACME-1',
      state: 'open',
      html_url: 'https://gh/11',
      labels: [],
      updated_at: '2026-10-11T00:00:00Z',
    },
  });
  try {
    const gh = tracker(githubIssues, { repo: 'acme/forge', url: tool.url }, { GITHUB_TOKEN: 't' });
    expect(await gh.fileDefect({ ...DRAFT, fingerprint: 'keystone-acme-1' })).toMatchObject({
      key: '#11',
      created: true,
    });
    expect(await gh.fileDefect({ ...DRAFT, fingerprint: 'keystone-acme-10' })).toMatchObject({
      key: '#10',
      created: false,
    });
  } finally {
    await tool.close();
  }
});
