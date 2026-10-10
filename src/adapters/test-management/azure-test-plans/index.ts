import { Buffer } from 'node:buffer';
import { defineAdapter, FrameworkError, type CaseStatus } from '@core';
import { callTool, keyResolver, requireOption, requireSecret, toolCases, toolUrl } from '../shared';

const NAME = 'azure-test-plans';
const WORK_ITEM_ID = /^\d+$/;
const API = 'api-version=7.1';

const OUTCOME: Record<CaseStatus, string> = {
  passed: 'Passed',
  failed: 'Failed',
  timedOut: 'Timeout',
  interrupted: 'Aborted',
  skipped: 'NotExecuted',
};

/**
 * Azure Test Plans: results against the test points of one plan and suite, as Azure's own
 * automated runs do: find the points for the mapped test cases, create a run on them, then
 * complete each result. Cases are test case work item ids: @tc:1234, or options.ids.
 * Options: organizationUrl (https://dev.azure.com/<org>), project, planId, suiteId.
 * Secret AZURE_DEVOPS_PAT (Test Management read & write), or SYSTEM_ACCESSTOKEN in Azure Pipelines.
 */
export const azureTestPlansReporter = defineAdapter({
  name: NAME,
  kind: 'reporter',
  version: '1.0.0',
  status: 'experimental',
  description: 'Results to Azure Test Plans against the test points of a plan and suite.',
  create: ({ options, secrets, log }) => ({
    async onRunEnd(run) {
      const { cases, unmapped } = toolCases(run, keyResolver(options, WORK_ITEM_ID));
      if (unmapped.length)
        log.warn(`${unmapped.length} case(s) have no Azure test case id: ${unmapped.slice(0, 5).join(', ')}`);
      if (!cases.length) return;
      const base = `${toolUrl(NAME, requireOption(NAME, options, 'organizationUrl'))}/${encodeURIComponent(requireOption(NAME, options, 'project'))}/_apis`;
      const planId = Number(requireOption(NAME, options, 'planId'));
      const suiteId = Number(requireOption(NAME, options, 'suiteId'));
      const pipelineToken = await secrets.get('SYSTEM_ACCESSTOKEN');
      const headers = pipelineToken
        ? { authorization: `Bearer ${pipelineToken}` }
        : {
            authorization: `Basic ${Buffer.from(`:${await requireSecret(NAME, secrets, 'AZURE_DEVOPS_PAT')}`).toString('base64')}`,
          };

      const points = await callTool<{ value: { id: number; testCaseReference: { id: number } }[] }>(
        NAME,
        'GET',
        `${base}/testplan/Plans/${planId}/Suites/${suiteId}/TestPoint?${API}`,
        headers,
      );
      const pointFor = new Map(points.value.map((p) => [String(p.testCaseReference.id), p.id]));
      const planned = cases.filter((c) => pointFor.has(c.key));
      const missing = cases.filter((c) => !pointFor.has(c.key)).map((c) => c.key);
      if (missing.length)
        log.warn(
          `${missing.length} test case(s) are not in plan ${planId} suite ${suiteId}: ${missing.slice(0, 5).join(', ')}`,
        );
      if (!planned.length) return;

      const created = await callTool<{ id: number }>(NAME, 'POST', `${base}/test/runs?${API}`, headers, {
        name: `Keystone ${run.client}/${run.env} ${run.startedAt.slice(0, 16).replace('T', ' ')}`,
        automated: true,
        plan: { id: String(planId) },
        pointIds: planned.map((c) => pointFor.get(c.key)),
        startedDate: run.startedAt,
        comment: run.ci?.runUrl ? `Run: ${run.ci.runUrl}` : `Keystone run ${run.id}`,
      });
      const results = await callTool<{ value: { id: number; testCase: { id: string } }[] }>(
        NAME,
        'GET',
        `${base}/test/runs/${created.id}/results?${API}`,
        headers,
      );
      const byCase = new Map(planned.map((c) => [c.key, c]));
      const updates = results.value.map((r) => {
        const c = byCase.get(String(r.testCase.id));
        if (!c)
          throw new FrameworkError(
            `${NAME}: run ${created.id} has an unexpected test case ${r.testCase.id}`,
            'TM_REQUEST_FAILED',
          );
        return {
          id: r.id,
          outcome: OUTCOME[c.status],
          state: 'Completed',
          durationInMs: c.durationMs,
          comment: c.comment.slice(0, 1000),
          ...(c.status === 'passed' ? {} : { errorMessage: c.error ?? OUTCOME[c.status] }),
        };
      });
      await callTool(NAME, 'PATCH', `${base}/test/runs/${created.id}/results?${API}`, headers, updates);
      await callTool(NAME, 'PATCH', `${base}/test/runs/${created.id}?${API}`, headers, {
        state: 'Completed',
        completedDate: run.finishedAt,
      });
      log.info(`Azure Test Plans: run ${created.id}, ${updates.length} result(s)`);
    },
  }),
});
