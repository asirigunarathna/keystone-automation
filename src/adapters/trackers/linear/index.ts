import { defineAdapter, FrameworkError, type Ticket } from '@core';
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

interface Issue {
  identifier: string;
  title: string;
  url: string;
  description?: string | null;
  updatedAt: string;
  state: { name: string; type: string };
  labels: { nodes: { name: string }[] };
  parent?: { identifier: string } | null;
}

const NAME = 'linear';
const ISSUE =
  'identifier title url description updatedAt state { name type } labels { nodes { name } } parent { identifier }';

/**
 * Linear (#488): reads a team's issues (labels name the type; parents link sub-issues), files
 * defects once per fingerprint and comments. Options: team (key, e.g. ENG), label, url. Secret
 * LINEAR_API_KEY.
 */
export const linear = defineAdapter({
  name: NAME,
  kind: 'tracker',
  version: '1.0.0',
  status: 'experimental',
  description: "Linear: reads a team's issues; files and comments on defects.",
  create: ({ options, secrets }) => {
    const team = need(options, 'team', NAME);
    const api = `${base(String(options.url ?? 'https://api.linear.app'))}/graphql`;
    const label = String(options.label ?? DEFECT_LABEL);
    const gql = async <T>(query: string, variables: Record<string, unknown>) => {
      const res = await call<{ data?: T; errors?: { message: string }[] }>('Linear', api, {
        method: 'POST',
        body: { query, variables },
        headers: { authorization: await secret(secrets, 'LINEAR_API_KEY', 'Linear') },
      });
      if (res.errors?.length || !res.data)
        throw new FrameworkError(
          `Linear answered: ${res.errors?.[0]?.message ?? 'no data'}`,
          'TRACKER_FAILED',
        );
      return res.data;
    };
    const toTicket = (i: Issue): Ticket => {
      const labels = i.labels.nodes.map((l) => l.name);
      return {
        key: i.identifier,
        type: ticketType(...labels),
        title: i.title,
        status: i.state.name,
        open: !['completed', 'canceled'].includes(i.state.type),
        url: i.url,
        labels,
        ...(i.parent ? { parent: i.parent.identifier } : {}),
        updatedAt: i.updatedAt,
        ...(i.description ? { description: i.description } : {}),
      };
    };
    const issues = async (filter: Record<string, unknown>, first: number) =>
      (
        await gql<{ issues: { nodes: Issue[] } }>(
          `query($filter: IssueFilter, $first: Int) { issues(filter: $filter, first: $first, orderBy: updatedAt) { nodes { ${ISSUE} } } }`,
          { filter: { team: { key: { eq: team } }, ...filter }, first },
        )
      ).issues.nodes;
    return {
      async tickets(q = {}) {
        const found = await issues(
          q.since ? { updatedAt: { gte: q.since.toISOString() } } : {},
          limitOf(q.limit),
        );
        return found.map(toTicket).filter((t) => wanted(t, q.types));
      },
      async fileDefect(draft) {
        checkDraft(draft);
        const open = await issues(
          { labels: { name: { eq: label } }, state: { type: { nin: ['completed', 'canceled'] } } },
          100,
        );
        const hit = open.find((i) => i.description?.includes(marker(draft.fingerprint)));
        if (hit) return { ...toTicket(hit), created: false };
        const ids = await gql<{
          teams: { nodes: { id: string }[] };
          issueLabels: { nodes: { id: string }[] };
        }>(
          'query($team: String!, $label: String!) { teams(filter: { key: { eq: $team } }) { nodes { id } } issueLabels(filter: { name: { eq: $label } }) { nodes { id } } }',
          { team, label },
        );
        const teamId = ids.teams.nodes[0]?.id;
        if (!teamId) throw new FrameworkError(`Linear has no team ${team}`, 'TRACKER_INVALID_OPTIONS');
        const labelId =
          ids.issueLabels.nodes[0]?.id ??
          (
            await gql<{ issueLabelCreate: { issueLabel: { id: string } } }>(
              'mutation($input: IssueLabelCreateInput!) { issueLabelCreate(input: $input) { issueLabel { id } } }',
              { input: { name: label, teamId } },
            )
          ).issueLabelCreate.issueLabel.id;
        const made = await gql<{ issueCreate: { issue: Issue } }>(
          `mutation($input: IssueCreateInput!) { issueCreate(input: $input) { issue { ${ISSUE} } } }`,
          { input: { teamId, title: draft.title, description: defectBody(draft), labelIds: [labelId] } },
        );
        return { ...toTicket(made.issueCreate.issue), created: true };
      },
      async comment(key, body) {
        await gql('mutation($input: CommentCreateInput!) { commentCreate(input: $input) { success } }', {
          input: { issueId: key, body },
        });
      },
    };
  },
});
