/**
 * Keystone review (#555): the review rules every pull request is checked against, taken from
 * AGENTS.md, docs/test-architecture.md and the rule base. Pure and deterministic (ADR 0011): the
 * same pull request always gets the same findings. An AI reviewer can be added later as an
 * optional adapter; its comments would be proposals like these.
 */

const added = (file) =>
  (file.patch ?? '')
    .split('\n')
    .filter((l) => l.startsWith('+') && !l.startsWith('+++'))
    .map((l) => l.slice(1));
const changed = (files, re) => files.filter((f) => re.test(f.filename));
/** True when the pattern occurs in code, not inside a quoted string (a test fixture, a message). */
const inCode = (line, re) => {
  const m = re.exec(line);
  if (!m) return false;
  const before = line.slice(0, m.index).replaceAll(/\\./g, '');
  return ['"', "'", '`'].every((q) => before.split(q).length % 2 === 1);
};

const SECRET =
  /AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{20,}|xox[abprs]-[A-Za-z0-9-]{10,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|(?:password|secret|token)\s*[:=]\s*['"][^'"\s]{8,}['"]/i;
// An attribution is a trailer or a footer line, not the words inside code or a test.
const ATTRIBUTION = /^\s*(?:Co-Authored-By:|🤖 ?Generated (?:with|by)|Generated (?:with|by) \[)/i;

/** Each rule: id, what it protects, and a check returning findings. */
export const REVIEW_RULES = [
  {
    id: 'KR-01',
    title: 'Conventional title',
    source: 'AGENTS.md: one concern per commit, conventional prefix',
    check: ({ title }) =>
      /^(feat|fix|docs|refactor|test|chore|ci|build|perf|release|promote)(\([^)]{1,40}\))?!?: \S/.test(title)
        ? []
        : [
            {
              severity: 'error',
              message: `title "${title}" lacks a conventional prefix (feat:, fix:, docs: …)`,
            },
          ],
  },
  {
    id: 'KR-02',
    title: 'Pull request references its card',
    source: 'AGENTS.md: PRs reference their card',
    check: ({ body }) =>
      /(closes|fixes|resolves|part of|refs) #\d+/i.test(body ?? '')
        ? []
        : [{ severity: 'error', message: "no 'Closes #<card>' or 'Part of #<card>' in the description" }],
  },
  {
    id: 'KR-03',
    title: 'Code changes come with tests',
    source: 'docs/work-policy.md Definition of Done; rule STR-004',
    check: ({ files }) =>
      changed(files, /^(src|scripts)\/.*\.(ts|mjs)$/).length && !changed(files, /^tests\//).length
        ? [{ severity: 'warning', message: 'source or scripts changed but no test changed' }]
        : [],
  },
  {
    id: 'KR-04',
    title: 'Core contract stays backward compatible',
    source:
      'AGENTS.md: src/core is the stable contract; breaking changes need an ADR and a major CORE_API_VERSION',
    check: ({ files }) =>
      changed(files, /^src\/core\/.*\.ts$/).length
        ? [
            {
              severity: 'note',
              message: `core changed (${changed(files, /^src\/core\/.*\.ts$/).length} file(s)): confirm it is backward compatible, or add an ADR and a major CORE_API_VERSION bump`,
            },
          ]
        : [],
  },
  {
    id: 'KR-05',
    title: 'Changelog records user-visible change',
    source: 'CHANGELOG.md, Keep a Changelog',
    check: ({ files }) =>
      changed(files, /^(src|scripts|catalogue|rules)\//).length && !changed(files, /^CHANGELOG\.md$/).length
        ? [{ severity: 'warning', message: 'code, catalogue or rules changed without a CHANGELOG.md entry' }]
        : [],
  },
  {
    id: 'KR-06',
    title: 'No tool attribution',
    source: 'AGENTS.md Authorship',
    check: ({ files }) =>
      files.flatMap((f) =>
        added(f).some((l) => ATTRIBUTION.test(l))
          ? [
              {
                severity: 'error',
                file: f.filename,
                message: 'adds a tool attribution line (Co-Authored-By, Generated with/by)',
              },
            ]
          : [],
      ),
  },
  {
    id: 'KR-07',
    title: 'No secrets in the change',
    source: 'rule SEC baseline; secrets live in a vault or the Keychain',
    check: ({ files }) =>
      files.flatMap((f) =>
        added(f).some((l) => inCode(l, SECRET))
          ? [
              {
                severity: 'error',
                file: f.filename,
                message: 'an added line looks like a secret or credential',
              },
            ]
          : [],
      ),
  },
  {
    id: 'KR-08',
    title: 'Core never names a client',
    source: 'AGENTS.md: core never contains client names, URLs, data',
    check: ({ files, clients }) =>
      changed(files, /^src\/core\//).flatMap((f) => {
        const named = clients.filter((c) => added(f).some((l) => new RegExp(`\\b${c}\\b`, 'i').test(l)));
        return named.length
          ? [{ severity: 'error', file: f.filename, message: `core mentions client ${named.join(', ')}` }]
          : [];
      }),
  },
  {
    id: 'KR-09',
    title: 'Tests follow the anti-flakiness rules',
    source: 'docs/test-architecture.md: locator and anti-flakiness rules',
    check: ({ files }) =>
      changed(files, /^tests\/|\.spec\.ts$/).flatMap((f) => {
        const lines = added(f);
        const out = [];
        if (lines.some((l) => inCode(l, /\b(test|describe)\.only\(/)))
          out.push({
            severity: 'error',
            file: f.filename,
            message: 'focused test (.only) would skip the rest of the suite',
          });
        if (lines.some((l) => inCode(l, /waitForTimeout\(/)))
          out.push({
            severity: 'warning',
            file: f.filename,
            message: 'fixed wait (waitForTimeout); wait for a state instead',
          });
        if (lines.some((l) => /@quarantine/.test(l) && !/#\d+/.test(l)))
          out.push({ severity: 'warning', file: f.filename, message: '@quarantine without a linked issue' });
        return out;
      }),
  },
  {
    id: 'KR-10',
    title: 'Small pull requests',
    source: 'code review health: smaller changes are reviewed better',
    check: ({ files }) => {
      const lines = files
        .filter((f) => !/\.(pdf|png|svg|json)$/.test(f.filename))
        .reduce((n, f) => n + (f.additions ?? 0) + (f.deletions ?? 0), 0);
      return lines > 1500
        ? [{ severity: 'note', message: `${lines} lines of code and text changed; consider splitting` }]
        : [];
    },
  },
  {
    id: 'KR-11',
    title: 'Modules declare version and lifecycle',
    source: 'AGENTS.md: modules carry a semver version and lifecycle status',
    check: ({ files }) =>
      files
        .filter((f) => f.status === 'added' && /^src\/modules\/[^/]+\/module\.ts$/.test(f.filename))
        .flatMap((f) => {
          const text = added(f).join('\n');
          return /version: '\d+\.\d+\.\d+'/.test(text) &&
            /status: '(experimental|stable|deprecated|retired)'/.test(text)
            ? []
            : [
                {
                  severity: 'error',
                  file: f.filename,
                  message: 'new module without a semver version and lifecycle status',
                },
              ];
        }),
  },
  {
    id: 'KR-12',
    title: 'Product book changes carry a version',
    source: 'docs/product/README.md versioning; scripts/lib/publish.mjs',
    check: ({ files }) =>
      changed(files, /^docs\/product\/(?!README)[^/]+\.md$/).length &&
      !changed(files, /^docs\/product\/README\.md$/).length
        ? [
            {
              severity: 'warning',
              message: 'product book chapters changed without a new version in docs/product/README.md',
            },
          ]
        : [],
  },
];

/** Keystone capabilities a change touches, as labels (#555): modules by name, then named areas. */
export function capabilitiesOf(files) {
  const labels = new Set();
  for (const { filename } of files) {
    const module = /^src\/modules\/([^/]+)\//.exec(filename)?.[1];
    if (module) labels.add(`capability:${module}`);
    const adapter = /^src\/adapters\/([^/]+)\//.exec(filename)?.[1];
    if (adapter) labels.add(`capability:adapter-${adapter}`);
    if (/^rules\//.test(filename)) labels.add('capability:rule-engine');
    if (/^catalogue\/(landscape|capabilities|integrations|standards|test-dimensions)\.json$/.test(filename))
      labels.add('capability:landscape');
    if (/^scripts\/(insights|dashboard)|^scripts\/lib\/insights/.test(filename))
      labels.add('capability:insights');
    if (/^scripts\/kpis/.test(filename)) labels.add('capability:kpis');
    if (/^scripts\/(generate|ks|client)/.test(filename)) labels.add('capability:generator');
    if (/^src\/runner\//.test(filename)) labels.add('capability:runner');
    if (/^scripts\/defects|^src\/adapters\/trackers\//.test(filename)) labels.add('capability:defects');
  }
  return [...labels].sort((a, b) => a.localeCompare(b));
}

/** Findings for a pull request, most severe first. */
export function review({ title, body, files, clients = ['acme'] }) {
  const rank = { error: 0, warning: 1, note: 2 };
  return REVIEW_RULES.flatMap((r) =>
    r
      .check({ title, body, files, clients })
      .map((f) => ({ rule: r.id, title: r.title, source: r.source, ...f })),
  ).sort((a, b) => rank[a.severity] - rank[b.severity]);
}

/** The review comment, in plain words. */
export function reviewComment(findings, capabilities) {
  const icon = { error: '🔴', warning: '🟠', note: '🔵' };
  const lines = ['### Keystone review', ''];
  if (!findings.length) lines.push('No findings against the review rules (KR-01 to KR-12).');
  else {
    lines.push('| | Rule | Finding | Source |', '| --- | --- | --- | --- |');
    for (const f of findings)
      lines.push(
        `| ${icon[f.severity]} | ${f.rule} ${f.title} | ${f.file ? `\`${f.file}\`: ` : ''}${f.message} | ${f.source} |`,
      );
  }
  if (capabilities.length)
    lines.push('', `Capabilities touched: ${capabilities.map((c) => `\`${c}\``).join(', ')}`);
  lines.push('', '_Errors block merge by policy; warnings and notes are for the reviewer._');
  return lines.join('\n');
}
