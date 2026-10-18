/**
 * The client profile (#295, #487): its schema and vocabularies, shared by the generator
 * (npm run ks -- init) and the guided setup (npm run ks -- client new) so both accept exactly the
 * same profiles.
 */
import { z } from 'zod';
import { planSchema } from './plan.mjs';

export const FACTS = [
  'ui',
  'api',
  'openapi',
  'mobile',
  'performance-critical',
  'accessibility-required',
  'regulated',
  'personal-data',
  'multi-environment',
  'legacy-suite',
  'microservices',
  'events',
  'ai-enabled',
  'frequent-releases',
  'safety-critical',
  'medical-device',
  'payments',
  'health-data',
];

/** Trackers a profile can name (#488): the adapter that reads tickets and files defects. */
export const TRACKERS = [
  'none',
  'github-issues',
  'gitlab-issues',
  'gitea-issues',
  'jira',
  'azure-boards',
  'linear',
  'redmine',
];

/** Secrets providers a profile can name (#32); the generator holds each one's CI lines. */
export const SECRET_KEYS = [
  'env',
  'onepassword',
  'bitwarden',
  'infisical',
  'hashicorp-vault',
  'aws-secrets-manager',
  'azure-key-vault',
  'gcp-secret-manager',
  'macos-keychain',
];

const kebab = z.string().regex(/^[a-z][a-z0-9-]*$/);

export const profileSchema = z.strictObject({
  client: kebab,
  summary: z.string().min(10),
  facts: z.array(z.enum(FACTS)).default([]),
  environments: z.array(kebab).min(1),
  systems: z
    .array(
      z.strictObject({
        name: kebab,
        kind: z.enum(['web', 'api', 'mobile', 'events']),
        /** Base URL per environment. */
        urls: z.record(kebab, z.url()).default({}),
        openapi: z.string().optional(),
        /** The catalogue entry that runs it locally (catalogue/systems.json, #664); none: reached elsewhere. */
        runs: kebab.optional(),
      }),
    )
    .min(1),
  domains: z
    .array(
      z.strictObject({
        name: kebab,
        risk: z.enum(['high', 'medium', 'low']),
        systems: z.array(kebab).min(1),
        journeys: z.array(z.string().min(3)).default([]),
      }),
    )
    .min(1),
  wants: z.array(z.string()).min(1),
  constraints: z
    .strictObject({
      existingTools: z.array(z.string()).default([]),
      // The tool chosen per capability in guided setup (GEN-2): the default or a peer it runs (ADR 0019).
      tools: z.record(z.string(), z.string()).default({}),
      // Where tickets are read and defects filed (#488).
      tracker: z.enum(TRACKERS).default('none'),
      ci: z
        .enum([
          'github-actions',
          'gitea',
          'forgejo',
          'azure-devops',
          'gitlab',
          'jenkins',
          'bitbucket',
          'none',
        ])
        .default('github-actions'),
      aiEnabled: z.boolean().default(false),
      // Real browsers and devices (#116, #27); none = emulation and local Appium only.
      deviceCloud: z.enum(['none', 'browserstack', 'saucelabs', 'lambdatest']).default('none'),
      // Where people hear about failed runs (ADR 0017: open source first).
      notifications: z.enum(['none', 'mattermost', 'ntfy', 'webhook', 'slack', 'teams']).default('none'),
      // Where the team keeps its test cases and wants results mirrored (#117).
      testManagement: z
        .enum(['none', 'kiwi-tcms', 'testlink', 'qase', 'xray', 'testrail', 'azure-test-plans'])
        .default('none'),
      // Where the team keeps test secrets (#32); env = CI secrets and a local .env only.
      secrets: z.enum(SECRET_KEYS).default('env'),
    })
    .default({
      existingTools: [],
      tools: {},
      tracker: 'none',
      ci: 'github-actions',
      aiEnabled: false,
      deviceCloud: 'none',
      notifications: 'none',
      testManagement: 'none',
      secrets: 'env',
    }),
  cadence: z.enum(['continuous', 'daily', 'weekly', 'monthly']).default('weekly'),
  plan: planSchema.optional(),
});
