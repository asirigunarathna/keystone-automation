/**
 * Ecosystem detection (ADR 0018, #489, #569): what a repository contains — languages, test tools,
 * test files, API specs, CI and infrastructure — from file names, manifests and contents. A table of
 * rules, read-only and deterministic; shared by the assessment and the guided setup.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const SKIP = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'reports',
  'test-results',
  'coverage',
  '.venv',
  'venv',
  'target',
  '.next',
  'vendor',
]);
const MAX_FILES = 20_000;
const MAX_READ = 256 * 1024;

const LANGUAGES = {
  '.ts': 'TypeScript',
  '.tsx': 'TypeScript',
  '.js': 'JavaScript',
  '.mjs': 'JavaScript',
  '.jsx': 'JavaScript',
  '.py': 'Python',
  '.java': 'Java',
  '.kt': 'Kotlin',
  '.cs': 'C#',
  '.go': 'Go',
  '.rb': 'Ruby',
  '.php': 'PHP',
  '.swift': 'Swift',
  '.dart': 'Dart',
  '.rs': 'Rust',
  '.scala': 'Scala',
  '.groovy': 'Groovy',
  '.sql': 'SQL',
};

/** Test tools by npm dependency. */
const NPM_TOOLS = {
  '@playwright/test': 'Playwright',
  playwright: 'Playwright',
  cypress: 'Cypress',
  'selenium-webdriver': 'Selenium',
  webdriverio: 'WebdriverIO',
  '@wdio/cli': 'WebdriverIO',
  jest: 'Jest',
  vitest: 'Vitest',
  mocha: 'Mocha',
  '@cucumber/cucumber': 'Cucumber',
  newman: 'Postman/Newman',
  pa11y: 'Pa11y',
  '@axe-core/playwright': 'axe-core',
  'axe-core': 'axe-core',
  appium: 'Appium',
  detox: 'Detox',
  artillery: 'Artillery',
  '@pact-foundation/pact': 'Pact',
  lighthouse: 'Lighthouse',
  testcontainers: 'Testcontainers',
  backstopjs: 'BackstopJS',
  '@stryker-mutator/core': 'Stryker',
  k6: 'k6',
  supertest: 'Supertest',
  nightwatch: 'Nightwatch',
  testcafe: 'TestCafe',
  puppeteer: 'Puppeteer',
};
/** Test tools by a word in a Java or Python manifest. */
const MANIFEST_TOOLS = [
  [/junit/i, 'JUnit'],
  [/testng/i, 'TestNG'],
  [/rest-assured|restassured/i, 'REST Assured'],
  [/selenium/i, 'Selenium'],
  [/cucumber/i, 'Cucumber'],
  [/karate/i, 'Karate'],
  [/gatling/i, 'Gatling'],
  [/pitest/i, 'PIT'],
  [/appium/i, 'Appium'],
  [/\bpytest\b/i, 'pytest'],
  [/\bbehave\b/i, 'Behave'],
  [/\blocust\b/i, 'Locust'],
  [/robotframework/i, 'Robot Framework'],
  [/schemathesis/i, 'Schemathesis'],
  [/great[-_]expectations/i, 'Great Expectations'],
  [/soda-core/i, 'Soda Core'],
];
const CI_FILES = [
  [/^\.github\/workflows\/[^/]+\.ya?ml$/, 'GitHub Actions'],
  [/^\.gitlab-ci\.yml$/, 'GitLab CI'],
  [/^azure-pipelines\.ya?ml$/, 'Azure Pipelines'],
  [/(^|\/)Jenkinsfile$/, 'Jenkins'],
  [/^\.(gitea|forgejo)\/workflows\/[^/]+\.ya?ml$/, 'Gitea/Forgejo Actions'],
  [/^bitbucket-pipelines\.yml$/, 'Bitbucket Pipelines'],
  [/^\.circleci\/config\.yml$/, 'CircleCI'],
];
const TEST_FILE =
  /(\.(spec|test)\.[cm]?[jt]sx?$)|(^test_.*\.py$)|(_test\.py$)|(Tests?\.(java|kt|cs)$)|(\.feature$)|(\.robot$)|(_test\.go$)/;

function walk(dir, root = dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (out.length >= MAX_FILES) break;
    if (SKIP.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, root, out);
    else if (entry.isFile()) out.push(path.relative(root, full).split(path.sep).join('/'));
  }
  return out;
}
const read = (file) => {
  try {
    return statSync(file).size > MAX_READ ? '' : readFileSync(file, 'utf8');
  } catch {
    return '';
  }
};

/** The repository's files (relative, forward slashes), skipping dependencies and build output. */
export const listFiles = (dir) => walk(dir);

