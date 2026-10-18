import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type PlaywrightTestConfig, type Project } from '@playwright/test';
import {
  clientRoot,
  domainSpecs,
  FrameworkError,
  loadConfig,
  PROJECT_ROOT,
  resolveRunPolicy,
  SINGLE_CLIENT,
  systemDomains,
  systemsOf,
  type FrameworkConfig,
} from '../core';
import { webSettingsSchema } from '../core/config/schema';
import { enforceLicence } from './licence-check';
import { PHASE_PROJECT } from './phase';
// Device-cloud and other adapters must be registered before projects are built from client config.
import '../adapters';

type WebModule = typeof import('../modules/web');

/**
 * A runner task's file: source in the Keystone repo, compiled in the published library — never
 * its .d.ts, which Playwright would try to load as a test (#455).
 */
const TASK = (name: string) => [`${name}.task.ts`, `${name}.task.js`];
type MobileModule = {
  mobileProjects: (c: ReturnType<typeof loadConfig>, o: { testDir: string }) => Project[];
};

/**
 * Keystone's Playwright configuration, for the Keystone repo and for client frameworks that use
 * Keystone as a library (ADR 0015): `export default defineKeystoneConfig();`
 * Projects come from the client's configuration and the modules present; paths resolve from the
 * project root and from this library, so the same config works in both layouts.
 */
/** Projects that run client cases; framework self-tests and on-demand tasks are left as they are. */
const runsClientCases = (p: Project) =>
  p.name !== 'framework' && !p.name?.startsWith('keystone-') && p.name !== 'ui-scan';

/**
 * Load owns the system while it runs: measurements stay clean and its writes cannot disturb other
 * cases. The security baseline is a passive scan and runs with the functional projects (#585).
 */
const exclusive = (p: Project) => String((p.metadata as { module?: string } | undefined)?.module) === 'perf';

/**
 * Cases tagged @isolated change state other cases read (#486): every client project leaves them
 * out, and an "<name>-isolated" companion runs them afterwards, one project after another, still
 * selected by the run policy and the quarantine rule. Load and security projects run last, alone.
 */
export function isolate(
  projects: Project[],
  runGrep: RegExp | undefined,
  skipQuarantine: boolean,
): Project[] {
  const invert = skipQuarantine ? /@quarantine|@isolated/ : /@isolated/;
  const functional = projects.filter((p) => runsClientCases(p) && !exclusive(p));
  const names = functional.map((c) => c.name!);
  // Device-bound projects (native apps, device clouds) need a device: an isolated phase waits for
  // them only when it is their own, so selecting the shared CI projects never pulls them in (#600).
  const deviceBound = (name: string) => /^(mobile-native-|cloud-)/.test(name);
  const shared = names.filter((n) => !deviceBound(n));
  const base = projects.map((p) => (functional.includes(p) ? { ...p, grepInvert: invert } : p));
  // The isolated phase runs one project after another, shared projects first, device-bound last.
  const chain = [...shared, ...names.filter(deviceBound)];
  const previous = (name: string) => chain[chain.indexOf(name) - 1];
  const isolated = functional.map<Project>((p) => ({
    ...p,
    name: `${p.name}-isolated`,
    grep: runGrep ? new RegExp(`^(?=.*@isolated)(?=.*(?:${runGrep.source}))`) : /@isolated/,
    grepInvert: skipQuarantine ? /@quarantine/ : undefined,
    fullyParallel: false,
    dependencies: [
      ...(deviceBound(p.name!) ? [...shared, p.name!] : shared),
      ...(previous(p.name!) ? [`${previous(p.name!)}-isolated`] : []),
    ],
  }));
  // Load runs alone after the functional phase, even when a functional case failed: it is the
  // teardown of a marker every functional and isolated project depends on (#585). Playwright skips
  // the dependents of a failed project but always runs a teardown. Further load projects follow it.
  const loads = base.filter((p) => runsClientCases(p) && exclusive(p));
  if (!loads.length || !functional.length) return [...base, ...isolated];
  const [first, ...rest] = loads as [Project, ...Project[]];
  const phase: Project = {
    name: PHASE_PROJECT,
    testDir: __dirname,
    testMatch: TASK('phase'),
    teardown: first.name,
    // internal: reporters leave it out of the client's results and counts.
    metadata: { module: 'core', internal: true },
  };
  const inPhase = (p: Project): Project => ({
    ...p,
    dependencies: [...(p.dependencies ?? []), PHASE_PROJECT],
  });
  const ordered = base.map((p) =>
    functional.some((f) => f.name === p.name)
      ? inPhase(p)
      : rest.includes(p)
        ? { ...p, dependencies: [first.name!] }
        : p,
  );
  return [phase, ...ordered, ...isolated.map(inPhase)];
}

