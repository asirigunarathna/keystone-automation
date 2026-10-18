import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// Keystone as the QA/QE plugin of AI-DLC (#607, ADR 0023): the keystone-qe plugin's shape, its
// deterministic sensors and the CLI that installs it and answers for each sensor.
const PLUGIN = path.join(PROJECT_ROOT, 'templates/aidlc/keystone-qe');
/** AI-DLC core stage slugs (awslabs/aidlc-workflows v2.11.0) the plugin contributes to. */
const CORE_STAGES = [
  'workspace-detection',
  'requirements-analysis',
  'user-stories',
  'contract-design',
  'functional-design',
  'nfr-requirements',
  'code-generation',
  'build-and-test',
  'ci-pipeline',
  'deployment-execution',
  'observability-setup',
  'performance-validation',
  'incident-response',
  'feedback-optimization',
];
const SENSORS = ['testability', 'traceability', 'test-design', 'release-gate', 'performance'];
const frontmatter = (file: string) => fs.readFileSync(file, 'utf8').split('---')[1]!;

type Verdict = { pass: boolean; findings_count: number; findings: string[]; reason: string };
const lib = async () =>
  (await import(pathToFileURL(path.join(PROJECT_ROOT, 'scripts/lib/aidlc-sensors.mjs')).href)) as {
    testability: (a: { file: string; text: string }[]) => Verdict;
    traceability: (a: { file: string; text: string }[], t: { file: string; text: string }[]) => Verdict;
    testDesign: (report: string) => Verdict;
    releaseGate: (report: string) => Verdict;
    performance: (results: object) => Verdict;
    primaryDeliverable: (files: { file: string; text: string }[]) => string | undefined;
  };

test('the plugin contributes to every phase through AI-DLC seams only, and its sensors exist', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(PLUGIN, '.aidlc-plugin/plugin.json'), 'utf8'));
  expect(manifest).toMatchObject({ name: 'keystone-qe', dependencies: ['core'] });
  // A plugin never edits core; each subtree at its canonical path (AI-DLC validates them exactly).
  expect(manifest.aidlc.contributes).toEqual({
    stages: 'stages/',
    overlays: 'contributions/',
    agents: 'agents/',
    scopes: 'scopes/',
    knowledge: 'knowledge/',
    sensors: 'sensors/',
    tools: 'tools/',
  });
  const contributions = (fs.readdirSync(path.join(PLUGIN, 'contributions'), { recursive: true }) as string[])
    .filter((f) => f.endsWith('.md') && !f.startsWith('agents'))
    .map((f) => path.join(PLUGIN, 'contributions', f));
  const targets = contributions.map((f) => /target: (\S+)/.exec(frontmatter(f))![1]);
  expect(targets.sort()).toEqual([...CORE_STAGES, 'reverse-engineering'].sort());
  for (const f of contributions) {
    const fm = frontmatter(f);
    expect(fm, f).toContain('plugin: keystone-qe');
    const sensorList = /sensors:\n((?: {4}- .+\n)+)/.exec(fm)?.[1] ?? '';
    for (const [, s] of sensorList.matchAll(/- keystone-qe-([a-z-]+)/g))
      expect(fs.existsSync(path.join(PLUGIN, 'sensors', `aidlc-keystone-qe-${s}.md`)), `${f} → ${s}`).toBe(
        true,
      );
  }
  // Every declared fragment anchor has its prose block (a scope-only contribution declares none).
  for (const f of contributions.filter((c) => /anchor: after-step:\d+/.test(frontmatter(c)))) {
    const anchor = /anchor: (after-step:\d+)/.exec(frontmatter(f))![1];
    expect(fs.readFileSync(f, 'utf8'), f).toContain(`## fragment: ${anchor}`);
  }
  // Produced artifacts carry the plugin's prefix (AI-DLC plugin rule).
  for (const f of contributions)
    for (const [, a] of frontmatter(f).matchAll(/^ {4}- ([a-z-]+)$/gm))
      expect(a!.startsWith('keystone-qe-'), `${f}: ${a}`).toBe(true);
});

