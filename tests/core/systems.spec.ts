import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// The systems catalogue is IP like the generator: present in the Keystone repo, absent in client exports.
const lib = path.join(PROJECT_ROOT, 'scripts/lib/systems.mjs');
test.skip(!fs.existsSync(lib), 'generator not shipped in client exports');
const load = async () => import(pathToFileURL(lib).href);
const profile = (systems: object[]) => ({ client: 'demo-co', systems });

test.describe('systems under test from the profile (#664)', () => {
  test('every catalogue image is pinned; latest or no tag is not', async () => {
    const { loadSystems, pinned } = await load();
    for (const e of loadSystems(PROJECT_ROOT))
      for (const [name, svc] of Object.entries((e.services ?? {}) as Record<string, { image: string }>))
        expect(pinned(svc.image), `${e.id}/${name}`).toBe(true);
    expect([pinned('nginx'), pinned('nginx:latest'), pinned('reg:5000/app'), pinned('app:1.2.3')]).toEqual([
      false,
      false,
      false,
      true,
    ]);
    expect(pinned(`app@sha256:${'a'.repeat(64)}`)).toBe(true);
    // Suffixed tags float too, and an unset version leaves an empty one.
    expect([pinned('demo:latest-ad'), pinned('demo:-ad'), pinned('demo:3.1.0-ad')]).toEqual([
      false,
      false,
      true,
    ]);
  });

  test('two systems on one entry run it once; unknown entries and floating tags stop generation', async () => {
    const { sutCompose, unrun, loadSystems } = await load();
    const catalogue = loadSystems(PROJECT_ROOT);
    const doc = sutCompose(
      profile([
        { name: 'forge-web', kind: 'web', runs: 'gitea' },
        { name: 'forge-api', kind: 'api', runs: 'gitea' },
        { name: 'orders', kind: 'api', runs: 'petstore' },
        { name: 'app', kind: 'mobile' },
        { name: 'partner-api', kind: 'api' },
      ]),
      catalogue,
    );
    expect(Object.keys(doc.services).sort()).toEqual(['forge', 'forge-mail', 'petstore']);
    expect(doc['x-keystone-probes'].forge).toBe('http://localhost:3300/api/v1/version');
    expect(
      unrun(
        profile([
          { name: 'partner-api', kind: 'api' },
          { name: 'app', kind: 'mobile' },
        ]),
      ),
    ).toEqual(['partner-api']);
    expect(sutCompose(profile([{ name: 'x', kind: 'web' }]), catalogue)).toBeNull();
    expect(() => sutCompose(profile([{ name: 'x', kind: 'web', runs: 'nope' }]), catalogue)).toThrow(
      /not in catalogue/,
    );
    const floating = [{ id: 'f', services: { s: { image: 'nginx:latest' } }, probes: {} }];
    expect(() => sutCompose(profile([{ name: 'x', kind: 'web', runs: 'f' }]), floating)).toThrow(
      /not pinned/,
    );
  });

  test('the written YAML is what Docker Compose reads back, probes included', async () => {
    const cli = spawnSync('docker', ['compose', 'version'], { encoding: 'utf8' });
    test.skip(cli.status !== 0, 'no container runtime with compose on this machine');
    const { sutCompose, toYaml, loadSystems } = await load();
    const doc = sutCompose(
      profile([
        { name: 'shop', kind: 'web', runs: 'juice-shop' },
        { name: 'forge-web', kind: 'web', runs: 'gitea' },
      ]),
      loadSystems(PROJECT_ROOT),
    );
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sut-'));
    const file = path.join(dir, 'sut.yaml');
    fs.writeFileSync(file, `# generated${toYaml(doc)}\n`);
    const read = spawnSync('docker', ['compose', '-f', file, 'config', '--format', 'json'], {
      encoding: 'utf8',
    });
    expect(read.status, read.stderr).toBe(0);
    const parsed = JSON.parse(read.stdout);
    expect(parsed['x-keystone-probes']).toEqual(doc['x-keystone-probes']);
    expect(parsed.services.forge.environment.GITEA__database__DB_TYPE).toBe('sqlite3');
    expect(parsed.services.forge.depends_on).toHaveProperty('forge-mail');
    expect(parsed.services.shop.image).toBe('bkimminich/juice-shop:v20.2.0');
  });

  test('the Astronomy Shop bundle is pinned only with the Keystone layer: upstream 3.1.0 alone floats (I-037)', async () => {
    const { bundleImages, readEnv, pinned, sutCompose, loadSystems } = await load();
    const dir = path.join(PROJECT_ROOT, 'catalogue/systems/astronomy');
    const compose = ['compose.yaml', 'compose.observability.yaml', 'keystone.override.yaml'].map((f) =>
      path.join(dir, f),
    );
    const upstream = bundleImages(compose, readEnv([path.join(dir, 'upstream.env')]));
    expect(upstream).toContain('ghcr.io/open-telemetry/demo:latest-frontend');
    expect(upstream.filter((i: string) => !pinned(i)).length).toBeGreaterThan(10);
    const layered = bundleImages(
      compose,
      readEnv([path.join(dir, 'upstream.env'), path.join(dir, 'keystone.env')]),
    );
    expect(layered).toContain('ghcr.io/open-telemetry/demo:3.1.0-frontend');
    expect(layered.filter((i: string) => !pinned(i))).toEqual([]);
    const doc = sutCompose(
      profile([{ name: 'shop', kind: 'web', runs: 'astronomy' }]),
      loadSystems(PROJECT_ROOT),
      PROJECT_ROOT,
    );
    expect(doc.include).toEqual([
      {
        path: [
          'astronomy/compose.yaml',
          'astronomy/compose.observability.yaml',
          'astronomy/keystone.override.yaml',
        ],
        env_file: ['astronomy/upstream.env', 'astronomy/keystone.env'],
        project_directory: 'astronomy',
      },
    ]);
    expect(doc.bundles).toEqual(['astronomy']);
  });

  test('no file a bundle references is git-ignored: an ignored .env vanished from CI once (I-049)', async () => {
    const { loadSystems } = await load();
    for (const e of loadSystems(PROJECT_ROOT).filter((x: { bundle?: unknown }) => x.bundle)) {
      const files = [...e.bundle.compose, ...e.bundle.env].map(
        (f: string) => `catalogue/systems/${e.bundle.dir}/${f}`,
      );
      for (const f of files) {
        expect(fs.existsSync(path.join(PROJECT_ROOT, f)), f).toBe(true);
        const ignored = spawnSync('git', ['check-ignore', '-q', f], { cwd: PROJECT_ROOT });
        expect(ignored.status, `${f} is ignored by git and would not be committed`).not.toBe(0);
      }
    }
  });
});