const MODULE_OF_KIND: Record<string, string> = { web: 'web', api: 'api', mobile: 'mobile' };

/**
 * A deployment verifies the system that was deployed (#261): with a service, only the projects that
 * exercise it remain — a further product's own projects, or for the client's default system the
 * default projects of its kind (web, api, mobile). Without a service every project stays.
 */
export function scopeToService(
  projects: Project[],
  service: string | undefined,
  kind: string | undefined,
): Project[] {
  if (!service) return projects;
  const systemOf = (p: Project) => (p.metadata as { system?: string } | undefined)?.system;
  const moduleOf = (p: Project) => (p.metadata as { module?: string } | undefined)?.module;
  const further = projects.some((p) => systemOf(p) === service);
  const kept = projects.filter((p) =>
    further
      ? systemOf(p) === service
      : !systemOf(p) && kind !== undefined && moduleOf(p) === MODULE_OF_KIND[kind],
  );
  if (!kept.length)
    throw new FrameworkError(
      `No projects exercise the deployed service "${service}"${kind ? ` (${kind})` : ''}: check its name against profile.json systems`,
      'DEPLOY_SERVICE_UNKNOWN',
    );
  return kept;
}

/** The kind of a system named in the client's profile.json, when there is one. */
function kindOfSystem(clientDir: string, name: string | undefined): string | undefined {
  const file = path.join(clientDir, 'profile.json');
  if (!name || !fs.existsSync(file)) return undefined;
  const { systems = [] } = JSON.parse(fs.readFileSync(file, 'utf8')) as {
    systems?: { name: string; kind: string }[];
  };
  return systems.find((sys) => sys.name === name)?.kind;
}

