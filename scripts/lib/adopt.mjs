/**
 * Adoption (#569): what a client already has, mapped to the capabilities they picked; their existing
 * suites ported into the Keystone framework as peers (ADR 0019: a suite keeps its tool, its results
 * join the Keystone run); and only what is missing installed. Pure: plans only, the CLI executes
 * each step after confirmation (scripts/adopt.mjs).
 */

const norm = (s) => s.toLowerCase().replaceAll(/[^a-z0-9]/g, '');

/** Each picked capability with the tool that serves it: one the client has, else Keystone's default. */
export function mapCapabilities(wants, detected, capabilities) {
  const have = new Map(detected.map((t) => [norm(t.tool), t]));
  const match = (name) =>
    [...have.entries()].find(
      ([k]) => k === norm(name) || k.startsWith(norm(name)) || norm(name).startsWith(k),
    )?.[1];
  return wants.map((key) => {
    const c = capabilities.find((x) => x.key === key);
    if (!c) return { capability: key, use: null, source: 'unknown capability', peers: [] };
    const own = match(c.defaultTool.split(/[ +(;,]/)[0]);
    // Every alternative the client already runs stays a peer (ADR 0019), even beside the default.
    const peers = (c.alternatives ?? [])
      .map((a) => ({ tool: match(a.tool)?.tool, evidence: match(a.tool)?.evidence, when: a.when }))
      .filter((p) => p.tool && p.tool !== own?.tool);
    if (own) return { capability: key, use: own.tool, source: 'in place', evidence: own.evidence, peers };
    if (peers.length)
      return {
        capability: key,
        use: peers[0].tool,
        source: 'in place, kept as a peer',
        evidence: peers[0].evidence,
        peers: peers.slice(1),
      };
    return {
      capability: key,
      use: c.defaultTool,
      source: c.status === 'built' ? 'Keystone default' : `planned in Keystone (${c.status})`,
      peers: [],
    };
  });
}

/** The wrapper config a ported Cypress project runs with: the team's config plus the bridge (#72). */
export const NATIVE_CYPRESS_CONFIG = 'keystone.cypress.config.cjs';
export const nativeCypressConfig = (
  config,
) => `// Written by keystone adopt (#72): the team's ${config} plus Keystone's Cypress bridge.
const { keystoneCypress } = require('@keystone/runtime/cypress');
const loaded = require('./${config}');
const base = loaded.default ?? loaded;
module.exports = {
  ...base,
  e2e: {
    ...base.e2e,
    setupNodeEvents(on, config) {
      keystoneCypress(on);
      return base.e2e?.setupNodeEvents ? base.e2e.setupNodeEvents(on, config) : config;
    },
  },
};
`;

/**
 * How each kind of existing suite runs inside the framework and how its results join the run:
 * the command (paths relative to the framework) and the import format of `keystone import`.
 */
const RUNNERS = {
  newman: {
    tool: 'Postman/Newman',
    find: (files) => files.filter((f) => f.endsWith('.postman_collection.json')),
    run: (dir, f, out) => `newman run ${dir}/${f} --reporters cli,junit --reporter-junit-export ${out}.xml`,
    results: 'junit',
    install: { what: 'newman', kind: 'npm', package: 'newman' },
  },
  // SuperTest is an assertion library: its suite runs under the team's own test runner (Vitest, Jest or
  // Mocha, read from package.json), from inside its project, reporting JUnit (#639).
  supertest: {
    tool: 'SuperTest',
    find: (files, read) =>
      files.filter(
        (f) => /(^|\/)package\.json$/.test(f) && !f.includes('node_modules/') && /"supertest"/.test(read(f)),
      ),
    meta: (f, read) => {
      const text = read(f);
      return { runner: ['vitest', 'jest', 'mocha'].find((t) => new RegExp(`"${t}"`).test(text)) ?? 'jest' };
    },
    run: (dir, f, out, meta) => {
      const project = `${dir}/${f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '.'}`;
      const deps = '([ -d node_modules ] || npm ci --ignore-scripts --no-audit --no-fund)';
      const xml = `"$OLDPWD/${out}.xml"`;
      const test = {
        vitest: `npx vitest run --reporter=default --reporter=junit --outputFile.junit=${xml}`,
        jest: `npm i --no-save --no-audit --no-fund jest-junit && JEST_JUNIT_OUTPUT_FILE=${xml} npx jest --ci --reporters=default --reporters=jest-junit`,
        mocha: `npm i --no-save --no-audit --no-fund mocha-junit-reporter && npx mocha --reporter mocha-junit-reporter --reporter-options mochaFile=${xml}`,
      }[meta?.runner ?? 'jest'];
      return `(cd ${project} && ${deps} && ${test})`;
    },
    results: 'junit',
  },
  // A Bruno collection is a folder with bruno.json; bru runs from inside it (#639).
  bruno: {
    tool: 'Bruno',
    find: (files) => files.filter((f) => /(^|\/)bruno\.json$/.test(f)),
    run: (dir, f, out) => {
      const collection = `${dir}/${f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '.'}`;
      return `(cd ${collection} && bru run --reporter-json "$OLDPWD/${out}.json")`;
    },
    results: 'bruno',
    install: { what: '@usebruno/cli', kind: 'npm', package: '@usebruno/cli' },
  },
  cypress: {
    tool: 'Cypress',
    find: (files) => {
      const config = files.find((f) => /(^|\/)cypress\.config\.[cm]?[jt]s$/.test(f));
      if (!config) return [];
      const base = config.includes('/') ? config.slice(0, config.lastIndexOf('/') + 1) : '';
      return files.filter(
        (f) =>
          f === config ||
          (f.startsWith(`${base}cypress/`) && !f.includes('/videos/') && !f.includes('/screenshots/')),
      );
    },
    entry: (files) => files.find((f) => /cypress\.config\./.test(f)),
    // A JavaScript config runs through Keystone's native bridge (#72, P3) via a wrapper config that
    // keeps the team's own file; a TypeScript config reports JUnit for import.
    native: (f) => /\.c?js$/.test(f),
    run: (dir, f, out) => {
      const project = `${dir}/${f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '.'}`;
      return /\.c?js$/.test(f)
        ? `cypress run --project ${project} --config-file ${NATIVE_CYPRESS_CONFIG}`
        : `cypress run --project ${project} --reporter junit --reporter-options mochaFile=${out}-[hash].xml`;
    },
    results: 'junit',
    install: { what: 'cypress', kind: 'npm', package: 'cypress' },
  },
  k6: {
    tool: 'k6',
    find: (files, read) => files.filter((f) => /\.(js|ts)$/.test(f) && /from ['"]k6/.test(read(f))),
    run: (dir, f, out) => `k6 run --summary-export ${out}.json ${dir}/${f}`,
    results: 'k6',
    install: {
      what: 'k6',
      kind: 'system',
      command: {
        darwin: 'brew install k6',
        linux: 'see https://grafana.com/docs/k6/latest/set-up/install-k6/',
      },
    },
  },
  robot: {
    tool: 'Robot Framework',
    find: (files) => files.filter((f) => f.endsWith('.robot')),
    run: (dir, f, out) => `robot --xunit ${out}.xml --output NONE --report NONE --log NONE ${dir}/${f}`,
    results: 'junit',
    install: {
      what: 'robotframework',
      kind: 'system',
      command: { darwin: 'pipx install robotframework', linux: 'pipx install robotframework' },
    },
  },
  pytest: {
    tool: 'pytest',
    find: (files) => files.filter((f) => /(^|\/)(test_[^/]+|[^/]+_test)\.py$/.test(f)),
    run: (dir, f, out) => `pytest ${dir}/${f} --junitxml=${out}.xml`,
    results: 'junit',
    install: {
      what: 'pytest',
      kind: 'system',
      command: { darwin: 'pipx install pytest', linux: 'pipx install pytest' },
    },
  },
  jmeter: {
    tool: 'JMeter',
    find: (files) => files.filter((f) => f.endsWith('.jmx')),
    run: (dir, f, out) => `jmeter -n -t ${dir}/${f} -l ${out}.jtl`,
    results: null,
    install: {
      what: 'jmeter',
      kind: 'system',
      command: { darwin: 'brew install jmeter', linux: 'see https://jmeter.apache.org/download_jmeter.cgi' },
    },
  },
};

/** The existing suites in a repository, by runner, with the files that make each up. */
export function findSuites(repo, files, read) {
  return Object.entries(RUNNERS).flatMap(([runner, r]) => {
    const found = r.find(files, read);
    if (!found.length) return [];
    // A Cypress project is one suite; collections, scripts and plans are one suite each; a Bruno
    // collection carries every file of its folder.
    const entries = runner === 'cypress' ? [r.entry(found)] : found;
    const folder = (f) => (f.includes('/') ? f.slice(0, f.lastIndexOf('/') + 1) : '');
    return entries.map((entry) => ({
      runner,
      tool: r.tool,
      repo,
      entry,
      ...(r.meta ? { meta: r.meta(entry, read) } : {}),
      files:
        runner === 'cypress'
          ? found
          : runner === 'bruno'
            ? files.filter((f) => f.startsWith(folder(entry)) && /\.(bru|json)$/.test(f))
            : [entry],
    }));
  });
}

const slug = (s) =>
  s
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-|-$/g, '');

/**
 * Port plan: each suite copied to suites/<runner>/<repo>/ in the framework, a package script
 * `suite:<name>` that runs it in its tool, and `keystone import` that brings its results into the
 * run summary. A suite whose results Keystone cannot import yet says so.
 */
export function portPlan(suites) {
  const names = new Set();
  return suites.map((s) => {
    // A Cypress project is named after its repository; a collection, script or plan after its file.
    const leaf = s.entry
      .split('/')
      .pop()
      .replace(/\.(postman_collection\.json|[^.]+)$/, '');
    // A Bruno collection or SuperTest project is named after its folder, not its bruno.json or package.json.
    const folderName = s.entry.includes('/') ? s.entry.split('/').at(-2) : s.repo;
    let name = slug(
      s.runner === 'cypress'
        ? `${s.runner}-${s.repo}`
        : s.runner === 'bruno' || s.runner === 'supertest'
          ? `${s.runner}-${s.repo}-${folderName}`
          : `${s.runner}-${s.repo}-${leaf}`,
    );
    for (let i = 2; names.has(name); i++) name = `${name}-${i}`;
    names.add(name);
    const dir = `suites/${s.runner}/${slug(s.repo)}`;
    const out = `reports/ported/${name}`;
    const r = RUNNERS[s.runner];
    const run = r.run(dir, s.entry, out, s.meta);
    const native = r.native?.(s.entry) ?? false;
    const importStep =
      !native && r.results
        ? `keystone import ${r.results} ${s.runner === 'cypress' ? `${out}-*.xml` : `${out}.${r.results === 'k6' || r.results === 'bruno' ? 'json' : 'xml'}`} --name ${name}`
        : null;
    return {
      name,
      tool: s.tool,
      runner: s.runner,
      from: s.repo,
      to: dir,
      files: s.files,
      // Results are imported whether the suite passed or failed; the suite's own exit code is kept.
      script: importStep ? `${run}; s=$?; ${importStep}; exit $s` : run,
      results: native
        ? 'native bridge (P3): steps, tags, retries, evidence'
        : r.results
          ? `imported as ${r.results}`
          : 'not imported yet: Keystone reads JUnit, k6 and ZAP results',
      // Files the port writes beside the copied suite.
      extra: native
        ? [
            {
              path: `${s.entry.includes('/') ? s.entry.slice(0, s.entry.lastIndexOf('/') + 1) : ''}${NATIVE_CYPRESS_CONFIG}`,
              content: nativeCypressConfig(s.entry.split('/').pop()),
            },
          ]
        : [],
    };
  });
}

/** Toolchains a capability or a ported suite needs on the machine. */
const NEEDS = {
  performance: ['docker'],
  security: ['docker'],
  render: ['docker'],
  mobile: ['java', 'android-sdk'],
  'mobile-performance': ['android-sdk'],
  email: ['docker'],
};
const SYSTEM = {
  docker: {
    what: 'Docker-compatible engine',
    command: { darwin: 'brew install --cask orbstack', linux: 'see https://docs.docker.com/engine/install/' },
  },
  java: {
    what: 'Java 17+',
    command: { darwin: 'brew install openjdk@21', linux: 'sudo apt-get install -y openjdk-21-jdk' },
  },
  'android-sdk': {
    what: 'Android SDK command-line tools',
    command: {
      darwin: 'brew install --cask android-commandlinetools',
      linux: 'see https://developer.android.com/studio#command-line-tools-only',
    },
  },
  xcode: {
    what: 'Xcode',
    command: { darwin: 'install Xcode from the App Store, then sudo xcodebuild -runFirstLaunch' },
  },
};

/**
 * Install plan: only what is missing. npm packages go into the framework's dev dependencies;
 * system toolchains are shown with the command for the platform, run only on confirmation.
 */
export function installPlan({ mapping, ports, toolchains, devDependencies, platform, iosWanted = false }) {
  const steps = [];
  const add = (step) => steps.some((s) => s.what === step.what) || steps.push(step);
  for (const p of ports) {
    const i = RUNNERS[p.runner].install;
    const present = i.kind === 'npm' ? i.package in devDependencies : Boolean(toolchains[i.what]);
    add({
      what: i.what,
      why: `runs the ported ${p.tool} suite ${p.name}`,
      kind: i.kind,
      present,
      command:
        i.kind === 'npm' ? `npm install --save-dev ${i.package}` : (i.command[platform] ?? i.command.linux),
    });
  }
  for (const m of mapping)
    for (const need of NEEDS[m.capability] ?? [])
      add({
        what: need,
        why: `${m.capability} (${m.use})`,
        kind: 'system',
        present: Boolean(toolchains[need]),
        command: SYSTEM[need].command[platform] ?? SYSTEM[need].command.linux,
      });
  if (iosWanted)
    add({
      what: 'xcode',
      why: 'mobile on iOS',
      kind: 'system',
      present: Boolean(toolchains.xcode),
      command: SYSTEM.xcode.command.darwin,
    });
  return steps;
}
