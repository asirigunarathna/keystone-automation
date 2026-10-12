/**
 * Requirement verification ledger (#535, TRC-7, TRC-8): a verdict per acceptance criterion and per
 * requirement from executed evidence only. Pure and deterministic (ADR 0011).
 *
 * Criterion verdicts:
 *   Verified    every case tagged @ac:<req>/<criterion> ran in the required environment and passed,
 *               after the story last changed
 *   Failing     a tagged case ran and failed (a filed defect is named)
 *   Stale       the tagged cases passed, but the story changed after that run
 *   Unverified  code is linked, or tagged cases exist, but nothing ran in the required environment
 *   Missing     no tagged case and no linked code
 * Requirement: Verified when all criteria are; Failing when any is; Partially verified when some
 * are verified; Stale, Unverified or Missing otherwise.
 */

const CRITERION = /^\s*[-*]\s*(?:\[[ xX]\]\s*)?(AC-\d+)\s*[:.]\s*(.+?)\s*$/;
const REQUIREMENT = /^\s*Requirement:\s*([A-Za-z][\w.-]*)\s*$/m;

/** The requirement id and acceptance criteria written in a story. */
export function parseStory(ticket) {
  const body = ticket.description ?? ticket.body ?? '';
  const requirement = REQUIREMENT.exec(body)?.[1] ?? ticket.key;
  const criteria = body
    .split('\n')
    .map((l) => CRITERION.exec(l))
    .filter(Boolean)
    .map((m) => ({ id: m[1], text: m[2] }));
  return {
    key: ticket.key,
    title: ticket.title,
    url: ticket.url,
    updatedAt: ticket.updatedAt,
    requirement,
    criteria,
  };
}

const FAILED = new Set(['failed', 'timedOut', 'interrupted']);

/** Verdict and evidence for one criterion. */
export function criterionVerdict({ requirement, criterion, updatedAt }, { run, cases, codeLinks, defectOf }) {
  const tag = `@ac:${requirement}/${criterion.id}`;
  const tagged = cases.filter((c) => c.tags.includes(tag));
  const executed = run.envOk ? tagged.filter((c) => c.status !== 'skipped') : [];
  const code = codeLinks[`${requirement}/${criterion.id}`] ?? [];
  const evidence = executed.map((c) => ({
    run: run.id,
    at: run.at,
    env: run.env,
    commit: run.commit,
    case: c.title,
    status: c.status,
    steps: (c.steps ?? []).map((s) => s.title).slice(0, 6),
    defect: FAILED.has(c.status) ? (defectOf(c.title) ?? null) : null,
  }));
  if (executed.some((c) => FAILED.has(c.status))) return { verdict: 'Failing', tag, evidence, code };
  if (executed.length && executed.every((c) => c.status === 'passed'))
    return { verdict: updatedAt && updatedAt > run.at ? 'Stale' : 'Verified', tag, evidence, code };
  if (tagged.length || code.length)
    return {
      verdict: 'Unverified',
      tag,
      evidence,
      code,
      why: !run.envOk
        ? `the latest run was in ${run.env}, not ${run.requiredEnv}`
        : tagged.length
          ? 'tagged cases did not run'
          : 'code is linked but no case verifies it',
    };
  return { verdict: 'Missing', tag, evidence, code };
}

/** A requirement's verdict from its criteria's. */
export function requirementVerdict(verdicts) {
  if (!verdicts.length) return 'Missing';
  if (verdicts.includes('Failing')) return 'Failing';
  if (verdicts.every((v) => v === 'Verified')) return 'Verified';
  if (verdicts.includes('Verified')) return 'Partially verified';
  if (verdicts.includes('Stale')) return 'Stale';
  if (verdicts.includes('Unverified')) return 'Unverified';
  return 'Missing';
}

/** The ledger: every story, its criteria with verdicts and evidence, and counts per verdict. */
export function ledger(stories, context) {
  const rows = stories.map((ticket) => {
    const story = parseStory(ticket);
    const criteria = story.criteria.map((criterion) => ({
      ...criterion,
      ...criterionVerdict({ requirement: story.requirement, criterion, updatedAt: story.updatedAt }, context),
    }));
    return { ...story, criteria, verdict: requirementVerdict(criteria.map((c) => c.verdict)) };
  });
  const count = (list) => list.reduce((m, v) => ({ ...m, [v]: (m[v] ?? 0) + 1 }), {});
  return {
    requirements: rows,
    byRequirement: count(rows.map((r) => r.verdict)),
    byCriterion: count(rows.flatMap((r) => r.criteria.map((c) => c.verdict))),
  };
}
