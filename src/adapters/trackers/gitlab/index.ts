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
  iid: number;
  title: string;
  state: string;
  web_url: string;
  description?: string | null;
  labels: string[];
  issue_type?: string;
  updated_at: string;
  milestone?: { title: string } | null;
  epic?: { iid?: number } | null;
}

const NAME = 'gitlab-issues';

/**
 * GitLab issues (#488), gitlab.com or self-managed: reads issues (issue type and labels name the
 * type; the epic as parent), files defects once per fingerprint and comments on them. Options:
 * project (path or id), url, label, tokenSecret (default GITLAB_TOKEN; api scope).
 */
export const gitlabIssues = defineAdapter({
  name: NAME,
  kind: 'tracker',
  version: '1.1.0',
  status: 'experimental',
  description: 'GitLab issues (gitlab.com or self-managed): reads tickets; files and comments on defects.',
  create: ({ options, secrets }) => {
    const project = encodeURIComponent(need(options, 'project', NAME));
    const api = `${base(String(options.url ?? 'https://gitlab.com'))}/api/v4/projects/${project}`;
    const label = String(options.label ?? DEFECT_LABEL);
    const gl = async <T>(method: string, route: string, body?: unknown) =>
      call<T>('GitLab', `${api}${route}`, {
        method,
        body,
        headers: {
          'private-token': await secret(secrets, String(options.tokenSecret ?? 'GITLAB_TOKEN'), 'GitLab'),
        },
      });
    const toTicket = (i: Issue): Ticket => ({
      key: `#${i.iid}`,
      type: ticketType(...i.labels, i.issue_type === 'issue' ? undefined : i.issue_type),
      title: i.title,
      status: i.state,
      open: i.state === 'opened',
      url: i.web_url,
      labels: i.labels,
      ...(i.epic?.iid ? { parent: `&${i.epic.iid}` } : {}),
      updatedAt: i.updated_at,
      ...(i.description ? { description: i.description } : {}),
      ...(i.milestone ? { sprint: i.milestone.title } : {}),
    });
    return {
      async tickets(q = {}) {
        const params = new URLSearchParams({
          scope: 'all',
          order_by: 'updated_at',
          sort: 'desc',
          per_page: String(limitOf(q.limit)),
        });
        if (q.since) params.set('updated_after', q.since.toISOString());
        const issues = await gl<Issue[]>('GET', `/issues?${params}`);
        return issues.map(toTicket).filter((t) => wanted(t, q.types));
      },
      async fileDefect(draft) {
        checkDraft(draft);
        const open = await gl<Issue[]>(
          'GET',
          `/issues?state=opened&labels=${encodeURIComponent(label)}&per_page=100`,
        );
        const found = open.find((i) => hasMarker(i.description, draft.fingerprint));
        if (found) return { ...toTicket(found), created: false };
        const made = await gl<Issue>('POST', '/issues', {
          title: draft.title,
          description: defectBody(draft),
          labels: [label, ...(draft.labels ?? [])].join(','),
        });
        return { ...toTicket(made), created: true };
      },
      async comment(key, text) {
        await gl('POST', `/issues/${key.replace(/^#/, '')}/notes`, { body: text });
      },
    };
  },
});
