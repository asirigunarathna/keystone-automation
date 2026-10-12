import { defineAdapter, type Ticket } from '@core';
import {
  base,
  call,
  checkDraft,
  defectBody,
  limitOf,
  hasMarker,
  marker,
  need,
  secret,
  ticketType,
  wanted,
} from '../shared';

interface Issue {
  id: number;
  subject: string;
  description?: string;
  status: { name: string; is_closed?: boolean };
  tracker: { name: string };
  parent?: { id: number };
  updated_on: string;
}

const NAME = 'redmine';
const CLOSED = /^(closed|rejected|resolved|done)$/i;

/**
 * Redmine (#488), open source and self-hosted: reads issues (the tracker names the type), files
 * defects once per fingerprint and adds notes. Options: url, project (identifier), bugTrackerId
 * (the Bug tracker's id), keySecret (default REDMINE_API_KEY).
 */
export const redmine = defineAdapter({
  name: NAME,
  kind: 'tracker',
  version: '1.0.0',
  status: 'experimental',
  description: 'Redmine (self-hosted, open source): reads issues by tracker; files defects and adds notes.',
  create: ({ options, secrets }) => {
    const api = base(need(options, 'url', NAME));
    const project = need(options, 'project', NAME);
    const rm = async <T>(method: string, route: string, body?: unknown) =>
      call<T>('Redmine', `${api}${route}`, {
        method,
        body,
        headers: {
          'x-redmine-api-key': await secret(
            secrets,
            String(options.keySecret ?? 'REDMINE_API_KEY'),
            'Redmine',
          ),
        },
      });
    const toTicket = (i: Issue): Ticket => ({
      key: String(i.id),
      type: ticketType(i.tracker.name),
      title: i.subject,
      status: i.status.name,
      open: i.status.is_closed === undefined ? !CLOSED.test(i.status.name) : !i.status.is_closed,
      url: `${api}/issues/${i.id}`,
      labels: [i.tracker.name],
      ...(i.parent ? { parent: String(i.parent.id) } : {}),
      updatedAt: i.updated_on,
      ...(i.description ? { description: i.description } : {}),
    });
    return {
      async tickets(q = {}) {
        const params = new URLSearchParams({
          project_id: project,
          status_id: '*',
          sort: 'updated_on:desc',
          limit: String(limitOf(q.limit)),
        });
        if (q.since) params.set('updated_on', `>=${q.since.toISOString().slice(0, 19)}Z`);
        const { issues } = await rm<{ issues: Issue[] }>('GET', `/issues.json?${params}`);
        return issues.map(toTicket).filter((t) => wanted(t, q.types));
      },
      async fileDefect(draft) {
        checkDraft(draft);
        const params = new URLSearchParams({ project_id: project, status_id: 'open', limit: '100' });
        params.append('f[]', 'description');
        params.set('op[description]', '~');
        params.append('v[description][]', marker(draft.fingerprint));
        const { issues } = await rm<{ issues: Issue[] }>('GET', `/issues.json?${params}`);
        const found = issues.find((i) => hasMarker(i.description, draft.fingerprint));
        if (found) return { ...toTicket(found), created: false };
        const { issue } = await rm<{ issue: Issue }>('POST', '/issues.json', {
          issue: {
            project_id: project,
            subject: draft.title,
            description: defectBody(draft),
            ...(options.bugTrackerId ? { tracker_id: Number(options.bugTrackerId) } : {}),
          },
        });
        return { ...toTicket(issue), created: true };
      },
      async comment(key, text) {
        await rm('PUT', `/issues/${encodeURIComponent(key)}.json`, { issue: { notes: text } });
      },
    };
  },
});
