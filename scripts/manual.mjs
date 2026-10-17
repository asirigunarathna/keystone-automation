/**
 * Manual test intelligence (#553): the manual test plan for the stories in a sprint and the
 * automation verdict per acceptance criterion; and the record of each manual session, which the
 * requirement ledger counts as executed evidence. Rules: scripts/lib/manual.mjs.
 *
 *   npx keystone manual plan [--sprint <name>]
 *   npx keystone manual session --story <key> --charter <n> --result pass|issues|blocked
 *                    --criteria AC-1,AC-2 [--tester <name>] [--env <env>] [--notes "<text>"] [--defect <id>]
 *
 * Stories come from reports/requirement-tickets.json (npx keystone requirements reads the tracker).
 * The plan goes to reports/manual-plan.{md,json}; sessions to manual/sessions.jsonl, committed with
 * the framework as test evidence.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { automationVerdict, manualPlan } from './lib/manual.mjs';
import { projectRoot as root } from './lib/project.mjs';
import { parseStory } from './lib/requirement-verdicts.mjs';

const argv = process.argv.slice(2);
const opt = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const json = (f, fallback) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : fallback);
const command = argv[0];
const tickets = json(path.join(root, 'reports/requirement-tickets.json'), { tickets: [] }).tickets;
const stories = tickets
  .filter((t) => t.type !== 'bug')
  .map((t) => ({ ...parseStory(t), labels: t.labels ?? [] }));

if (command === 'session') {
  const story = stories.find((s) => s.key === opt('story') || s.requirement === opt('story'));
  const result = opt('result');
  const criteria = (opt('criteria') ?? '').split(',').filter(Boolean);
  const problems = [
    ...(story ? [] : [`no story ${opt('story') ?? '(--story)'} in reports/requirement-tickets.json`]),
    ...(['pass', 'issues', 'blocked'].includes(result) ? [] : ['--result is pass, issues or blocked']),
    ...(criteria.length ? [] : ['--criteria names the acceptance criteria the session covered']),
    ...criteria
      .filter((c) => story && !story.criteria.some((x) => x.id === c))
      .map((c) => `${story.key} has no ${c}`),
  ];
  if (problems.length) {
    console.error(`manual session: ${problems.join('; ')}`);
    process.exit(2);
  }
  const plan = json(path.join(root, 'reports/manual-plan.json'), { stories: [] });
  const charter = plan.stories
    .find((s) => s.key === story.key)
    ?.charters.find((c) => String(c.id) === opt('charter'));
  const session = {
    at: new Date().toISOString(),
    story: story.key,
    requirement: story.requirement,
    charter: charter?.charter ?? opt('charter') ?? 'unplanned session',
    type: charter?.type ?? 'exploratory',
    criteria,
    result,
    env: opt('env') ?? process.env.TEST_ENV ?? 'local',
    tester: opt('tester') ?? null,
    notes: opt('notes') ?? null,
    defects: opt('defect') ? [opt('defect')] : [],
  };
  mkdirSync(path.join(root, 'manual'), { recursive: true });
  appendFileSync(path.join(root, 'manual/sessions.jsonl'), `${JSON.stringify(session)}\n`);
  console.log(`manual: session on ${story.key} ${criteria.join(', ')} → ${result} (manual/sessions.jsonl)`);
  process.exit(0);
}
if (command !== 'plan') {
  console.error('Usage: npx keystone manual plan [--sprint <name>] | manual session --story <key> …');
  process.exit(2);
}

// Risk per requirement: the risks its cases name (@risk:<id>), else those of its cases' domains;
// the highest exposure decides. Kinds (web, api, mobile) from the suites its cases run in.
const profile = json(path.join(root, 'profile.json'), {});
const results = json(path.join(root, 'reports/keystone-results.json'), { suites: [] });
const casesWithSuite = results.suites.flatMap((suite) =>
  suite.cases.map((c) => ({ ...c, module: suite.module })),
);
const cases = casesWithSuite;
const own = (requirement) =>
  casesWithSuite.filter(
    (c) => c.tags.includes(`@req:${requirement}`) || c.tags.some((t) => t.startsWith(`@ac:${requirement}/`)),
  );
const tagged = (list, prefix) =>
  new Set(list.flatMap((c) => c.tags.filter((t) => t.startsWith(prefix)).map((t) => t.slice(prefix.length))));
// Exposure is likelihood × impact (1–25) when the plan does not state it.
const risks = (profile.plan?.risks ?? []).map((r) => ({
  ...r,
  exposure: r.exposure ?? r.likelihood * r.impact,
}));
const riskOf = (requirement) => {
  const mine = own(requirement);
  const named = tagged(mine, '@risk:');
  const domains = tagged(mine, '@domain:');
  const hits = risks.filter((r) => named.has(r.id)).length
    ? risks.filter((r) => named.has(r.id))
    : risks.filter((r) => domains.has(r.domain));
  return hits.sort((a, b) => (b.exposure ?? 0) - (a.exposure ?? 0))[0];
};
const kindsOf = (requirement) => new Set(own(requirement).map((c) => c.module));
// The plan's roles name who owns test strategy (the QA lead); sessions default to them.
const owner = profile.plan?.roles?.strategy ?? 'QA';
const facts = profile.facts ?? [];

const sprint = opt('sprint');
const planned = stories.filter((s) => !sprint || s.sprint === sprint);
const out = planned.map((s) => {
  const risk = riskOf(s.requirement);
  const exposure = risk?.exposure ?? 0;
  const volatile = s.labels.some((l) => /^(volatile|spike|prototype)$/i.test(l));
  return {
    key: s.key,
    title: s.title,
    url: s.url,
    sprint: s.sprint ?? null,
    requirement: s.requirement,
    risk: risk ? { id: risk.id, exposure } : null,
    charters: manualPlan(s, { risk, owner, facts, kinds: kindsOf(s.requirement) }),
    criteria: s.criteria.map((c) => ({
      ...c,
      ...automationVerdict(c, {
        automated: cases.some((x) => x.tags.includes(`@ac:${s.requirement}/${c.id}`)),
        volatile,
        exposure,
      }),
    })),
  };
});
const count = (list) => list.reduce((m, v) => ({ ...m, [v]: (m[v] ?? 0) + 1 }), {});
const verdicts = count(out.flatMap((s) => s.criteria.map((c) => c.verdict)));
const minutes = out.reduce((n, s) => n + s.charters.reduce((m, c) => m + c.timeboxMinutes, 0), 0);
const md = [
  `# Manual test plan${sprint ? ` — ${sprint}` : ''}`,
  '',
  `${out.length} stories · ${out.reduce((n, s) => n + s.charters.length, 0)} charters · ${Math.round(minutes / 6) / 10} hours · automation verdicts: ${Object.entries(
    verdicts,
  )
    .map(([k, v]) => `${k} ${v}`)
    .join(', ')}`,
  '',
  'Record a session: `npx keystone manual session --story <key> --charter <n> --result pass|issues|blocked --criteria AC-1,AC-2`.',
  '',
  ...out.flatMap((s) => [
    `## ${s.key} ${s.title} (${s.requirement})${s.risk ? ` — risk ${s.risk.id}, exposure ${s.risk.exposure}` : ''}`,
    '',
    '| # | Type | Level | Charter | Owner | Timebox |',
    '| --- | --- | --- | --- | --- | --- |',
    ...s.charters.map(
      (c) => `| ${c.id} | ${c.type} | ${c.level} | ${c.charter} | ${c.owner} | ${c.timeboxMinutes} min |`,
    ),
    '',
    '| Criterion | Automation | Why |',
    '| --- | --- | --- |',
    ...s.criteria.map((c) => `| ${c.id}: ${c.text} | ${c.verdict} | ${c.reason} |`),
    '',
  ]),
].join('\n');
mkdirSync(path.join(root, 'reports'), { recursive: true });
writeFileSync(path.join(root, 'reports/manual-plan.md'), md);
writeFileSync(
  path.join(root, 'reports/manual-plan.json'),
  `${JSON.stringify({ at: new Date().toISOString(), sprint: sprint ?? null, verdicts, stories: out }, null, 2)}\n`,
);
console.log(
  `manual: ${out.length} stories, ${out.reduce((n, s) => n + s.charters.length, 0)} charters → reports/manual-plan.md`,
);
