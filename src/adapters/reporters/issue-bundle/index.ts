import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineAdapter, PROJECT_ROOT, type CaseResult, type RunResult, type StepResult } from '@core';

const FAILED = new Set(['failed', 'timedOut']);

/** The deepest failed step: where the journey actually broke. */
function failedStep(steps: StepResult[]): StepResult | undefined {
  for (const s of steps) if (s.status === 'failed') return failedStep(s.steps) ?? s;
  return undefined;
}

/** A starting severity from the suite tags; testing confirms it, triage sets priority (DEF-007). */
export const suggestedSeverity = (c: CaseResult) =>
  (c.tags ?? []).some((t) => t === '@smoke' || t === '@e2e' || t === '@monitor') ? 'high' : 'medium';

const firstLine = (s = '') => s.split('\n').find((l) => l.trim()) ?? '';
/** Same case + same first error line → same defect, so repeated failures update one bundle. */
export const fingerprint = (c: CaseResult) =>
  createHash('sha1')
    .update(`${c.title}\n${firstLine(c.error?.message).replace(/\d+/g, '#')}`)
    .digest('hex')
    .slice(0, 10);

export function bundle(run: RunResult, suiteName: string, c: CaseResult, maxErrorChars = 1_500): string {
  const step = failedStep((c.steps ?? []) as StepResult[]);
  const artifacts = c.artifacts ?? [];
  const error = (c.error?.message ?? 'No error message').slice(0, maxErrorChars);
  const rel = (p: string) => path.relative(PROJECT_ROOT, p).split(path.sep).join('/');
  const evidence = artifacts.map((a) => `- ${a.kind}: \`${rel(a.path ?? '')}\``);
  const trace = artifacts.find((a) => a.kind === 'trace');
  return [
    `# ${c.title} fails on ${run.client}/${run.env}`,
    '',
    `| | |`,
    `| --- | --- |`,
    `| Fingerprint | \`${fingerprint(c)}\` |`,
    `| Suite | ${suiteName} |`,
    `| Requirement | ${(c.requirements ?? []).join(', ') || '—'} |`,
    `| Test case | ${c.testCaseId ?? '—'} |`,
    `| Tags | ${(c.tags ?? []).join(' ') || '—'} |`,
    `| Run | ${run.id} · ${run.finishedAt}${run.ci?.runUrl ? ` · ${run.ci.runUrl}` : ''} |`,
    `| Commit | ${run.ci?.commit ?? '—'} (${run.ci?.branch ?? 'local'}) |`,
    `| Retries | ${c.retries} |`,
    `| Severity | ${suggestedSeverity(c)} (suggested; testing confirms) |`,
    '| Priority | set by the business in triage (DEF-007) |',
    `| Found in | system-test (${run.env}) |`,
    '',
    '## What happened',
    '',
    step
      ? `Step **${step.title}**${step.expected ? ` — expected: ${step.expected}` : ''} — actual: ${step.actual ?? firstLine(step.error?.message)}`
      : firstLine(error),
    '',
    '```',
    error,
    '```',
    '',
    '## Reproduce',
    '',
    '```sh',
    `CLIENT=${run.client} TEST_ENV=${run.env} npx playwright test -g "${c.title.replace(/"/g, '\\"')}"`,
    ...(trace ? [`npx playwright show-trace ${rel(trace.path ?? '')}`] : []),
    '```',
    '',
    '## Evidence',
    '',
    ...(evidence.length ? evidence : ['- none captured (see sustainability.artifacts)']),
    '',
    '## Defect record',
    '',
    'When filed, record it in the tracker or `defects.json` with these fields (DEF-006 to DEF-008; `npm run defects` checks them):',
    '',
    '```json',
    JSON.stringify(
      {
        id: fingerprint(c),
        title: `${c.title} fails on ${run.env}`,
        state: 'new',
        owner: '<triage owner>',
        severity: suggestedSeverity(c),
        foundIn: 'system-test',
        opened: run.finishedAt.slice(0, 10),
      },
      null,
      2,
    ),
    '```',
    '',
    '## If this is a known product defect',
    '',
    'Register it so the case keeps running as an expected failure (DEF-002), in `known-failures.json`:',
    '',
    '```json',
    JSON.stringify(
      {
        case: c.title,
        envs: [run.env],
        bug: '<issue link>',
        reason: firstLine(error).slice(0, 120),
        reviewedBy: '<name>',
        expires: '<yyyy-mm-dd>',
      },
      null,
      2,
    ),
    '```',
    '',
  ].join('\n');
}

/**
 * Issue bundles (#29): one ready-to-file defect description per failed case, in reports/issues/,
 * with an index. Filing stays a person's decision; bundles are evidence, not tickets.
 */
export const issueBundleReporter = defineAdapter({
  name: 'issue-bundle',
  kind: 'reporter',
  version: '1.0.0',
  status: 'experimental',
  description:
    'Writes a ready-to-file defect bundle per failed case: context, failing step, evidence, reproduce command.',
  create: ({ options }) => {
    const dir = path.resolve(PROJECT_ROOT, String(options.outputDir ?? 'reports/issues'));
    const max = Number(options.maxBundles ?? 20);
    return {
      onRunEnd(run) {
        fs.rmSync(dir, { recursive: true, force: true });
        const failed = run.suites.flatMap((s) =>
          s.cases.filter((c) => FAILED.has(c.status)).map((c) => ({ s, c })),
        );
        if (!failed.length) return;
        fs.mkdirSync(dir, { recursive: true });
        const index = [
          '# Issue bundles',
          '',
          `${failed.length} failed case(s) in run ${run.id}${failed.length > max ? `; first ${max} bundled` : ''}.`,
          '',
        ];
        for (const { s, c } of failed.slice(0, max)) {
          const file = `${fingerprint(c)}.md`;
          fs.writeFileSync(path.join(dir, file), bundle(run, s.name, c));
          index.push(`- [${c.title}](${file}) — ${firstLine(c.error?.message).slice(0, 100)}`);
        }
        fs.writeFileSync(path.join(dir, 'index.md'), `${index.join('\n')}\n`);
      },
    };
  },
});
