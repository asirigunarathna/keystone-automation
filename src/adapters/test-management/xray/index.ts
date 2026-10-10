import { defineAdapter, type CaseStatus } from '@core';
import { callTool, keyResolver, requireSecret, toolCases, toolUrl } from '../shared';

const NAME = 'xray';
const JIRA_KEY = /^[A-Z][A-Z0-9]+-\d+$/;

const CLOUD: Record<CaseStatus, string> = {
  passed: 'PASSED',
  failed: 'FAILED',
  timedOut: 'FAILED',
  interrupted: 'ABORTED',
  skipped: 'TODO',
};
// Xray Server / Data Center names the same statuses differently.
const DATACENTER: Record<CaseStatus, string> = { ...CLOUD, passed: 'PASS', failed: 'FAIL', timedOut: 'FAIL' };

/**
 * Jira Xray: one Test Execution per run, imported with Xray's JSON format. Cases are Jira test
 * keys: @tc:ACME-123, or options.ids mapping Keystone ids to keys.
 *
 * Cloud (default): XRAY_CLIENT_ID / XRAY_CLIENT_SECRET (an API key with import permission),
 * options.baseUrl for the EU or AU region. Data Center: options.edition 'datacenter',
 * options.jiraUrl and a personal access token in XRAY_TOKEN.
 * Options: projectKey (new executions), testExecutionKey (update one), testPlanKey, summary.
 */
export const xrayReporter = defineAdapter({
  name: NAME,
  kind: 'reporter',
  version: '1.0.0',
  status: 'experimental',
  description: 'Results to Jira Xray (Cloud or Data Center) as a Test Execution against Jira test keys.',
  create: ({ options, secrets, log }) => ({
    async onRunEnd(run) {
      const { cases, unmapped } = toolCases(run, keyResolver(options, JIRA_KEY));
      if (unmapped.length)
        log.warn(`${unmapped.length} case(s) have no Xray key: ${unmapped.slice(0, 5).join(', ')}`);
      if (!cases.length) return;
      const datacenter = options.edition === 'datacenter';
      const statuses = datacenter ? DATACENTER : CLOUD;
      const body = {
        ...(typeof options.testExecutionKey === 'string'
          ? { testExecutionKey: options.testExecutionKey }
          : {}),
        info: {
          ...(typeof options.projectKey === 'string' ? { project: options.projectKey } : {}),
          summary: String(
            options.summary ?? `Keystone ${run.client}/${run.env} ${run.startedAt.slice(0, 10)}`,
          ),
          description: run.ci?.runUrl ? `Run: ${run.ci.runUrl}` : `Keystone run ${run.id}`,
          startDate: run.startedAt,
          finishDate: run.finishedAt,
          ...(typeof options.testPlanKey === 'string' ? { testPlanKey: options.testPlanKey } : {}),
          testEnvironments: [run.env],
        },
        tests: cases.map((c) => ({ testKey: c.key, status: statuses[c.status], comment: c.comment })),
      };
      if (datacenter) {
        const jira = toolUrl(NAME, String(options.jiraUrl ?? ''));
        const token = await requireSecret(NAME, secrets, 'XRAY_TOKEN');
        await callTool(
          NAME,
          'POST',
          `${jira}/rest/raven/2.0/import/execution`,
          { authorization: `Bearer ${token}` },
          body,
        );
      } else {
        const base = toolUrl(NAME, String(options.baseUrl ?? 'https://xray.cloud.getxray.app'));
        const token = await callTool<string>(
          NAME,
          'POST',
          `${base}/api/v2/authenticate`,
          {},
          {
            client_id: await requireSecret(NAME, secrets, 'XRAY_CLIENT_ID'),
            client_secret: await requireSecret(NAME, secrets, 'XRAY_CLIENT_SECRET'),
          },
        );
        await callTool(
          NAME,
          'POST',
          `${base}/api/v2/import/execution`,
          { authorization: `Bearer ${token}` },
          body,
        );
      }
      log.info(`Xray: ${cases.length} result(s) imported`);
    },
  }),
});
