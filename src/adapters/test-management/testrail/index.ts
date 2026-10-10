import { Buffer } from 'node:buffer';
import { defineAdapter, type CaseStatus } from '@core';
import { callTool, keyResolver, requireOption, requireSecret, toolCases, toolUrl } from '../shared';

const NAME = 'testrail';
const CASE_ID = /^C?\d+$/;

/** TestRail status ids: 1 passed, 2 blocked, 4 retest, 5 failed; skipped cases get no result. */
const STATUS: Partial<Record<CaseStatus, number>> = { passed: 1, failed: 5, timedOut: 5, interrupted: 4 };

/** TestRail's elapsed format: "1m 5s"; at least one second. */
const elapsed = (ms: number) => {
  const s = Math.max(1, Math.round(ms / 1000));
  return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
};

/**
 * TestRail: one test run per Keystone run with the mapped cases, results added in one call.
 * Cases are TestRail case ids: @tc:C1234, or options.ids. Options: url (https://<org>.testrail.io),
 * projectId, suiteId (multi-suite projects), milestoneId, closeRun. Secrets TESTRAIL_USERNAME and
 * TESTRAIL_API_KEY (an API key, not the password).
 */
export const testrailReporter = defineAdapter({
  name: NAME,
  kind: 'reporter',
  version: '1.0.0',
  status: 'experimental',
  description: 'Results to TestRail: a run with the mapped cases and one result each.',
  create: ({ options, secrets, log }) => ({
    async onRunEnd(run) {
      const { cases, unmapped } = toolCases(run, keyResolver(options, CASE_ID));
      if (unmapped.length)
        log.warn(`${unmapped.length} case(s) have no TestRail id: ${unmapped.slice(0, 5).join(', ')}`);
      const reported = cases.filter((c) => STATUS[c.status] !== undefined);
      if (!reported.length) return;
      const api = `${toolUrl(NAME, requireOption(NAME, options, 'url'))}/index.php?/api/v2`;
      const auth = Buffer.from(
        `${await requireSecret(NAME, secrets, 'TESTRAIL_USERNAME')}:${await requireSecret(NAME, secrets, 'TESTRAIL_API_KEY')}`,
      ).toString('base64');
      const headers = { authorization: `Basic ${auth}` };
      const id = (key: string) => Number(key.replace(/^C/, ''));
      const created = await callTool<{ id: number }>(
        NAME,
        'POST',
        `${api}/add_run/${requireOption(NAME, options, 'projectId')}`,
        headers,
        {
          name: `Keystone ${run.client}/${run.env} ${run.startedAt.slice(0, 16).replace('T', ' ')}`,
          description: run.ci?.runUrl ? `Run: ${run.ci.runUrl}` : `Keystone run ${run.id}`,
          include_all: false,
          case_ids: reported.map((c) => id(c.key)),
          ...(options.suiteId !== undefined ? { suite_id: Number(options.suiteId) } : {}),
          ...(options.milestoneId !== undefined ? { milestone_id: Number(options.milestoneId) } : {}),
        },
      );
      await callTool(NAME, 'POST', `${api}/add_results_for_cases/${created.id}`, headers, {
        results: reported.map((c) => ({
          case_id: id(c.key),
          status_id: STATUS[c.status],
          comment: c.comment,
          elapsed: elapsed(c.durationMs),
          version: run.ci?.commit,
        })),
      });
      if (options.closeRun === true)
        await callTool(NAME, 'POST', `${api}/close_run/${created.id}`, headers, {});
      log.info(`TestRail: run ${created.id}, ${reported.length} result(s)`);
    },
  }),
});
