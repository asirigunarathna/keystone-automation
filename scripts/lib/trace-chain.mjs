/**
 * End-to-end traceability (#554): one chain per requirement — the story, development (commits that
 * name it), testing (the ledger's verdict from automated cases and manual sessions), delivery
 * (deployments that contain its commits) and production issues logged against it — with every
 * broken or missing link listed. Pure: git and file reads are passed in.
 */

const PRODUCTION = /^(production|prod|incident|escaped)$/i;
const AC = /\bAC-\d+\b/g;
const REQUIREMENT = /^\s*Requirement:\s*([A-Za-z][\w.-]*)\s*$/m;

/** Production issues: tracker bugs labelled production (or incident) and defect records found in production. */
export function productionIssues(tickets, defects) {
  return [
    ...tickets
      .filter((t) => t.type === 'bug' && t.labels.some((l) => PRODUCTION.test(l)))
      .map((t) => ({
        key: t.key,
        title: t.title,
        url: t.url,
        open: t.open,
        requirement: REQUIREMENT.exec(t.description ?? '')?.[1] ?? null,
        criteria: [...new Set((t.description ?? '').match(AC) ?? [])],
      })),
    ...defects
      .filter((d) => d.foundIn === 'production')
      .map((d) => ({
        key: d.id,
        title: d.title,
        url: d.ticket?.url ?? null,
        open: d.state !== 'closed',
        requirement: d.requirement ?? null,
        criteria: d.criteria ?? [],
      })),
  ];
}

/** The chain for each requirement of the ledger, and the links that are broken or missing. */
export function chains(ledger, { commits, deployments, issues, contains }) {
  return ledger.requirements.map((r) => {
    const names = [r.requirement, ...(/^[A-Za-z]/.test(r.key) ? [r.key] : [])];
    const dev = commits.filter((c) =>
      names.some((n) => new RegExp(`\\b${n.replaceAll('.', '\\.')}\\b`).test(c.subject)),
    );
    const delivered = deployments
      .filter((d) => d.status !== 'failed' && dev.some((c) => contains(c, d)))
      .sort((a, b) => a.at.localeCompare(b.at));
    const prod = issues
      .filter((i) => i.requirement === r.requirement)
      .map((i) => {
        const named = i.criteria.length ? r.criteria.filter((c) => i.criteria.includes(c.id)) : r.criteria;
        const covering = named.flatMap((c) =>
          c.evidence.filter((e) => e.run !== 'manual').map((e) => `${c.id}: ${e.case}`),
        );
        return {
          ...i,
          shouldHaveCaught: covering,
          uncovered: named.filter((c) => !c.evidence.some((e) => e.run !== 'manual')).map((c) => c.id),
        };
      });
    const gaps = [
      ...(r.criteria.length ? [] : ['story has no acceptance criteria']),
      ...(dev.length ? [] : ['no development: no commit names the requirement']),
      ...(r.verdict === 'Verified' ? [] : [`testing: ${r.verdict.toLowerCase()}`]),
      ...(dev.length && !delivered.length ? ['not delivered: no deployment contains its commits'] : []),
      ...(delivered.length && r.verdict !== 'Verified' ? ['delivered without being verified'] : []),
      ...prod.map((p) =>
        p.uncovered.length
          ? `production issue ${p.key}: no case covers ${p.uncovered.join(', ')}`
          : `production issue ${p.key}: escaped the cases that cover it`,
      ),
    ];
    return {
      requirement: r.requirement,
      story: { key: r.key, title: r.title, url: r.url, sprint: r.sprint ?? null },
      development: dev.map((c) => ({ repo: c.repo, sha: c.sha, at: c.at, subject: c.subject })),
      testing: {
        verdict: r.verdict,
        criteria: r.criteria.length,
        automated: r.criteria.filter((c) => c.evidence.some((e) => e.run !== 'manual')).length,
        manual: r.criteria.filter((c) => c.evidence.some((e) => e.run === 'manual')).length,
      },
      delivery: delivered.map((d) => ({ at: d.at, env: d.env, commit: d.commit, status: d.status })),
      production: prod,
      gaps,
    };
  });
}