/** Everything a repository says about its testing ecosystem, with the evidence for each finding. */
export function detectRepo(dir) {
  if (!existsSync(dir)) throw new Error(`no repository at ${dir}`);
  const files = walk(dir);
  const at = (rel) => path.join(dir, rel);
  const languages = {};
  for (const f of files) {
    const lang = LANGUAGES[path.extname(f)];
    if (lang) languages[lang] = (languages[lang] ?? 0) + 1;
  }
  const tools = new Map();
  const found = (tool, evidence) => tools.has(tool) || tools.set(tool, evidence);
  for (const f of files.filter((x) => path.basename(x) === 'package.json')) {
    const pkg = JSON.parse(read(at(f)) || '{}');
    for (const dep of Object.keys({
      ...pkg.dependencies,
      ...pkg.devDependencies,
      ...pkg.optionalDependencies,
    }))
      if (NPM_TOOLS[dep]) found(NPM_TOOLS[dep], `${f}: ${dep}`);
    if (
      Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).some(
        (d) => d.includes('keystone-runtime') || d === '@keystone/runtime',
      )
    )
      found('Keystone', `${f}: @keystone/runtime`);
  }
  for (const f of files.filter((x) =>
    /(^|\/)(pom\.xml|build\.gradle(\.kts)?|requirements[^/]*\.txt|pyproject\.toml|Pipfile|setup\.cfg)$/.test(
      x,
    ),
  )) {
    const text = read(at(f));
    for (const [re, tool] of MANIFEST_TOOLS) if (re.test(text)) found(tool, f);
  }
  for (const f of files) {
    if (f.endsWith('.jmx')) found('JMeter', f);
    else if (f.endsWith('.postman_collection.json')) found('Postman/Newman', f);
    else if (f.endsWith('.feature')) found('Gherkin (BDD)', f);
    else if (f.endsWith('.robot')) found('Robot Framework', f);
    else if (f.endsWith('.prj') && files.some((x) => x.startsWith('Profiles/'))) found('Katalon Studio', f);
    else if (/\.(js|ts)$/.test(f) && /\bk6\b/.test(f) && /from ['"]k6/.test(read(at(f)))) found('k6', f);
  }
  const ci = [
    ...new Set(files.flatMap((f) => CI_FILES.filter(([re]) => re.test(f)).map(([, name]) => name))),
  ];
  const ciGates = files
    .filter((f) => CI_FILES.some(([re]) => re.test(f)))
    .filter((f) =>
      /npm run (-s )?verify|keystone (gate|ks)|quality ?gate|sonar|npm (run )?test/i.test(read(at(f))),
    );
  // Compose files by name or by content (services with an image or a build), e.g. compose/sut.yaml.
  const composeFiles = files.filter(
    (f) =>
      /(^|\/)(docker-)?compose[^/]*\.ya?ml$/.test(f) ||
      (/\.ya?ml$/.test(f) &&
        !f.startsWith('.github/') &&
        /^services:\s*$/m.test(read(at(f))) &&
        /^[ \t]+(?:image|build):/m.test(read(at(f)))),
  );
  const iac = [
    ...(files.some((f) => /(^|\/)(Dockerfile|Containerfile)$/.test(f)) ? ['Container images'] : []),
    ...(composeFiles.length ? ['Compose'] : []),
    ...(files.some((f) => f.endsWith('.tf')) ? ['Terraform'] : []),
    ...(files.some((f) => /(^|\/)Chart\.yaml$/.test(f)) ? ['Helm'] : []),
    ...(files.some((f) => /\.ya?ml$/.test(f) && /^kind:\s*(Deployment|StatefulSet)/m.test(read(at(f))))
      ? ['Kubernetes']
      : []),
  ];
  const services = [
    ...new Set(
      composeFiles.flatMap((f) =>
        [...read(at(f)).matchAll(/^ {2}([a-z][a-z0-9-]*):\s*$/gm)].map((m) => m[1]),
      ),
    ),
  ];
  const specs = [
    ...files.filter((f) => /(^|\/)(openapi|swagger)[^/]*\.(json|ya?ml)$/i.test(f)),
    ...[
      ...new Set(
        files
          .filter((f) => /client\.config\.[cm]?[jt]s$/.test(f))
          .flatMap((f) =>
            [
              ...read(at(f)).matchAll(
                /url:\s*["'](https?:\/\/[^"']+(?:openapi|swagger|api-docs)[^"']*)["']/gi,
              ),
            ].map((m) => m[1]),
          ),
      ),
    ],
  ];
  const testFiles = files.filter((f) => TEST_FILE.test(path.basename(f)));
  // Locators live in tests or, better, in UI objects (pages, screens): count both.
  const uiFiles = files.filter(
    (f) =>
      TEST_FILE.test(path.basename(f)) ||
      /(^|\/)(ui|pages?|screens?)\/[^/]+\.[cm]?[jt]sx?$|\.(page|screen)\.[cm]?[jt]s$/.test(f),
  );
  const SEMANTIC =
    /getByTestId|getByRole|getByLabel|data-testid|data-test-id|accessibilityId|a11y\(|~[a-z][\w-]*['"]/;
  const testIds = uiFiles.filter((f) => SEMANTIC.test(read(at(f)))).length;
  const ciGate = files.some(
    (f) =>
      CI_FILES.some(([re]) => re.test(f)) &&
      /keystone gate|npm run (-s )?gate|ks -- rules audit/.test(read(at(f))),
  );
  return {
    name: path.basename(dir),
    files: files.length,
    languages,
    tools: [...tools]
      .map(([tool, evidence]) => ({ tool, evidence }))
      .sort((a, b) => a.tool.localeCompare(b.tool)),
    tests: { files: testFiles.length, uiFiles: uiFiles.length, withTestIds: testIds },
    ciGate,
    ciPii: files.some(
      (f) =>
        CI_FILES.some(([re]) => re.test(f)) && /keystone pii|pii-check|npm run (-s )?pii/.test(read(at(f))),
    ),
    ci,
    ciGates,
    iac,
    services,
    specs,
  };
}

/** Each detected tool placed in its capability branches of the landscape (every tool a peer, ADR 0019). */
export function placeTools(tools, landscape) {
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  return tools.map((t) => ({
    ...t,
    branches: landscape.branches
      .filter((b) => b.tools.some((x) => norm(x.name) === norm(t.tool)))
      .map((b) => b.name),
  }));
}
