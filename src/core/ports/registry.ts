import { FrameworkError } from '../errors';
import { createLogger } from '../logger';
import type { FrameworkConfig } from '../config/schema';
import { guardUse, validateDescriptor, type LifecycleSubject } from '../lifecycle/descriptor';
import {
  PORT_KINDS,
  type AdapterDescriptor,
  type AdapterInfo,
  type PortKind,
  type PortMap,
  type SecretsProvider,
} from './contracts';

const registry = new Map<string, AdapterDescriptor>();
const SUBJECT: LifecycleSubject = { code: 'ADAPTER', label: 'Adapter' };

/** Registers an adapter. Shared adapters live in src/adapters, client-only ones in clients/<name>/adapters. */
export function defineAdapter<K extends PortKind>(descriptor: AdapterDescriptor<K>): AdapterDescriptor<K> {
  validateDescriptor(descriptor, SUBJECT);
  const { name, version, kind } = descriptor;
  if (!PORT_KINDS.includes(kind)) {
    throw new FrameworkError(`Adapter "${name}" has unknown kind "${kind}"`, 'ADAPTER_INVALID');
  }
  const existing = registry.get(name);
  if (existing && (existing.version !== version || existing.kind !== kind)) {
    throw new FrameworkError(
      `Adapter "${name}" registered twice (${existing.kind}@${existing.version}, ${kind}@${version})`,
      'ADAPTER_CONFLICT',
    );
  }
  registry.set(name, Object.freeze({ ...descriptor }) as AdapterDescriptor);
  return descriptor;
}

export const listAdapters = (): AdapterInfo[] =>
  [...registry.values()].map(({ name, kind, version, status, description, replacedBy }) => ({
    name,
    kind,
    version,
    status,
    description,
    replacedBy,
  }));

type AdapterConfig = Pick<FrameworkConfig, 'adapters'> & Partial<FrameworkConfig>;

/** Process env as the fallback secrets source, so adapters work before any secrets adapter is configured. */
export const envSecrets = (): SecretsProvider => ({ get: (key) => process.env[key] });

/** Guards and creates one adapter by name; throws if it is unknown, retired, disabled or of another kind. */
export function useAdapter<K extends PortKind>(
  kind: K,
  name: string,
  config: AdapterConfig,
  secrets: SecretsProvider = envSecrets(),
): PortMap[K] {
  const descriptor = registry.get(name);
  if (!descriptor) throw new FrameworkError(`Adapter "${name}" is not registered`, 'ADAPTER_NOT_FOUND');
  if (descriptor.kind !== kind) {
    throw new FrameworkError(
      `Adapter "${name}" is a ${descriptor.kind} adapter, not ${kind}`,
      'ADAPTER_KIND_MISMATCH',
    );
  }
  const settings = config.adapters[name];
  guardUse(descriptor, settings?.enabled !== false, SUBJECT);
  return descriptor.create({
    config: config as FrameworkConfig,
    options: settings?.options ?? {},
    secrets,
    log: createLogger(`adapter:${name}`),
  }) as PortMap[K];
}

export interface ResolvedAdapter<K extends PortKind> {
  name: string;
  port: PortMap[K];
}

/** Every adapter of `kind` the client config turns on, in config order. */
export function resolveAdapters<K extends PortKind>(
  kind: K,
  config: AdapterConfig,
  secrets?: SecretsProvider,
): ResolvedAdapter<K>[] {
  return Object.entries(config.adapters)
    .filter(([name, settings]) => settings.enabled && registry.get(name)?.kind === kind)
    .map(([name]) => ({ name, port: useAdapter(kind, name, config, secrets) }));
}

/** Fails fast when client config names an adapter nothing registered (usually a typo or a missing import). */
export function assertAdaptersKnown(config: AdapterConfig): void {
  const unknown = Object.keys(config.adapters).filter((name) => !registry.has(name));
  if (unknown.length) {
    throw new FrameworkError(
      `Client config names unregistered adapter(s): ${unknown.join(', ')}`,
      'ADAPTER_NOT_FOUND',
    );
  }
}

/** Chains the configured secrets adapters in order, falling back to process env. */
export function resolveSecrets(config: AdapterConfig): SecretsProvider {
  const fallback = envSecrets();
  const providers = [...resolveAdapters('secrets', config, fallback).map((a) => a.port), fallback];
  return {
    async get(key) {
      for (const provider of providers) {
        const value = await provider.get(key);
        if (value !== undefined) return value;
      }
      return undefined;
    },
  };
}
