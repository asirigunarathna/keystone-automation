/**
 * Systems under test from the profile (#664): each profile system may name the catalogue entry that
 * runs it locally (`runs`); the generator writes compose/sut.yaml from those entries, with the
 * readiness probes npx keystone sut waits on. Versions are pinned in catalogue/systems.json, and a
 * floating tag (none, or latest) fails generation: a demo installed from zero must get the same bits.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

export const loadSystems = (root) =>
  JSON.parse(readFileSync(path.join(root, 'catalogue/systems.json'), 'utf8')).systems;

/** An image reference with a fixed version: a tag other than latest, or a digest. */
export const pinned = (image) => /@sha256:[0-9a-f]{64}$/.test(image) || /:(?!latest$)[^/:]+$/.test(image);

/**
 * The compose document for a profile: the services of every catalogue entry its systems run, each
 * once (two systems may share one entry), and the probes. Throws on an unknown entry or a floating tag.
 */
export function sutCompose(profile, catalogue) {
  const used = [...new Set(profile.systems.map((s) => s.runs).filter(Boolean))];
  const services = {};
  const probes = {};
  for (const id of used) {
    const entry = catalogue.find((e) => e.id === id);
    if (!entry)
      throw new Error(
        `System entry "${id}" is not in catalogue/systems.json (${catalogue.map((e) => e.id).join(', ')})`,
      );
    for (const [name, svc] of Object.entries(entry.services)) {
      if (!pinned(svc.image)) throw new Error(`${id}/${name}: image ${svc.image} is not pinned to a version`);
      services[name] = svc;
    }
    Object.assign(probes, entry.probes);
  }
  if (!used.length) return null;
  return { name: `${profile.client}-systems`, services, 'x-keystone-probes': probes };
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
