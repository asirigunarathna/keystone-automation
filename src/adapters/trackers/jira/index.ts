import { Buffer } from 'node:buffer';
import { defineAdapter, type Ticket } from '@core';
import {
  base,
  call,
  checkDraft,
  DEFECT_LABEL,
  defectBody,
  limitOf,
  marker,
  need,
  secret,
  ticketType,
  wanted,
} from '../shared';

interface AdfNode {
  type: string;
  text?: string;
  content?: AdfNode[];
}
interface Issue {
  key: string;
  fields: {
    summary: string;
    status: { name: string; statusCategory?: { key: string } };
    issuetype: { name: string };
    labels?: string[];
    parent?: { key: string };
    updated?: string;
    description?: AdfNode | null;
  };
}

const NAME = 'jira';
const FIELDS = ['summary', 'status', 'issuetype', 'labels', 'parent', 'updated', 'description'];

/** Atlassian document format: one paragraph per line. */
const adf = (text: string): AdfNode =>
  ({
    type: 'doc',
    version: 1,
    content: text.split('\n').map((line) => ({
      type: 'paragraph',
      content: line ? [{ type: 'text', text: line }] : [],
    })),
  }) as AdfNode;
const plain = (node?: AdfNode | null): string =>
  !node ? '' : (node.text ?? (node.content ?? []).map(plain).join(node.type === 'paragraph' ? '' : '\n'));

/**
 * Jira Cloud (#488): reads epics, stories, tasks and bugs by issue type with their parents, files
 * defects once per fingerprint (label plus a line in the description) and comments. Options: url
 * (https://<site>.atlassian.net), project (key), bugType (default Bug), label. Secrets JIRA_EMAIL
 * and JIRA_API_TOKEN.
 */
export const jira = defineAdapter({
  name: NAME,
  kind: 'tracker',
  version: '1.0.0',
  status: 'experimental',
  description: 'Jira Cloud: reads epics, stories, tasks and bugs; files and comments on defects.',
  create: ({ options, secrets }) => {
    const site = base(need(options, 'url', NAME));
    const project = need(options, 'project', NAME);
    const label = String(options.label ?? DEFECT_LABEL);
    const jr = async <T>(method: string, route: string, body?: unknown) => {
      const email = await secret(secrets, 'JIRA_EMAIL', 'Jira');
      const token = await secret(secrets, 'JIRA_API_TOKEN', 'Jira');
      return call<T>('Jira', `${site}/rest/api/3${route}`, {
        method,
        body,
        headers: { authorization: `Basic ${Buffer.from(`${email}:${token}`).toString('base64')}` },
      });
    };
    const toTicket = (i: Issue): Ticket => ({
      key: i.key,
      type: ticketType(i.fields.issuetype.name),
      title: i.fields.summary,
      status: i.fields.status.name,
      open: i.fields.status.statusCategory?.key !== 'done',
      url: `${site}/browse/${i.key}`,
      labels: i.fields.labels ?? [],
      ...(i.fields.parent ? { parent: i.fields.parent.key } : {}),
      ...(i.fields.updated ? { updatedAt: i.fields.updated } : {}),
      ...(i.fields.description ? { description: plain(i.fields.description) } : {}),
    });
    const search = async (jql: string, limit: number) =>
      (await jr<{ issues: Issue[] }>('POST', '/search/jql', { jql, maxResults: limit, fields: FIELDS }))
        .issues;
    const quoted = JSON.stringify(project);
    return {
      async tickets(q = {}) {
        const since = q.since
          ? ` AND updated >= "${q.since.toISOString().slice(0, 16).replace('T', ' ')}"`
          : '';
        const issues = await search(`project = ${quoted}${since} ORDER BY updated DESC`, limitOf(q.limit));
        return issues.map(toTicket).filter((t) => wanted(t, q.types));
      },
      async fileDefect(draft) {
        checkDraft(draft);
        const open = await search(
          `project = ${quoted} AND labels = ${JSON.stringify(label)} AND statusCategory != Done`,
          100,
        );
        const found = open.find((i) => plain(i.fields.description).includes(marker(draft.fingerprint)));
        if (found) return { ...toTicket(found), created: false };
        const type = String(options.bugType ?? 'Bug');
        const labels = [label, ...(draft.labels ?? [])].map((l) => l.replaceAll(/\s+/g, '-'));
        const { key } = await jr<{ key: string }>('POST', '/issue', {
          fields: {
            project: { key: project },
            issuetype: { name: type },
            summary: draft.title,
            labels,
            description: adf(defectBody(draft)),
          },
        });
        return {
          key,
          type: 'bug',
          title: draft.title,
          status: 'To Do',
          open: true,
          url: `${site}/browse/${key}`,
          labels,
          description: defectBody(draft),
          created: true,
        };
      },
      async comment(key, text) {
        await jr('POST', `/issue/${encodeURIComponent(key)}/comment`, { body: adf(text) });
      },
    };
  },
});
