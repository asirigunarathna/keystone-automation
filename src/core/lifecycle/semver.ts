/**
 * Minimal semver support for compatibility checks, so the core needs no extra dependency.
 * Ranges: exact (`1.2.3`), caret (`^1.2.0`), tilde (`~1.2.0`), comparators (`>=1.0.0 <2.0.0`)
 * and alternatives joined with `||`. Prerelease tags compare lower than the release.
 */
export const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

type Parsed = [number, number, number, string | undefined];

function parse(version: string): Parsed | undefined {
  const m = SEMVER.exec(version);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4]] : undefined;
}

function compare(a: Parsed, b: Parsed): number {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return (a[i] as number) - (b[i] as number);
  }
  if (a[3] === b[3]) return 0;
  if (a[3] === undefined) return 1;
  if (b[3] === undefined) return -1;
  return a[3] < b[3] ? -1 : 1;
}

/** Turns one range term into comparator checks; undefined when the term is not valid. */
function comparators(term: string): ((v: Parsed) => boolean)[] | undefined {
  const prefix = /^([\^~])(.+)$/.exec(term);
  if (prefix) {
    const tilde = prefix[1] === '~';
    const base = parse(prefix[2] ?? '');
    if (!base) return undefined;
    const [major, minor] = base;
    // Lowest prerelease of the next version, so `^1.2.0` excludes `2.0.0-beta`.
    const upper: Parsed = tilde
      ? [major, minor + 1, 0, '0']
      : major > 0
        ? [major + 1, 0, 0, '0']
        : [0, minor + 1, 0, '0'];
    return [(v) => compare(v, base) >= 0, (v) => compare(v, upper) < 0];
  }
  const op = /^(>=|<=|>|<|=)?(.+)$/.exec(term);
  const target = op && parse(op[2] ?? '');
  if (!target) return undefined;
  switch (op[1]) {
    case '>=':
      return [(v) => compare(v, target) >= 0];
    case '<=':
      return [(v) => compare(v, target) <= 0];
    case '>':
      return [(v) => compare(v, target) > 0];
    case '<':
      return [(v) => compare(v, target) < 0];
    default:
      return [(v) => compare(v, target) === 0];
  }
}

function compileRange(range: string): ((v: Parsed) => boolean)[][] | undefined {
  const sets = range.split('||').map((set) => set.trim().split(/\s+/).filter(Boolean));
  if (sets.some((terms) => terms.length === 0)) return undefined;
  const compiled = sets.map((terms) => terms.map(comparators));
  if (compiled.some((set) => set.some((c) => c === undefined))) return undefined;
  return compiled.map((set) => (set as ((v: Parsed) => boolean)[][]).flat());
}

export const isValidRange = (range: string): boolean => compileRange(range) !== undefined;

/** True when `version` falls inside `range`; false for an invalid version or range. */
export function satisfies(version: string, range: string): boolean {
  const v = parse(version);
  const sets = compileRange(range);
  if (!v || !sets) return false;
  return sets.some((checks) => checks.every((check) => check(v)));
}
