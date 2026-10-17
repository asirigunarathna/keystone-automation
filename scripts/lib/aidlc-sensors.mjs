/**
 * Keystone's AI-DLC sensors (#607): the QA/QE checks the keystone-qe plugin attaches to AI-DLC
 * stages. Pure and deterministic (ADR 0011): artifacts and results in, the AI-DLC sensor verdict
 * out — { pass, findings_count, findings, reason }.
 */

/** Requirement, story and criterion ids as AI-DLC artifacts and Keystone tags write them. */
const ID = /\b((?:FR|NFR|US|REQ|STORY)-?\d+(?:\.\d+)*)\b/;
const AC = /^\s*[-*]?\s*(?:\[[ xX]\]\s*)?(AC-\d+)\s*[:.]\s*(.*)$/;
/** Words that make a criterion undecidable: no test, machine or person, can say pass or fail. */
const VAGUE =
  /\b(fast|quick(ly)?|easy|easily|user[- ]friendly|intuitive|nice|good|appropriate|robust|seamless|etc\.?|as needed|and so on)\b/i;

/**
 * The one deliverable of a stage a whole-record check reports on (#626). AI-DLC fires a gate sensor
 * once per declared deliverable; a check that reads the whole record would repeat its findings on
 * each. Primary: the first (by name) stage output that names a requirement or story id, else the
 * first output; questions, timestamps and the stage diary never count.
 */
export function primaryDeliverable(files) {
  const eligible = files
    .filter(({ file }) => /\.md$/.test(file) && !/(-questions|-timestamp)\.md$|(^|\/)memory\.md$/.test(file))
    .sort((a, b) => a.file.localeCompare(b.file));
  return (eligible.find(({ text }) => ID.test(text)) ?? eligible[0])?.file;
}

export const verdict = (findings, reason) => ({
  pass: findings.length === 0,
  findings_count: findings.length,
  findings,
  reason: findings.length ? reason : 'no findings',
});

/** Sections of a markdown artifact headed by a requirement or story id, with their lines. */
export function requirementSections(markdown) {
  const sections = [];
  let current = null;
  for (const line of markdown.split('\n')) {
    const heading = /^#{2,6}\s+(.*)$/.exec(line);
    if (heading) {
      const id = ID.exec(heading[1])?.[1];
      current = id ? { id, title: heading[1].trim(), lines: [] } : null;
      if (current) sections.push(current);
    } else if (current) current.lines.push(line);
  }
  return sections;
}

/** Every requirement and story has acceptance criteria, and every criterion can be decided. */
export function testability(artifacts) {
  const findings = [];
  for (const { file, text } of artifacts)
    for (const s of requirementSections(text)) {
      const criteria = s.lines.map((l) => AC.exec(l)).filter(Boolean);
      if (!criteria.length) findings.push(`${s.id} (${file}): no acceptance criteria (AC-<n>: …)`);
      for (const [, id, wording] of criteria)
        if (VAGUE.test(wording) && !/\d/.test(wording))
          findings.push(
            `${s.id} ${id} (${file}): "${VAGUE.exec(wording)[0]}" cannot be decided — state a measure`,
          );
    }
  return verdict(findings, 'requirements or criteria a test cannot decide');
}

/** Every requirement id the artifacts name is reached by a test tagged @req:<id> or @ac:<id>/AC-n. */
export function traceability(artifacts, tests) {
  const ids = new Set(artifacts.flatMap(({ text }) => requirementSections(text).map((s) => s.id)));
  const tagged = new Set(
    tests.flatMap(({ text }) =>
      [...text.matchAll(/@(?:req|ac):([A-Za-z][\w.-]*?)(?:\/AC-\d+)?["'\s,\]]/g)].map((m) => m[1]),
    ),
  );
  const findings = [...ids]
    .filter((id) => !tagged.has(id))
    .sort()
    .map((id) => `${id}: no test is tagged @req:${id}`);
  return verdict(findings, 'requirements no test reaches');
}

/** The design check's findings, from its report (reports/design.md). */
export function testDesign(report) {
  const findings = report
    .split('\n')
    .filter((l) => /^- \*\*[A-Z]{3}-\d{3}\*\*/.test(l))
    .map((l) => l.replace(/^- /, '').replaceAll('**', ''));
  return verdict(findings, 'test design findings');
}

/** The release gate's verdict (reports/gate.md): NO-GO fails; CONDITIONAL passes with its risks listed. */
export function releaseGate(report) {
  const gate = /^# Release gate: (GO|CONDITIONAL|NO-GO)/m.exec(report)?.[1];
  if (!gate) return { ...verdict(['no release gate report: run npx keystone gate'], 'no gate'), pass: false };
  const risks = report
    .slice(report.indexOf('## Risks to accept') >= 0 ? report.indexOf('## Risks to accept') : report.length)
    .split('\n')
    .filter((l) => l.startsWith('- '))
    .map((l) => `${gate}: ${l.slice(2)}`);
  const blocking = gate === 'NO-GO' ? [`NO-GO: ${firstReason(report)}`] : [];
  return {
    pass: gate !== 'NO-GO',
    findings_count: blocking.length + risks.length,
    findings: [...blocking, ...risks],
    reason: `release gate ${gate}`,
  };
}
const firstReason = (report) =>
  report
    .split('\n')
    .find((l) => l.startsWith('- '))
    ?.slice(2) ?? 'see reports/gate.md';

/** Load cases over their SLA profile in the latest results, whatever tool ran them. */
export function performance(results) {
  const findings = (results?.suites ?? [])
    .filter((s) => s.module === 'perf')
    .flatMap((s) => s.cases)
    .flatMap((c) =>
      (c.metrics ?? [])
        .filter(
          (m) =>
            (m.budget?.max !== undefined && m.value > m.budget.max) ||
            (m.budget?.min !== undefined && m.value < m.budget.min),
        )
        .map((m) => `${c.title}: ${m.name} ${m.value} ${m.unit} outside ${JSON.stringify(m.budget)}`),
    );
  return verdict(findings, 'performance budgets broken');
}
