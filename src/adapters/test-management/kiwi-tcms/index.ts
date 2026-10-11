import { defineAdapter, FrameworkError, type CaseStatus } from '@core';
import { keyResolver, requireOption, requireSecret, toolCases, toolUrl } from '../shared';

const NAME = 'kiwi-tcms';
const CASE_ID = /^(TC-)?\d+$/;
const STATUS: Record<CaseStatus, string> = {
  passed: 'PASSED',
  failed: 'FAILED',
  timedOut: 'ERROR',
  interrupted: 'BLOCKED',
  skipped: 'WAIVED',
};

/** One JSON-RPC 2.0 session with Kiwi TCMS: login once, then calls carry the session cookie. */
function rpc(endpoint: string) {
  let cookie = '';
  let id = 0;
  return async <T>(method: string, params: unknown[]): Promise<T> => {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }),
      signal: AbortSignal.timeout(30_000),
    }).catch((e: Error) => {
      throw new FrameworkError(`${NAME}: ${method} failed: ${e.message}`, 'TM_REQUEST_FAILED');
    });
    const session = res.headers.get('set-cookie')?.match(/sessionid=[^;]+/)?.[0];
    if (session) cookie = session;
    if (!res.ok) throw new FrameworkError(`${NAME}: ${method} answered ${res.status}`, 'TM_REQUEST_FAILED');
    const body = (await res.json()) as { result?: T; error?: { message?: string } };
    if (body.error)
      throw new FrameworkError(`${NAME}: ${method}: ${body.error.message ?? 'error'}`, 'TM_REQUEST_FAILED');
    return body.result as T;
  };
}

/**
 * Kiwi TCMS (open source, GPL-2.0, self-hosted): a test run in the configured plan and build, the
 * mapped cases added, each execution set to its status with the run's account as a comment.
 * Cases are Kiwi case ids: @tc:TC-12 or @tc:12, or options.ids. Options: url, planId, buildId,
 * manager (username). Secrets KIWI_USERNAME and KIWI_PASSWORD (an account with run permissions).
 */
export const kiwiTcmsReporter = defineAdapter({
  name: NAME,
  kind: 'reporter',
  version: '1.0.0',
  status: 'experimental',
  description: 'Results to Kiwi TCMS (open source): a run in a plan and build, one execution per case.',
  create: ({ options, secrets, log }) => ({
    async onRunEnd(run) {
      const { cases, unmapped } = toolCases(run, keyResolver(options, CASE_ID));
      if (unmapped.length)
        log.warn(`${unmapped.length} case(s) have no Kiwi TCMS id: ${unmapped.slice(0, 5).join(', ')}`);
      if (!cases.length) return;
      const call = rpc(`${toolUrl(NAME, requireOption(NAME, options, 'url'))}/json-rpc/`);
      const username = await requireSecret(NAME, secrets, 'KIWI_USERNAME');
      await call('Auth.login', [username, await requireSecret(NAME, secrets, 'KIWI_PASSWORD')]);
      const statuses = await call<{ id: number; name: string }[]>('TestExecutionStatus.filter', [{}]);
      const statusId = (s: CaseStatus) => {
        const found = statuses.find((x) => x.name === STATUS[s]);
        if (!found)
          throw new FrameworkError(`${NAME}: no execution status ${STATUS[s]}`, 'TM_REQUEST_FAILED');
        return found.id;
      };
      // The run manager is a user id in Kiwi's API; options.manager names the account.
      const managerName = String(options.manager ?? username);
      const [manager] = await call<{ id: number }[]>('User.filter', [{ username: managerName }]);
      if (!manager)
        throw new FrameworkError(`${NAME}: no Kiwi TCMS user ${managerName}`, 'TM_REQUEST_FAILED');
      const created = await call<{ id: number }>('TestRun.create', [
        {
          summary: `Keystone ${run.client}/${run.env} ${run.startedAt.slice(0, 16).replace('T', ' ')}`,
          plan: Number(requireOption(NAME, options, 'planId')),
          build: Number(requireOption(NAME, options, 'buildId')),
          manager: manager.id,
          notes: run.ci?.runUrl ? `Run: ${run.ci.runUrl}` : `Keystone run ${run.id}`,
        },
      ]);
      for (const c of cases) {
        const executions = await call<{ id: number }[]>('TestRun.add_case', [
          created.id,
          Number(c.key.replace(/^TC-/, '')),
        ]);
        for (const e of executions) {
          await call('TestExecution.update', [e.id, { status: statusId(c.status) }]);
          await call('TestExecution.add_comment', [e.id, c.comment]);
        }
      }
      log.info(`Kiwi TCMS: run ${created.id}, ${cases.length} result(s)`);
    },
  }),
});
