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

interface WorkItem {
  id: number;
  fields: Record<string, string | undefined>;
}

const NAME = 'azure-boards';
const CLOSED = /^(closed|done|removed|resolved)$/i;
const FIELDS = [
  'System.Title',
  'System.State',
  'System.WorkItemType',
  'System.Tags',
  'System.ChangedDate',
  'System.Parent',
  'System.Description',
  'Microsoft.VSTS.TCM.ReproSteps',
];
const html = (markdown: string) =>
  markdown.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').split('\n').join('<br>');
const text = (value = '') => value.replaceAll(/<br\s*\/?>/gi, '\n').replaceAll(/<[^<>]{1,500}>/g, '');

/**
 * Azure Boards (#488): reads epics, features, user stories, tasks and bugs by work item type with
 * parents, files Bug work items once per fingerprint (tag plus a line in the repro steps) and
 * comments. Options: org (https://dev.azure.com/<org>), project, label. Secret AZURE_DEVOPS_PAT
 * (Work Items read and write).
 */
export const azureBoards = defineAdapter({
  name: NAME,
  kind: 'tracker',
  version: '1.0.0',
  status: 'experimental',
  description: 'Azure Boards: reads epics, stories, tasks and bugs; files Bug work items and comments.',
  create: ({ options, secrets }) => {
    const org = base(need(options, 'org', NAME));
    const project = need(options, 'project', NAME);
    const label = String(options.label ?? DEFECT_LABEL);
    const root = `${org}/${encodeURIComponent(project)}/_apis/wit`;
    const az = async <T>(method: string, url: string, body?: unknown, contentType?: string) =>
      call<T>('Azure Boards', url, {
        method,
        body,
        contentType,
        headers: {
          authorization: `Basic ${Buffer.from(`:${await secret(secrets, 'AZURE_DEVOPS_PAT', 'Azure Boards')}`).toString('base64')}`,
        },
      });
    const toTicket = (w: WorkItem): Ticket => {
      const f = w.fields;
      const state = f['System.State'] ?? '';
      const description = text(f['Microsoft.VSTS.TCM.ReproSteps'] ?? f['System.Description']);
      return {
        key: String(w.id),
        type: ticketType(f['System.WorkItemType']),
        title: f['System.Title'] ?? '',
        status: state,
        open: !CLOSED.test(state),
        url: `${org}/${encodeURIComponent(project)}/_workitems/edit/${w.id}`,
        labels: (f['System.Tags'] ?? '')
          .split(';')
          .map((t) => t.trim())
          .filter(Boolean),
        ...(f['System.Parent'] ? { parent: String(f['System.Parent']) } : {}),
        ...(f['System.ChangedDate'] ? { updatedAt: f['System.ChangedDate'] } : {}),
        ...(description ? { description } : {}),
      };
    };
    const query = async (where: string, limit: number) => {
      const { workItems } = await az<{ workItems: { id: number }[] }>(
        'POST',
        `${root}/wiql?$top=${limit}&api-version=7.1`,
        {
          query: `Select [System.Id] From WorkItems Where [System.TeamProject] = @project${where} Order By [System.ChangedDate] Desc`,
        },
      );
      if (!workItems.length) return [];
      const ids = workItems.slice(0, limit).map((w) => w.id);
      const { value } = await az<{ value: WorkItem[] }>(
        'GET',
        `${root}/workitems?ids=${ids.join(',')}&fields=${FIELDS.join(',')}&api-version=7.1`,
      );
      return value;
    };
    return {
      async tickets(q = {}) {
        const since = q.since ? ` And [System.ChangedDate] >= '${q.since.toISOString().slice(0, 10)}'` : '';
        return (await query(since, limitOf(q.limit))).map(toTicket).filter((t) => wanted(t, q.types));
      },
      async fileDefect(draft) {
        checkDraft(draft);
        const open = await query(
          ` And [System.Tags] Contains '${label}' And [System.State] Not In ('Closed', 'Done', 'Removed', 'Resolved')`,
          100,
        );
        const found = open.map(toTicket).find((t) => t.description?.includes(marker(draft.fingerprint)));
        if (found) return { ...found, created: false };
        const made = await az<WorkItem>(
          'POST',
          `${root}/workitems/$Bug?api-version=7.1`,
          [
            { op: 'add', path: '/fields/System.Title', value: draft.title },
            { op: 'add', path: '/fields/System.Tags', value: [label, ...(draft.labels ?? [])].join('; ') },
            { op: 'add', path: '/fields/Microsoft.VSTS.TCM.ReproSteps', value: html(defectBody(draft)) },
          ],
          'application/json-patch+json',
        );
        return { ...toTicket(made), created: true };
      },
      async comment(key, body) {
        await az('POST', `${root}/workItems/${encodeURIComponent(key)}/comments?api-version=7.1-preview.4`, {
          text: html(body),
        });
      },
    };
  },
});
