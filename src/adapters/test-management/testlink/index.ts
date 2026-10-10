import { defineAdapter, FrameworkError, type CaseStatus } from '@core';
import { keyResolver, requireOption, requireSecret, toolCases, toolUrl } from '../shared';

const NAME = 'testlink';
/** TestLink external ids: <project prefix>-<number>, e.g. SHOP-12. */
const EXTERNAL_ID = /^[A-Za-z][\w]*-\d+$/;
const STATUS: Partial<Record<CaseStatus, 'p' | 'f' | 'b'>> = {
  passed: 'p',
  failed: 'f',
  timedOut: 'f',
  interrupted: 'b',
};

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** One XML-RPC call with a single struct parameter, as TestLink's API takes. */
export function xmlRpcCall(method: string, struct: Record<string, string | number | boolean>): string {
  const members = Object.entries(struct)
    .map(([k, v]) => {
      const value =
        typeof v === 'number'
          ? `<int>${v}</int>`
          : typeof v === 'boolean'
            ? `<boolean>${v ? 1 : 0}</boolean>`
            : `<string>${xml(v)}</string>`;
      return `<member><name>${k}</name><value>${value}</value></member>`;
    })
    .join('');
  return `<?xml version="1.0"?><methodCall><methodName>${method}</methodName><params><param><value><struct>${members}</struct></value></param></params></methodCall>`;
}

/**
 * TestLink (open source, GPL-2.0, self-hosted): each mapped case reports its result to a test plan
 * and build over the XML-RPC API (tl.reportTCResult). Cases are external ids: @tc:SHOP-12, or
 * options.ids. Options: url, testPlanId, buildName, platformName. Secret TESTLINK_DEV_KEY (the
 * user's API key). Skipped cases get no result.
 */
export const testlinkReporter = defineAdapter({
  name: NAME,
  kind: 'reporter',
  version: '1.0.0',
  status: 'experimental',
  description: 'Results to TestLink (open source) through its XML-RPC API, per test plan and build.',
  create: ({ options, secrets, log }) => ({
    async onRunEnd(run) {
      const { cases, unmapped } = toolCases(run, keyResolver(options, EXTERNAL_ID));
      if (unmapped.length)
        log.warn(`${unmapped.length} case(s) have no TestLink id: ${unmapped.slice(0, 5).join(', ')}`);
      const reported = cases.filter((c) => STATUS[c.status]);
      if (!reported.length) return;
      const endpoint = `${toolUrl(NAME, requireOption(NAME, options, 'url'))}/lib/api/xmlrpc/v1/xmlrpc.php`;
      const devKey = await requireSecret(NAME, secrets, 'TESTLINK_DEV_KEY');
      for (const c of reported) {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'content-type': 'text/xml' },
          body: xmlRpcCall('tl.reportTCResult', {
            devKey,
            testcaseexternalid: c.key,
            testplanid: Number(requireOption(NAME, options, 'testPlanId')),
            buildname: requireOption(NAME, options, 'buildName'),
            ...(typeof options.platformName === 'string' ? { platformname: options.platformName } : {}),
            status: STATUS[c.status]!,
            notes: c.comment,
            guess: true,
          }),
          signal: AbortSignal.timeout(30_000),
        });
        const text = await res.text();
        // TestLink answers errors inside a 200 response as a struct with a code and message.
        const fault = text.match(/<name>message<\/name>\s*<value>(?:<string>)?([^<]*)/)?.[1];
        const ok = /<name>status<\/name>\s*<value><boolean>1<\/boolean>/.test(text);
        if (!res.ok || !ok)
          throw new FrameworkError(
            `${NAME}: ${c.key}: ${fault ?? `answered ${res.status}`}`,
            'TM_REQUEST_FAILED',
          );
      }
      log.info(`TestLink: ${reported.length} result(s)`);
    },
  }),
});