test("each sensor is a gate sensor whose worker runs the project's Keystone; the release gate blocks (#622)", () => {
  for (const s of SENSORS) {
    const fm = frontmatter(path.join(PLUGIN, 'sensors', `aidlc-keystone-qe-${s}.md`));
    expect(fm).toContain(`id: keystone-qe-${s}`);
    // AI-DLC runs only a worker in the harness tools folder; a bare command would never evaluate.
    expect(fm).toContain(`command: bun {{HARNESS_DIR}}/tools/aidlc-sensor-keystone-qe-${s}.ts`);
    expect(fm).toContain('kind: deterministic');
    expect(fm).toContain('fire_on: gate');
    expect(fm).toContain(`default_severity: ${s === 'release-gate' ? 'blocking' : 'advisory'}`);
    const worker = fs.readFileSync(path.join(PLUGIN, 'tools', `aidlc-sensor-keystone-qe-${s}.ts`), 'utf8');
    expect(worker).toMatch(new RegExp(`const SENSOR = ['"]${s}['"];`));
    expect(worker).toContain('export function main(argv: string[])');
    expect(worker).toContain('process.exitCode = 127;');
  }
  expect(fs.existsSync(path.join(PLUGIN, 'tools/keystone-qe-doctor.ts'))).toBe(true);
});

test('the test-first route: its scope, the test-design stage before Construction, and the QE agent (#622)', () => {
  const scope = frontmatter(path.join(PLUGIN, 'scopes/keystone-qe-tdd.md'));
  expect(scope).toContain('name: keystone-qe-tdd');
  expect(scope).toContain('plugin: keystone-qe');
  const stage = frontmatter(path.join(PLUGIN, 'stages/inception/keystone-qe-test-design.md'));
  for (const field of [
    'slug: keystone-qe-test-design',
    'phase: inception',
    'condition:',
    '- keystone-qe-tdd',
  ])
    expect(stage).toContain(field);
  // Routed core stages carry the scope through their contributions.
  for (const rel of [
    'inception/reverse-engineering',
    'inception/requirements-analysis',
    'inception/user-stories',
    'construction/code-generation',
    'construction/build-and-test',
    'construction/ci-pipeline',
  ])
    expect(frontmatter(path.join(PLUGIN, 'contributions', `${rel}.md`)), rel).toContain('- keystone-qe-tdd');
  const agent = frontmatter(path.join(PLUGIN, 'agents/keystone-qe-test-architect-agent.md'));
  expect(agent).toContain('name: keystone-qe-test-architect-agent');
  expect(agent).toContain('disallowedTools: Task');
});

test('testability: requirements without criteria, or with criteria nobody can decide, are findings', async () => {
  const { testability } = await lib();
  const text = [
    '## FR-1 Place an order',
    'AC-1: The order is stored with its items and total',
    '## FR-2 Search',
    'AC-1: Results come back fast',
    '## NFR-1 Checkout latency',
    'AC-1: p95 below 800 ms at 50 users',
    '## US-3 Refund',
    'The shopper gets their money back.',
  ].join('\n');
  const v = testability([{ file: 'requirements.md', text }]);
  expect(v.pass).toBe(false);
  expect(v.findings).toEqual([
    'FR-2 AC-1 (requirements.md): "fast" cannot be decided — state a measure',
    'US-3 (requirements.md): no acceptance criteria (AC-<n>: …)',
  ]);
});

test('traceability: a requirement no test is tagged with is a finding', async () => {
  const { traceability } = await lib();
  const artifacts = [{ file: 'stories.md', text: '## US-1 Order\nAC-1: x\n## US-2 Refund\nAC-1: y' }];
  const tests = [
    { file: 'a.spec.ts', text: "test('x', { tag: ['@req:US-1', '@ac:US-1/AC-1'] }, () => {});" },
  ];
  expect(traceability(artifacts, tests)).toMatchObject({
    pass: false,
    findings: ['US-2: no test is tagged @req:US-2'],
  });
});

