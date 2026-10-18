/**
 * Systems under test from the profile (#664): each profile system may name the catalogue entry that
 * runs it locally (`runs`); the generator writes compose/sut.yaml from those entries, with the
 * readiness probes npx keystone sut waits on. Versions are pinned in catalogue/systems.json, and a
 * floating tag (none, or latest) fails generation: a demo installed from zero must get the same bits.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const loadSystems = (root) =>
  JSON.parse(readFileSync(path.join(root, 'catalogue/systems.json'), 'utf8')).systems;

/**
 * An image reference with a fixed version: a digest, or a tag that is neither latest, nor latest-…
 * (suffixed tags like demo:latest-ad float too), nor empty before a suffix (an unset ${VERSION}-ad).
 */
export const pinned = (image) =>
  /@sha256:[0-9a-f]{64}$/.test(image) || /:(?!latest(?:$|-))(?!-)[^/:]+$/.test(image);

/** KEY=value lines of env files, later files winning, as compose reads them. */
export function readEnv(files) {
  const env = {};
  for (const f of files)
    for (const line of readFileSync(f, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
      if (m) env[m[1]] = m[2].trim().replace(/^(['"])(.*)\1$/, '$2');
    }
  return env;
}

/** Image references in compose files with ${VAR} and ${VAR:-default} resolved from env. */
export function bundleImages(composeFiles, env) {
  const images = [];
  for (const f of composeFiles)
    for (const m of readFileSync(f, 'utf8').matchAll(/^\s*image:\s*["']?([^"'\s#]+)/gm))
      images.push(
        m[1].replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)(?::?-([^}]*))?\}/g, (_, k, d) => env[k] ?? d ?? ''),
      );
  return images;
}

/**
 * The compose document for a profile: the services of every catalogue entry its systems run, each
 * once (two systems may share one entry), and the probes. Throws on an unknown entry or a floating tag.
 */
export function sutCompose(profile, catalogue, root = null) {
  const used = [...new Set(profile.systems.map((s) => s.runs).filter(Boolean))];
  const services = {};
  const probes = {};
  const include = [];
  const bundles = [];
  for (const id of used) {
    const entry = catalogue.find((e) => e.id === id);
    if (!entry)
      throw new Error(
        `System entry "${id}" is not in catalogue/systems.json (${catalogue.map((e) => e.id).join(', ')})`,
      );
    if (entry.bundle) {
      // A vendored bundle (upstream compose files kept as released, Keystone's layer on top): copied to
      // compose/<dir>/ and included. Its images are checked after resolving its env files, so an
      // upstream .env that floats (OpenTelemetry Demo 3.1.0 ships DEMO_VERSION=latest) cannot pass.
      const b = entry.bundle;
      if (root) {
        const dir = path.join(root, 'catalogue/systems', b.dir);
        const env = readEnv(b.env.map((f) => path.join(dir, f)).filter((f) => existsSync(f)));
        for (const image of bundleImages(
          b.compose.map((f) => path.join(dir, f)),
          env,
        ))
          if (!pinned(image)) throw new Error(`${id}: image ${image} is not pinned to a version`);
      }
      include.push({
        path: b.compose.map((f) => `${b.dir}/${f}`),
        env_file: b.env.map((f) => `${b.dir}/${f}`),
        project_directory: b.dir,
      });
      bundles.push(b.dir);
    }
    for (const [name, svc] of Object.entries(entry.services ?? {})) {
      if (!pinned(svc.image)) throw new Error(`${id}/${name}: image ${svc.image} is not pinned to a version`);
      services[name] = svc;
    }
    Object.assign(probes, entry.probes);
  }
  if (!used.length) return null;
  const doc = {
    name: `${profile.client}-systems`,
    ...(include.length ? { include } : {}),
    services,
    'x-keystone-probes': probes,
  };
  // Bundles to copy beside sut.yaml; not part of the compose document.
  Object.defineProperty(doc, 'bundles', { value: bundles, enumerable: false });
  return doc;
}

/** Systems that tests reach but nothing here runs: they must be reachable some other way. */
export const unrun = (profile) =>
  profile.systems.filter((s) => !s.runs && ['web', 'api'].includes(s.kind)).map((s) => s.name);

/** A small YAML writer for plain data: maps, lists, strings (always quoted), numbers and booleans. */
export function toYaml(value, indent = '') {
  const scalar = (v) => (typeof v === 'string' ? JSON.stringify(v) : String(v));
  if (Array.isArray(value)) {
    if (!value.length) return ' []';
    return value
      .map((v) =>
        v !== null && typeof v === 'object'
          ? `\n${indent}-${toYaml(v, `${indent}  `).replace(/^\n\s*/, ' ')}`
          : `\n${indent}- ${scalar(v)}`,
      )
      .join('');
  }
  if (value !== null && typeof value === 'object') {
    const keys = Object.keys(value);
    if (!keys.length) return ' {}';
    return keys
      .map((k) => {
        const v = value[k];
        const key = /^[A-Za-z0-9_.-]+$/.test(k) ? k : JSON.stringify(k);
        return v !== null && typeof v === 'object'
          ? `\n${indent}${key}:${toYaml(v, `${indent}  `)}`
          : `\n${indent}${key}: ${scalar(v)}`;
      })
      .join('');
  }
  return ` ${scalar(value)}`;
}
