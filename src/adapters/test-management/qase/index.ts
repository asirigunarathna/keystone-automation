import { defineAdapter, type CaseStatus } from '@core';
import { callTool, keyResolver, requireOption, requireSecret, toolCases, toolUrl } from '../shared';

const NAME = 'qase';
const CASE_ID = /^\d+$/;
const STATUS: Record<CaseStatus, string> = {
  passed: 'passed',
  failed: 'failed',
  timedOut: 'failed',
  interrupted: 'blocked',
  skipped: 'skipped',
};

/**
 * Qase (free plan for small teams): a test run with the mapped cases, results in bulk, run
 * completed. Cases are Qase case ids: @tc:42, or options.ids. Options: projectCode, url
 * (https://api.qase.io by default; enterprise hosts differ). Secret QASE_API_TOKEN.
 */
export const qaseReporter = defineAdapter({
  name: NAME,
  kind: 'reporter',
  version: '1.0.0',
  status: 'experimental',
  description: 'Results to Qase (free plan): a run with the mapped cases and their results.',
  create: ({ options, secrets, log }) => ({
    async onRunEnd(run) {
      const { cases, unmapped } = toolCases(run, keyResolver(options, CASE_ID));
      if (unmapped.length)
        log.warn(`${unmapped.length} case(s) have no Qase id: ${unmapped.slice(0, 5).join(', ')}`);
      if (!cases.length) return;
      const project = requireOption(NAME, options, 'projectCode');
      const api = `${toolUrl(NAME, String(options.url ?? 'https://api.qase.io'))}/v1`;
      const headers = { token: await requireSecret(NAME, secrets, 'QASE_API_TOKEN') };
      const created = await callTool<{ result: { id: number } }>(
        NAME,
        'POST',
        `${api}/run/${project}`,
        headers,
        {
          title: `Keystone ${run.client}/${run.env} ${run.startedAt.slice(0, 16).replace('T', ' ')}`,
          description: run.ci?.runUrl ? `Run: ${run.ci.runUrl}` : `Keystone run ${run.id}`,
          cases: cases.map((c) => Number(c.key)),
        },
      );
      const id = created.result.id;
      await callTool(NAME, 'POST', `${api}/result/${project}/${id}/bulk`, headers, {
        results: cases.map((c) => ({
          case_id: Number(c.key),
          status: STATUS[c.status],
          time_ms: c.durationMs,
          comment: c.comment,
        })),
      });
      await callTool(NAME, 'POST', `${api}/run/${project}/${id}/complete`, headers, {});
      log.info(`Qase: run ${id}, ${cases.length} result(s)`);
    },
  }),
});
