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
  body?: string;
  labels?: { id: number; name: string }[];
  milestone?: { title: string } | null;
  updated_at: string;
}

const NAME = 'gitea-issues';

/**
 * Gitea and Forgejo issues (#488), open source and self-hosted: reads issues (labels name the type),
 * files defects once per fingerprint and comments on them. Options: url (the instance), repo
 * (owner/name), label, tokenSecret (default GITEA_TOKEN).
 */
export const giteaIssues = defineAdapter({
  name: NAME,
  kind: 'tracker',
  version: '1.1.0',
  status: 'experimental',
  description:
    'Gitea and Forgejo issues (self-hosted, open source): reads tickets; files and comments on defects.',
  create: ({ options, secrets }) => {
    const repo = need(options, 'repo', NAME);
    const api = `${base(need(options, 'url', NAME))}/api/v1`;
    const label = String(options.label ?? DEFECT_LABEL);
    const gt = async <T>(method: string, route: string, body?: unknown) =>
      call<T>('Gitea', `${api}${route}`, {
        method,
        body,
        headers: {
          authorization: `token ${await secret(secrets, String(options.tokenSecret ?? 'GITEA_TOKEN'), 'Gitea')}`,
        },
      });
    const toTicket = (i: Issue): Ticket => {
      const labels = (i.labels ?? []).map((l) => l.name);
      return {
        key: `#${i.number}`,
        type: ticketType(...labels),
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
    // Gitea takes label ids when filing; the defect label is created once if the repo lacks it.
    const labelIds = async (names: string[]) => {
      const existing = await gt<{ id: number; name: string }[]>('GET', `/repos/${repo}/labels?limit=100`);
      const ids: number[] = [];
      for (const name of names) {
        const hit = existing.find((l) => l.name === name);
        if (hit) ids.push(hit.id);
        else if (name === label)
          ids.push(
            (await gt<{ id: number }>('POST', `/repos/${repo}/labels`, { name, color: '#d73a4a' })).id,
          );
      }
      return ids;
    };
    return {
      async tickets(q = {}) {
        const params = new URLSearchParams({ type: 'issues', state: 'all', limit: String(limitOf(q.limit)) });
        if (q.since) params.set('since', q.since.toISOString());
        const issues = await gt<Issue[]>('GET', `/repos/${repo}/issues?${params}`);
        return issues.map(toTicket).filter((t) => wanted(t, q.types));
      },
      async fileDefect(draft) {
        checkDraft(draft);
        const open = await gt<Issue[]>(
          'GET',
          `/repos/${repo}/issues?type=issues&state=open&labels=${encodeURIComponent(label)}&limit=100`,
        );
        const found = open.find((i) => hasMarker(i.body, draft.fingerprint));
        if (found) return { ...toTicket(found), created: false };
        const made = await gt<Issue>('POST', `/repos/${repo}/issues`, {
          title: draft.title,
          body: defectBody(draft),
          labels: await labelIds([label, ...(draft.labels ?? [])]),
        });
        return { ...toTicket(made), created: true };
      },
      async comment(key, text) {
        await gt('POST', `/repos/${repo}/issues/${key.replace(/^#/, '')}/comments`, { body: text });
      },
    };
  },
});
