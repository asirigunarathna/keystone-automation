import { FrameworkError, type DefectDraft, type Ticket, type TicketType } from '@core';

/** Label every defect Keystone files carries, so finding it again is one filtered query. */
export const DEFECT_LABEL = 'keystone-defect';

/** The line that ties a ticket to its defect across runs. */
export const marker = (fingerprint: string) => `keystone-defect: ${fingerprint}`;

/** True when the text carries exactly this fingerprint's line: acme-1 never matches acme-10. */
export const hasMarker = (text: string | null | undefined, fingerprint: string) =>
  (text ?? '').split('\n').some((line) => line.trim() === marker(fingerprint));

export function checkDraft(draft: DefectDraft): void {
  if (!/^[a-z0-9][a-z0-9-]{6,62}[a-z0-9]$/.test(draft.fingerprint))
    throw new FrameworkError(
      `defect fingerprint "${draft.fingerprint}" must be 8–64 lower-case letters, digits or dashes`,
      'TRACKER_INVALID_DEFECT',
    );
}

/** The body Keystone files: the draft's Markdown plus the fingerprint line. */
export const defectBody = (draft: DefectDraft) => `${draft.body}\n\n${marker(draft.fingerprint)}`;

/** Normalises a tracker's type name (issue type, work item type, tracker, label) to one of five. */
export function ticketType(...names: (string | undefined)[]): TicketType {
  for (const raw of names) {
    const n = (raw ?? '').toLowerCase();
    if (/\bepic\b/.test(n)) return 'epic';
    if (/\b(bug|defect|incident)\b/.test(n)) return 'bug';
    if (/\b(story|user story|feature|requirement)\b/.test(n)) return 'story';
    if (/\b(task|sub-task|subtask|chore)\b/.test(n)) return 'task';
  }
  return 'other';
}

export const wanted = (t: Ticket, types?: readonly TicketType[]) => !types?.length || types.includes(t.type);

export const limitOf = (limit?: number) => Math.min(Math.max(limit ?? 100, 1), 100);

/** Required string option, with a message naming the adapter and the option. */
export function need(options: Readonly<Record<string, unknown>>, name: string, adapter: string): string {
  const value = options[name];
  if (typeof value !== 'string' || !value)
    throw new FrameworkError(`${adapter} needs options.${name}`, 'TRACKER_INVALID_OPTIONS');
  return value;
}

/** HTTPS JSON call with a timeout; failures name the tool and route, never the credentials. */
export async function call<T>(
  tool: string,
  url: string,
  init: { method?: string; headers?: Record<string, string>; body?: unknown; contentType?: string },
): Promise<T> {
  const res = await fetch(url, {
    method: init.method ?? 'GET',
    headers: {
      accept: 'application/json',
      ...(init.body === undefined ? {} : { 'content-type': init.contentType ?? 'application/json' }),
      ...init.headers,
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok)
    throw new FrameworkError(
      `${tool} ${init.method ?? 'GET'} ${new URL(url).pathname} answered ${res.status}`,
      'TRACKER_FAILED',
    );
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/** The credential a tracker needs, from the secrets provider. */
export async function secret(
  secrets: { get(key: string): Promise<string | undefined> | string | undefined },
  key: string,
  tool: string,
): Promise<string> {
  const value = await secrets.get(key);
  if (!value) throw new FrameworkError(`${tool} needs the secret ${key}`, 'TRACKER_AUTH_MISSING');
  return value;
}

/** Base URL without trailing slashes, in linear time. */
export function base(url: string): string {
  let end = url.length;
  while (end > 0 && url[end - 1] === '/') end--;
  return url.slice(0, end);
}
