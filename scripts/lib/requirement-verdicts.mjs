/**
 * Requirement verification ledger (#535, TRC-7, TRC-8): a verdict per acceptance criterion and per
 * requirement from executed evidence only. Pure and deterministic (ADR 0011).
 *
 * Criterion verdicts:
 *   Verified    every case tagged @ac:<req>/<criterion> and every manual session on it (#553) ran in
 *               the required environment and passed,
 *               after the story last changed
 *   Failing     a tagged case ran and failed (a filed defect is named)
 *   Stale       the tagged cases passed, but the story changed after that run
 *   Unverified  code is linked, or tagged cases exist, but nothing ran in the required environment
 *   Missing     no tagged case and no linked code
 * Requirement: Verified when all criteria are; Failing when any is; Partially verified when some
 * are verified; Stale, Unverified or Missing otherwise.
 */

// Matched on trimmed lines, with no open-ended tail, so matching stays linear (#602, S8786).
const CRITERION = /^[-*][ \t]*(?:\[[ xX]\][ \t]*)?(AC-\d+)[ \t]*[:.]/;
const REQUIREMENT = /^Requirement:[ \t]*([A-Za-z][\w.-]*)$/;

/** The requirement id a ticket body names on a `Requirement: <id>` line. */
export const requirementOf = (body) =>
  body
    .split('\n')
    .map((l) => REQUIREMENT.exec(l.trim())?.[1])
    .find(Boolean);

/** The requirement id and acceptance criteria written in a story. */
export function parseStory(ticket) {
  const body = ticket.description ?? ticket.body ?? '';
  const requirement = requirementOf(body) ?? ticket.key;
  const criteria = body.split('\n').flatMap((line) => {
    const l = line.trim();
    const m = CRITERION.exec(l);
    const text = m ? l.slice(m[0].length).trim() : '';
    return m && text ? [{ id: m[1], text }] : [];
  });
  return {
    key: ticket.key,
    title: ticket.title,
    url: ticket.url,
    updatedAt: ticket.updatedAt,
    sprint: ticket.sprint,
    requirement,
    criteria,
  };
}

const FAILED = new Set(['failed', 'timedOut', 'interrupted']);

/** Verdict and evidence for one criterion. */
export function criterionVerdict(
  { requirement, criterion, updatedAt, key },
  { run, cases, codeLinks, defectOf, sessions = [] },
) {
  const tag = `@ac:${requirement}/${criterion.id}`;
  const tagged = cases.filter((c) => c.tags.includes(tag));
  const executed = run.envOk ? tagged.filter((c) => c.status !== 'skipped') : [];
  // Manual sessions (#553) count as executed evidence in the required environment, like cases.
  const manual = sessions.filter(
    (s) =>
      (s.story === key || s.requirement === requirement) &&
      (s.criteria ?? []).includes(criterion.id) &&
      s.env === run.requiredEnv,
  );
  const code = codeLinks[`${requirement}/${criterion.id}`] ?? [];
  const evidence = [
    ...executed.map((c) => ({
      run: run.id,
      at: run.at,
      env: run.env,
      commit: run.commit,
      case: c.title,
      status: c.status,
      steps: (c.steps ?? []).map((s) => s.title).slice(0, 6),
      defect: FAILED.has(c.status) ? (defectOf(c.title) ?? null) : null,
    })),
    ...manual.map((s) => ({
      run: 'manual',
      at: s.at,
      env: s.env,
      commit: null,
      case: `manual: ${s.charter}${s.tester ? ` (${s.tester})` : ''}`,
      status: s.result === 'pass' ? 'passed' : s.result === 'issues' ? 'failed' : 'skipped',
      steps: s.notes ? [s.notes] : [],
      defect: (s.defects ?? [])[0] ?? null,
    })),
  ];
  const ran = evidence.filter((e) => e.status !== 'skipped');
  if (ran.some((e) => FAILED.has(e.status))) return { verdict: 'Failing', tag, evidence, code };
  if (ran.length && ran.every((e) => e.status === 'passed')) {
    const latest = ran
      .map((e) => e.at)
      .sort((a, b) => a.localeCompare(b))
      .at(-1);
    return { verdict: updatedAt && updatedAt > latest ? 'Stale' : 'Verified', tag, evidence, code };
  }
  if (tagged.length || code.length || manual.length)
    return {
      verdict: 'Unverified',
      tag,
      evidence,
      code,
      why: !run.envOk
        ? `the latest run was in ${run.env}, not ${run.requiredEnv}`
        : tagged.length || manual.length
          ? 'tagged cases or sessions did not run'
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
      ...criterionVerdict(
        { requirement: story.requirement, criterion, updatedAt: story.updatedAt, key: story.key },
        context,
      ),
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
