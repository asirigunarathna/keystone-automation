/**
 * Page-object conformance findings (#617): from each project's record of every page object (ready
 * or not, how many elements each locator matches), the defects a scan can catch before a test does.
 * Pure and deterministic (ADR 0011).
 *
 *   viewport   ready in some projects, not in others (a desktop-only or phone-only ready indicator)
 *   ambiguous  a locator matches several elements where its page is ready
 *   missing    a locator matches nothing in every project where its page is ready (warning)
 */
export function conformanceFindings(records) {
  const byObject = new Map();
  for (const { project, results } of records)
    for (const r of results) {
      const key = `${r.file}#${r.pageObject}`;
      if (!byObject.has(key)) byObject.set(key, []);
      byObject.get(key).push({ project, ...r });
    }
  const findings = [];
  for (const [key, runs] of byObject) {
    const ready = runs.filter((r) => r.ready).map((r) => r.project);
    const notReady = runs.filter((r) => !r.ready).map((r) => r.project);
    if (ready.length && notReady.length)
      findings.push({
        kind: 'viewport',
        severity: 'error',
        pageObject: key,
        message: `ready on ${ready.join(', ')} but not on ${notReady.join(', ')}: its ready indicator depends on the viewport`,
      });
    const props = new Set(runs.filter((r) => r.ready).flatMap((r) => Object.keys(r.locators)));
    for (const prop of props) {
      const counts = runs.filter((r) => r.ready).map((r) => [r.project, r.locators[prop]]);
      for (const [project, n] of counts)
        if (n > 1)
          findings.push({
            kind: 'ambiguous',
            severity: 'error',
            pageObject: key,
            message: `${prop} matches ${n} elements on ${project}: scope it to one`,
          });
      if (counts.length && counts.every(([, n]) => n === 0))
        findings.push({
          kind: 'missing',
          severity: 'warning',
          pageObject: key,
          message: `${prop} matches nothing where the page is ready (${counts.map(([p]) => p).join(', ')})`,
        });
    }
  }
  return findings;
}