test('release gate: NO-GO fails, CONDITIONAL passes with each risk for the release owner', async () => {
  const { releaseGate } = await lib();
  const conditional = releaseGate(
    '# Release gate: CONDITIONAL\n\n## Risks to accept\n\n- 2 known defects open\n',
  );
  expect(conditional).toMatchObject({ pass: true, findings: ['CONDITIONAL: 2 known defects open'] });
  expect(releaseGate('# Release gate: NO-GO\n\n- 3 failed cases\n')).toMatchObject({ pass: false });
  expect(releaseGate('').pass).toBe(false);
});

test('test design and performance read the reports Keystone writes', async () => {
  const { testDesign, performance } = await lib();
  expect(testDesign('# Test design\n\n- **STR-007** x: @risk:x is not in the plan\n').findings).toEqual([
    'STR-007 x: @risk:x is not in the plan',
  ]);
  const results = {
    suites: [
      {
        module: 'perf',
        cases: [
          {
            title: 'orders · jmeter',
            metrics: [{ name: 'p95', value: 900, unit: 'ms', budget: { max: 800 } }],
          },
        ],
      },
    ],
  };
  expect(performance(results).findings).toEqual(['orders · jmeter: p95 900 ms outside {"max":800}']);
});

test('a whole-record check reports once per stage, on its primary deliverable (#626)', async () => {
  const { primaryDeliverable } = await lib();
  // The User Stories and Test Design stages of the live demo.
  expect(
    primaryDeliverable([
      { file: 'personas.md', text: '## Customer' },
      { file: 'stories.md', text: '## US-1 Refund\nRequirement: FR-1' },
      { file: 'user-stories-assessment.md', text: 'FR-1 covered by US-1' },
      { file: 'memory.md', text: 'FR-1' },
    ]),
  ).toBe('stories.md');
  expect(
    primaryDeliverable([
      { file: 'keystone-qe-test-plan.md', text: '| FR-1 |' },
      { file: 'keystone-qe-acceptance-tests.md', text: '| FR-1 |' },
    ]),
  ).toBe('keystone-qe-acceptance-tests.md');
  expect(
    primaryDeliverable([
      { file: 'requirements-analysis-questions.md', text: 'FR-1' },
      { file: 'build-instructions.md', text: 'npm ci' },
    ]),
  ).toBe('build-instructions.md');
});

