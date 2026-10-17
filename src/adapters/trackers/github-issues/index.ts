import { defineAdapter, type Ticket } from '@core';
import {
  base,
  call,
  checkDraft,
  DEFECT_LABEL,
  defectBody,
  limitOf,
  hasMarker,
  need,
  secret,
  ticketType,
  wanted,
} from '../shared';

interface Issue {
  number: number;
  title: string;
  state: string;
  html_url: string;
  body?: string | null;
  labels: ({ name?: string } | string)[];
  updated_at: string;
  milestone?: { title: string } | null;
  type?: { name?: string } | null;
  pull_request?: unknown;
}

const NAME = 'github-issues';

/**
 * GitHub Issues (#488): reads issues as epics, stories, tasks or bugs (issue types, else labels),
 * files defects once per fingerprint and comments on them. Options: repo (owner/name), url (GitHub
 * Enterprise API), label, tokenSecret (default GITHUB_TOKEN; issues read and write only).
 */
export const githubIssues = defineAdapter({
  name: NAME,
  kind: 'tracker',
  version: '1.1.0',
  status: 'experimental',
  description:
    'GitHub Issues: reads issues as epics, stories, tasks and bugs; files and comments on defects.',
  create: ({ options, secrets }) => {
    const repo = need(options, 'repo', NAME);
    const api = base(String(options.url ?? 'https://api.github.com'));
    const label = String(options.label ?? DEFECT_LABEL);
    const gh = async <T>(method: string, route: string, body?: unknown) =>
      call<T>('GitHub', `${api}${route}`, {
        method,
        body,
        headers: {
          authorization: `Bearer ${await secret(secrets, String(options.tokenSecret ?? 'GITHUB_TOKEN'), 'GitHub')}`,
          'x-github-api-version': '2022-11-28',
        },
      });
    const toTicket = (i: Issue): Ticket => {
      const labels = i.labels.map((l) => (typeof l === 'string' ? l : (l.name ?? ''))).filter(Boolean);
      return {
        key: `#${i.number}`,
        type: ticketType(i.type?.name, ...labels),
        title: i.title,
        status: i.state,
        open: i.state === 'open',
        url: i.html_url,
        labels,
        updatedAt: i.updated_at,
        ...(i.body ? { description: i.body } : {}),
        ...(i.milestone ? { sprint: i.milestone.title } : {}),
      };
    };
    return {
      async tickets(q = {}) {
        const params = new URLSearchParams({
          state: 'all',
          sort: 'updated',
          direction: 'desc',
          per_page: String(limitOf(q.limit)),
        });
        if (q.since) params.set('since', q.since.toISOString());
        const issues = await gh<Issue[]>('GET', `/repos/${repo}/issues?${params}`);
        return issues
          .filter((i) => !i.pull_request)
          .map(toTicket)
          .filter((t) => wanted(t, q.types));
      },
      async fileDefect(draft) {
        checkDraft(draft);
        const open = await gh<Issue[]>(
          'GET',
          `/repos/${repo}/issues?state=open&labels=${encodeURIComponent(label)}&per_page=100`,
        );
        const found = open.find((i) => hasMarker(i.body, draft.fingerprint));
        if (found) return { ...toTicket(found), created: false };
        const made = await gh<Issue>('POST', `/repos/${repo}/issues`, {
          title: draft.title,
          body: defectBody(draft),
          labels: [label, ...(draft.labels ?? [])],
        });
        return { ...toTicket(made), created: true };
      },
      async comment(key, text) {
        await gh('POST', `/repos/${repo}/issues/${key.replace(/^#/, '')}/comments`, { body: text });
      },
    };
  },
});
