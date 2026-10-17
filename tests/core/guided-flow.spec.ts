import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// GEN-2: the guided CLI takes a new client from answers to a generated framework — products and
// systems, environments, domains and risks, capabilities, a tool per capability (open source first
// or the peer they run), CI, secrets, tracker and the test plan — with defaults, no JSON editing.
const node = (args: string[]) => spawnSync(process.execPath, args, { cwd: PROJECT_ROOT, encoding: 'utf8' });

test('a client answers the guided questions and receives a framework whose plan the rules accept', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-guided-'));
  try {
    const answers = path.join(dir, 'answers.json');
    const profileFile = path.join(dir, 'profile.json');
    fs.writeFileSync(
      answers,
      JSON.stringify({
        client: 'globex',
        summary: 'Retail web shop and a payments API with personal data',
        systems: 'shop, payments-api',
        'systems.shop.kind': 'web',
        'systems.shop.urls.dev': 'https://dev.shop.globex.test/',
        'systems.payments-api.kind': 'api',
        'systems.payments-api.openapi': 'https://dev.api.globex.test/openapi.json',
        domains: 'checkout, catalogue',
        'domains.checkout.risk': 'high',
        'domains.checkout.journeys': 'Pay by card; Refund an order',
        'domains.catalogue.risk': 'low',
        facts: 'personal-data, payments, performance-critical',
        existingTools: 'jmeter',
        tracker: 'jira',
      }),
    );
    // Every other answer takes its default: the flow alone decides the tools and the plan.
    const guided = node(['scripts/client-new.mjs', '--answers', answers, '--out', profileFile]);
    expect(guided.status, guided.stderr).toBe(0);
    const profile = JSON.parse(fs.readFileSync(profileFile, 'utf8'));
    expect(profile.constraints).toMatchObject({ existingTools: ['jmeter'], tracker: 'jira' });
    expect(profile.constraints.tools).toEqual({}); // the kept peer is what the generator picks anyway
    expect(profile.plan.risks).toEqual([
      expect.objectContaining({ id: 'checkout-risk-1', domain: 'checkout', likelihood: 3, impact: 5 }),
    ]);
    expect(Object.keys(profile.plan.characteristics)).toHaveLength(9);
    expect(profile.plan.exitCriteria.map((c: { kpi: string }) => c.kpi)).toContain('perf-budget-compliance');

    const repo = path.join(dir, 'globex-test-automation');
    const generated = node([
      'scripts/generate-client.mjs',
      '--profile',
      profileFile,
      '--repo',
      repo,
      '--runtime',
      '^9.9.9',
      '--strict',
    ]);
    expect(generated.status, generated.stderr).toBe(0);
    expect(generated.stdout).toContain('planning gaps: 0 (0 must)');
    const { decisions } = JSON.parse(fs.readFileSync(path.join(repo, 'keystone.decisions.json'), 'utf8'));
    expect(decisions).toContainEqual(
      expect.objectContaining({ kind: 'tool', key: 'performance', value: 'jmeter' }),
    );
    const ks = JSON.parse(fs.readFileSync(path.join(repo, 'keystone.json'), 'utf8'));
    expect(ks.adapters).toContain('trackers/jira');
    expect(ks.modules).not.toContain('perf'); // JMeter, the kept peer, serves performance
    expect(fs.readFileSync(path.join(repo, 'client.config.ts'), 'utf8')).toContain(
      "'jira': { enabled: false",
    );
    expect(fs.readFileSync(path.join(repo, 'TEST-STRATEGY.md'), 'utf8')).toContain('**Lifecycle:** scrum');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a tool the client picks over the default and its peers is recorded and generated', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-guided-'));
  try {
    const answers = path.join(dir, 'answers.json');
    const profileFile = path.join(dir, 'profile.json');
    fs.writeFileSync(
      answers,
      JSON.stringify({
        client: 'initech',
        summary: 'An orders API under heavy seasonal load',
        systems: 'orders',
        'systems.orders.kind': 'api',
        domains: 'orders',
        facts: 'performance-critical',
        'tools.performance': 'gatling',
      }),
    );
    expect(node(['scripts/client-new.mjs', '--answers', answers, '--out', profileFile]).status).toBe(0);
    expect(JSON.parse(fs.readFileSync(profileFile, 'utf8')).constraints.tools).toEqual({
      performance: 'gatling',
    });
    const out = path.join(dir, 'clients');
    expect(node(['scripts/generate-client.mjs', '--profile', profileFile, '--out', out]).status).toBe(0);
    const { decisions } = JSON.parse(
      fs.readFileSync(path.join(out, 'initech/keystone.decisions.json'), 'utf8'),
    );
    expect(decisions).toContainEqual(
      expect.objectContaining({
        kind: 'tool',
        key: 'performance',
        value: 'gatling',
        why: expect.stringMatching(/chosen in guided setup/),
      }),
    );
    // The peer serves performance, so Keystone's own load module is not added.
    expect(
      JSON.parse(fs.readFileSync(path.join(out, 'initech/keystone.json'), 'utf8')).modules,
    ).not.toContain('perf');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('choosing Keystone’s default over a kept peer brings Keystone’s module back (#600)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-guided-'));
  try {
    const answers = path.join(dir, 'answers.json');
    const profileFile = path.join(dir, 'profile.json');
    fs.writeFileSync(
      answers,
      JSON.stringify({
        client: 'umbrella',
        summary: 'An orders API load tested with JMeter and k6',
        systems: 'orders',
        'systems.orders.kind': 'api',
        domains: 'orders',
        facts: 'performance-critical',
        existingTools: 'jmeter',
        'tools.performance': 'k6',
      }),
    );
    expect(node(['scripts/client-new.mjs', '--answers', answers, '--out', profileFile]).status).toBe(0);
    expect(JSON.parse(fs.readFileSync(profileFile, 'utf8')).constraints.tools).toEqual({ performance: 'k6' });
    const out = path.join(dir, 'clients');
    expect(node(['scripts/generate-client.mjs', '--profile', profileFile, '--out', out]).status).toBe(0);
    expect(JSON.parse(fs.readFileSync(path.join(out, 'umbrella/keystone.json'), 'utf8')).modules).toContain(
      'perf',
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