test('npx keystone aidlc init installs the plugin; each sensor answers in the AI-DLC contract', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-aidlc-'));
  try {
    fs.writeFileSync(path.join(root, 'client.config.ts'), '');
    const env = { ...process.env, KEYSTONE_ROOT: root };
    const cli = (...args: string[]) =>
      spawnSync(process.execPath, [path.join(PROJECT_ROOT, 'scripts/aidlc.mjs'), ...args], {
        encoding: 'utf8',
        env,
      });
    fs.mkdirSync(path.join(root, 'aidlc/spaces/default/memory'), { recursive: true });
    fs.writeFileSync(
      path.join(root, 'aidlc/spaces/default/memory/team.md'),
      '# Team\n\n## Testing Posture\n\n<!-- example -->\n\n## Guard Policy\n',
    );
    expect(cli('init', '--posture', 'tdd').status).toBe(0);
    const team = fs.readFileSync(path.join(root, 'aidlc/spaces/default/memory/team.md'), 'utf8');
    expect(team).toMatch(/## Testing Posture\n\nMethodology: TDD\n/);
    expect(team).toContain('## Guard Policy');
    // AI-DLC reads one line per field: the whole ordering sits on its line (#626).
    expect(team).toMatch(/^Ordering: .*then implement each testable layer test-first.*green\.$/m);
    // A posture the team affirmed stays as it is.
    expect(cli('init', '--posture', 'tdd').stdout).toContain('left as the team affirmed it');
    expect(fs.existsSync(path.join(root, 'aidlc-plugins/keystone-qe/.aidlc-plugin/plugin.json'))).toBe(true);
    // Another intent's record is not this intent's evidence.
    const other = path.join(
      root,
      'aidlc/spaces/default/intents/261001-other/inception/requirements-analysis/requirements.md',
    );
    fs.mkdirSync(path.dirname(other), { recursive: true });
    fs.writeFileSync(other, '## FR-9 Old\nAC-1: x\n');
    const doc = path.join(
      root,
      'aidlc/spaces/default/intents/261017-demo/inception/requirements-analysis/requirements.md',
    );
    fs.mkdirSync(path.dirname(doc), { recursive: true });
    fs.writeFileSync(doc, '## FR-1 Order\nAC-1: The order is stored\n');
    const res = cli('testability', '--output-path', doc, '--stage', 'requirements-analysis');
    expect(res.status).toBe(0);
    expect(JSON.parse(res.stdout)).toEqual({
      pass: true,
      findings_count: 0,
      findings: [],
      reason: 'no findings',
    });
    // Another deliverable of the same stage passes through to the primary one.
    const questions = path.join(path.dirname(doc), 'notes.md');
    fs.writeFileSync(questions, 'Notes without ids.\n');
    expect(JSON.parse(cli('traceability', '--output-path', questions).stdout)).toMatchObject({
      pass: true,
      reason: 'reported on requirements.md',
    });
    expect(JSON.parse(cli('traceability', '--output-path', doc).stdout)).toMatchObject({
      pass: false,
      findings: ['FR-1: no test is tagged @req:FR-1'],
    });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('npx keystone aidlc remove undoes init and leaves the team record; it is safe to repeat', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-aidlc-rm-'));
  try {
    fs.writeFileSync(path.join(root, 'client.config.ts'), '');
    const cli = (...args: string[]) =>
      spawnSync(process.execPath, [path.join(PROJECT_ROOT, 'scripts/aidlc.mjs'), ...args], {
        encoding: 'utf8',
        env: { ...process.env, KEYSTONE_ROOT: root },
      });
    const team = path.join(root, 'aidlc/spaces/default/memory/team.md');
    fs.mkdirSync(path.dirname(team), { recursive: true });
    fs.writeFileSync(team, '# Team\n\n## Testing Posture\n\n<!-- example -->\n');
    expect(cli('init', '--posture', 'tdd').status).toBe(0);
    const posture = fs.readFileSync(team, 'utf8');
    const removed = cli('remove');
    expect(removed.status).toBe(0);
    expect(removed.stdout.split('\n').filter(Boolean)).toEqual([
      'aidlc: keystone-qe deleted from aidlc-plugins/keystone-qe',
      "aidlc: the team's Testing Posture in team.md is the team's record and was left as it is",
    ]);
    expect(fs.existsSync(path.join(root, 'aidlc-plugins/keystone-qe'))).toBe(false);
    expect(fs.readFileSync(team, 'utf8')).toBe(posture);
    expect(cli('remove').stdout).toContain('no keystone-qe at aidlc-plugins/keystone-qe; nothing to delete');
    expect(cli('remove', '--harness', 'vscode').stderr).toContain('unknown harness "vscode"');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('qe-check is the neutral name of the same checks, for frameworks other than AI-DLC (#635)', () => {
  const cliTable = fs.readFileSync(path.join(PROJECT_ROOT, 'templates/cli/keystone.mjs'), 'utf8');
  expect(cliTable).toContain("'qe-check': ['aidlc.mjs',");
  expect(cliTable).toContain("'aidlc-sensor': ['aidlc.mjs',");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-qecheck-'));
  try {
    fs.writeFileSync(path.join(root, 'client.config.ts'), '');
    const doc = path.join(root, 'docs/requirements.md');
    fs.mkdirSync(path.dirname(doc), { recursive: true });
    fs.writeFileSync(doc, '## FR-1 Search\nAC-1: Results come back fast\n');
    const check = spawnSync(
      process.execPath,
      [path.join(PROJECT_ROOT, 'scripts/aidlc.mjs'), 'testability', '--output-path', doc],
      { encoding: 'utf8', env: { ...process.env, KEYSTONE_ROOT: root } },
    );
    const verdict = JSON.parse(check.stdout) as { pass: boolean; findings_count: number };
    expect([verdict.pass, verdict.findings_count]).toEqual([false, 1]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
