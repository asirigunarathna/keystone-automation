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
  };

test('the plugin contributes to every phase through AI-DLC seams only, and its sensors exist', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(PLUGIN, '.aidlc-plugin/plugin.json'), 'utf8'));
  expect(manifest).toMatchObject({ name: 'keystone-qe', dependencies: ['core'] });
  // A plugin never edits core: overlays and sensors only, at their canonical paths; AI-DLC discovers
  // sensors only in aidlc-<id>.md files (found by its compose test).
  expect(manifest.aidlc.contributes).toEqual({
    overlays: 'contributions/',
    sensors: 'sensors/',
  });
  const contributions = (fs.readdirSync(path.join(PLUGIN, 'contributions'), { recursive: true }) as string[])
    .filter((f) => f.endsWith('.md'))
    .map((f) => path.join(PLUGIN, 'contributions', f));
  const targets = contributions.map((f) => /target: (\S+)/.exec(frontmatter(f))![1]);
  expect(targets.sort()).toEqual([...CORE_STAGES].sort());
  for (const f of contributions) {
    const fm = frontmatter(f);
    expect(fm, f).toContain('plugin: keystone-qe');
    const anchor = /anchor: (after-step:\d+)/.exec(fm)![1];
    expect(fs.readFileSync(f, 'utf8'), f).toContain(`## fragment: ${anchor}`);
    const sensorList = /sensors:\n((?: {4}- .+\n)+)/.exec(fm)?.[1] ?? '';
    for (const [, s] of sensorList.matchAll(/- keystone-qe-([a-z-]+)/g))
      expect(fs.existsSync(path.join(PLUGIN, 'sensors', `aidlc-keystone-qe-${s}.md`)), `${f} → ${s}`).toBe(
        true,
      );
  }
  for (const s of SENSORS) {
    const fm = frontmatter(path.join(PLUGIN, 'sensors', `aidlc-keystone-qe-${s}.md`));
    expect(fm).toContain(`id: keystone-qe-${s}`);
    expect(fm).toContain(`command: npx keystone aidlc-sensor ${s}`);
    expect(fm).toContain('kind: deterministic');
  }
  // Produced artifacts carry the plugin's prefix (AI-DLC plugin rule).
  for (const f of contributions)
    for (const [, a] of frontmatter(f).matchAll(/^ {4}- ([a-z-]+)$/gm))
      expect(a!.startsWith('keystone-qe-'), `${f}: ${a}`).toBe(true);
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
    expect(cli('init').status).toBe(0);
    expect(fs.existsSync(path.join(root, 'aidlc-plugins/keystone-qe/.aidlc-plugin/plugin.json'))).toBe(true);
    const doc = path.join(root, 'aidlc-docs/inception/requirements-analysis/requirements.md');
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
    expect(JSON.parse(cli('traceability', '--output-path', doc).stdout)).toMatchObject({
      pass: false,
      findings: ['FR-1: no test is tagged @req:FR-1'],
    });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