export function defineKeystoneConfig(overrides: PlaywrightTestConfig = {}): PlaywrightTestConfig {
  // The locked build runs only with a valid client licence (ADR 0016); a no-op from source.
  enforceLicence();
  const config = loadConfig();
  // Client specs live under domains/<domain>/tests/{web,api,perf,security}.
  const clientDir = clientRoot(config.client);
  const isCI = !!process.env.CI;
  const browsers = (process.env.BROWSERS ?? 'chromium').split(',');
  const modulePath = (name: string) => path.join(__dirname, '..', 'modules', name);
  const hasModule = (name: string): boolean => fs.existsSync(modulePath(name));

  // Framework self-tests exist in the Keystone repo only; they are untagged and always run.
  const projects: Project[] = [];
  const selfTests = path.join(PROJECT_ROOT, 'tests');
  if (!SINGLE_CLIENT && fs.existsSync(selfTests))
    projects.push({ name: 'framework', testDir: selfTests, grep: /.*/, metadata: { module: 'core' } });

  // A client's further products (#472): each system's domains run in its own projects, against its
  // own address; the default projects leave those domains to them.
  const webSystems = systemsOf(config, 'web');
  const apiSystems = systemsOf(config, 'api');
  // A further product's domains never run against the default system, even in an environment
  // where that product has no address (then they do not run at all).
  const otherWeb = domainSpecs(systemDomains(config, 'web'), 'web');
  const otherApi = domainSpecs(systemDomains(config, 'api'), 'api');
  if (hasModule('web')) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { webProjects } = require(modulePath('web')) as WebModule;
    projects.push(
      ...webProjects(config, { testDir: clientDir, browsers }).map((p) =>
        otherWeb.length ? { ...p, testIgnore: otherWeb } : p,
      ),
    );
    for (const system of webSystems) {
      const web = {
        ...(config.web ?? webSettingsSchema.parse({ baseUrl: system.baseUrl })),
        baseUrl: system.baseUrl,
      };
      projects.push(
        ...webProjects(
          { ...config, web },
          {
            testDir: clientDir,
            testMatch: domainSpecs(system.domains, 'web'),
            browsers,
          },
        ).map((p) => ({
          ...p,
          name: `${p.name}-${system.name}`,
          metadata: { ...p.metadata, system: system.name },
          ...(system.testIdAttribute ? { use: { ...p.use, testIdAttribute: system.testIdAttribute } } : {}),
        })),
      );
    }
    // UI scan (#110): only when asked (npm run ui -- scan), never part of a suite.
    if (process.env.KEYSTONE_UI_SCAN) {
      const [scan] = webProjects(config, { testDir: __dirname, testMatch: TASK('ui-scan') });
      if (scan) projects.push({ ...scan, name: 'ui-scan', metadata: { module: 'web' } });
    }
  }
  // Environment check and secret sync (#263): only when asked (npx keystone env), never in a suite.
  if (process.env.KEYSTONE_ENV_TASK)
    projects.push({
      name: 'keystone-env',
      testDir: __dirname,
      testMatch: TASK('env'),
      metadata: { module: 'core' },
    });
  // Defect filing into the client's tracker (#486): only when asked (npx keystone defects file).
  if (process.env.KEYSTONE_DEFECTS_TASK)
    projects.push({
      name: 'keystone-defects',
      testDir: __dirname,
      testMatch: TASK('defects'),
      metadata: { module: 'core' },
    });
  // Requirement ledger (#535): reads tracker stories for npx keystone requirements, never part of a suite.
  if (process.env.KEYSTONE_REQUIREMENTS_TASK)
    projects.push({
      name: 'keystone-requirements',
      testDir: __dirname,
      testMatch: TASK('requirements'),
      metadata: { module: 'core' },
    });
  // Assessment (#489): reads the tracker for npx keystone assess, never part of a suite.
  if (process.env.KEYSTONE_ASSESS_TASK)
    projects.push({
      name: 'keystone-assess',
      testDir: __dirname,
      testMatch: TASK('assess'),
      metadata: { module: 'core' },
    });
  if (hasModule('mobile') && config.modules.mobile && config.modules.mobile.enabled !== false) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { mobileProjects } = require(modulePath('mobile')) as MobileModule;
    // Phone and cloud browser projects run web specs too: a further system's domains stay with it (#472).
    projects.push(
      ...mobileProjects(config, { testDir: clientDir }).map((p) =>
        otherWeb.length && p.testMatch === '**/tests/web/**/*.spec.ts' ? { ...p, testIgnore: otherWeb } : p,
      ),
    );
  }
  if (config.api)
    projects.push({
      name: 'api',
      testDir: clientDir,
      testMatch: '**/tests/api/**/*.spec.ts',
      ...(otherApi.length ? { testIgnore: otherApi } : {}),
      metadata: { module: 'api' },
    });
  for (const system of apiSystems)
    projects.push({
      name: `api-${system.name}`,
      testDir: clientDir,
      testMatch: domainSpecs(system.domains, 'api'),
      metadata: { module: 'api', system: system.name },
      // The api fixture calls this system instead of the default api (#472).
      use: { apiBaseUrl: system.baseUrl } as Project['use'],
    });
  // Perf and security start their own containers (k6, ZAP). In the runner container they would need
  // the host's container socket, root-equivalent access we do not grant (#410, SEC-005): there they
  // are left out, and run natively (npm run ks -- run --target local).
  const inRunner = Boolean(process.env.KEYSTONE_RUNNER_CONTAINER);
  if (hasModule('perf') && config.api && !inRunner)
    // Load cases run one at a time, so one load test never skews another's numbers (ADR 0012).
    projects.push({
      name: 'perf',
      testDir: clientDir,
      testMatch: '**/tests/perf/**/*.spec.ts',
      fullyParallel: false,
      metadata: { module: 'perf' },
    });
  if (hasModule('security') && (config.web || config.api) && !inRunner)
    // Security baselines run one at a time: each spiders the target for a bounded time.
    projects.push({
      name: 'security',
      testDir: clientDir,
      testMatch: '**/tests/security/**/*.spec.ts',
      fullyParallel: false,
      timeout: 10 * 60_000,
      metadata: { module: 'security' },
    });

  // Page-object conformance (#617): only when asked (npx keystone ui conformance), never in a suite.
  // Every desktop and phone-emulation project gets a twin that opens its domains' page objects.
  if (process.env.KEYSTONE_UI_CONFORMANCE) {
    const twins = conformanceProjects(projects, config, clientDir);
    projects.length = 0;
    projects.push(...twins);
  }

  const lean = config.sustainability;
  const capture = { off: 'off', 'on-failure': 'retain-on-failure', always: 'on' } as const;
  const runQuarantined = process.env.RUN_QUARANTINE === 'true';
  // RUN_TRIGGER selects cases by the run policy (#80); without it, everything runs.
  const run = process.env.RUN_TRIGGER
    ? resolveRunPolicy(config.runPolicy, process.env.RUN_TRIGGER)
    : undefined;

  const skipQuarantine = lean.skipQuarantined && !runQuarantined;

  return defineConfig({
    fullyParallel: true,
    forbidOnly: isCI,
    retries: isCI ? lean.retries : 0,
    maxFailures: isCI ? lean.maxFailures : 0,
    workers: isCI ? 2 : undefined,
    grep: run?.grep,
    grepInvert: skipQuarantine ? /@quarantine/ : undefined,
    // Agent drafts (#46) never run until a person reviews one and renames it to .spec.ts; live
    // checks against real tools run only when asked (KEYSTONE_LIVE=1, e.g. the tm-live workflow).
    testIgnore: ['**/*.draft.spec.ts', ...(process.env.KEYSTONE_LIVE ? [] : ['**/*.live.spec.ts'])],
    outputDir: path.join(PROJECT_ROOT, 'reports/artifacts'),
    reporter: [
      [isCI ? 'dot' : 'list'],
      ['html', { open: 'never', outputFolder: path.join(PROJECT_ROOT, 'reports/html') }],
      ['junit', { outputFile: path.join(PROJECT_ROOT, 'reports/junit.xml') }],
      // Results model → adapters enabled in client config (json-results, CI, notifiers, agents).
      [path.join(__dirname, 'playwright-reporter')],
      [path.join(__dirname, '..', 'adapters', 'reporters', 'agent-summary')],
      // Each local run, live, for the control room's Test runs pane (#665); never in CI.
      [path.join(__dirname, 'live-reporter')],
    ],
    use: {
      trace: capture[lean.artifacts],
      screenshot: lean.artifacts === 'off' ? 'off' : lean.artifacts === 'always' ? 'on' : 'only-on-failure',
      // Watch mode (control-room test, #665): slow enough to follow in the viewer, and a failed
      // test keeps its video for the Test runs pane's replay. launchOptions reach the viewer's
      // browser server; connectOptions has no slowMo.
      video: lean.video || process.env.KEYSTONE_WATCH ? 'retain-on-failure' : 'off',
      ...(process.env.KEYSTONE_WATCH
        ? { launchOptions: { slowMo: Number(process.env.KEYSTONE_WATCH) || 400 } }
        : {}),
      // ZAP as a proxy (#639): every browser request passes ZAP's passive rules.
      ...(process.env.KEYSTONE_ZAP_PROXY
        ? {
            proxy: { server: `http://127.0.0.1:${process.env.KEYSTONE_ZAP_PORT ?? 8095}` },
            ignoreHTTPSErrors: true,
          }
        : {}),
    },
    // The proxy starts before the run and its findings are written after it (reports/zap-proxy.json).
    ...(process.env.KEYSTONE_ZAP_PROXY
      ? { globalSetup: path.join(__dirname, '..', 'modules', 'security', 'proxy.setup') }
      : {}),
    metadata: { client: config.client, env: config.env, trigger: run?.trigger, target: run?.target },
    projects: isolate(
      scopeToService(
        projects,
        process.env.KEYSTONE_SERVICE,
        kindOfSystem(clientDir, process.env.KEYSTONE_SERVICE),
      ),
      run?.grep,
      skipQuarantine,
    ),
    ...overrides,
  });
}

/** Domains whose page objects a web or phone project exercises: its system's, else the default ones. */
function conformanceProjects(projects: Project[], config: FrameworkConfig, clientDir: string): Project[] {
  const domainsDir = path.join(clientDir, 'domains');
  const all = fs.existsSync(domainsDir) ? fs.readdirSync(domainsDir) : [];
  const owned = new Set(systemDomains(config, 'web'));
  return projects
    .filter((p) => {
      const m = (p.metadata ?? {}) as { module?: string; native?: unknown; layer?: string };
      const emulated = m.module === 'mobile' && !m.native && !String(p.name).startsWith('cloud-');
      return m.module === 'web' || emulated;
    })
    .map((p) => {
      const system = (p.metadata as { system?: string }).system;
      const domains = system ? (config.systems[system]?.domains ?? []) : all.filter((d) => !owned.has(d));
      return {
        ...p,
        name: `${p.name}-conformance`,
        testDir: __dirname,
        testMatch: TASK('ui-conformance'),
        testIgnore: undefined,
        grep: undefined,
        metadata: { ...p.metadata, conformance: { project: p.name, domains, clientDir } },
      };
    });
}
