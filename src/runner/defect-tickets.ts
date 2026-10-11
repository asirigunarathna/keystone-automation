import type { DefectDraft, Tracker } from '../core';

/** A defect record as defects.json holds it (scripts/defects.mjs validates the full schema). */
export interface DefectRecord {
  id: string;
  title: string;
  state: string;
  severity?: string;
  priority?: string;
  foundIn?: string;
  ticket?: { key: string; url: string };
  [field: string]: unknown;
}

/** One defect's line in reports/defect-trace.json (#485). */
export interface TracedDefect {
  id: string;
  verdict: string;
  links: { case: string; status: string; via: string; evidence: string[] }[];
}

export interface TraceRun {
  run?: string;
  env?: string;
  runUrl?: string;
}

const CLOSED = new Set(['rejected', 'closed', 'confirmed']);

/** The ticket body: what a developer needs to reproduce and judge the defect, with its evidence. */
export function defectDraft(d: DefectRecord, traced: TracedDefect | undefined, run: TraceRun): DefectDraft {
  const cases = traced?.links ?? [];
  const evidence = cases.flatMap((c) => c.evidence);
  const facts = [
    d.severity && `**Severity:** ${d.severity}`,
    d.priority && `**Priority:** ${d.priority}`,
    d.foundIn && `**Found in:** ${d.foundIn}`,
    `**Keystone defect:** ${d.id} (${d.state})`,
  ].filter(Boolean);
  return {
    title: `${d.id}: ${d.title}`,
    fingerprint: `keystone-${d.id.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}`,
    body: [
      facts.join(' · '),
      '',
      `**Verdict:** ${traced?.verdict ?? 'not traced yet'}${run.run ? ` (run ${run.run}${run.env ? `, ${run.env}` : ''})` : ''}`,
      '',
      '### Cases that reproduce it',
      '',
      ...(cases.length
        ? cases.map((c) => `- ${c.case} — ${c.status} (${c.via})`)
        : ['- None linked yet: tag one with @bug:' + d.id]),
      '',
      '### Evidence',
      '',
      ...(evidence.length
        ? evidence.map((e) => `- \`${e}\`${run.runUrl ? ' (run artifacts)' : ''}`)
        : ['- Run the linked cases; evidence lands in the run artifacts.']),
      ...(run.runUrl ? ['', `Run: ${run.runUrl}`] : []),
    ].join('\n'),
  };
}

export interface FiledDefect {
  id: string;
  key: string;
  url: string;
  created: boolean;
}

/**
 * Files every open defect once (the tracker dedupes by fingerprint) and comments the latest verdict
 * on tickets that already exist. Returns the tickets to write back to defects.json.
 */
export async function fileDefects(
  tracker: Tracker,
  defects: readonly DefectRecord[],
  trace: { defects: TracedDefect[] } & TraceRun,
): Promise<FiledDefect[]> {
  const filed: FiledDefect[] = [];
  for (const d of defects.filter((x) => !CLOSED.has(x.state))) {
    const traced = trace.defects.find((t) => t.id === d.id);
    const ticket = await tracker.fileDefect(defectDraft(d, traced, trace));
    if (!ticket.created && traced)
      await tracker.comment(
        ticket.key,
        `Keystone re-checked ${d.id}${trace.run ? ` on run ${trace.run}` : ''}: ${traced.verdict}.`,
      );
    filed.push({ id: d.id, key: ticket.key, url: ticket.url, created: ticket.created });
  }
  return filed;
}
