import { FrameworkError } from '../errors';
import { createLogger } from '../logger';
import type { FrameworkConfig } from '../config/schema';
import { MODULE_STATUSES, type ModuleDescriptor } from './contract';

const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const registry = new Map<string, ModuleDescriptor>();
const warned = new Set<string>();
const log = createLogger('modules');

export function defineModule<T extends ModuleDescriptor>(descriptor: T): T {
  const { name, version, status, replacedBy } = descriptor;
  if (!/^[a-z][a-z0-9-]*$/.test(name)) {
    throw new FrameworkError(`Module name "${name}" must be kebab-case`, 'MODULE_INVALID');
  }
  if (!SEMVER.test(version)) {
    throw new FrameworkError(`Module "${name}" has invalid version "${version}"`, 'MODULE_INVALID');
  }
  if (!MODULE_STATUSES.includes(status)) {
    throw new FrameworkError(`Module "${name}" has invalid status "${status}"`, 'MODULE_INVALID');
  }
  if ((status === 'deprecated' || status === 'retired') && !replacedBy) {
    throw new FrameworkError(`Module "${name}" is ${status} but declares no replacedBy`, 'MODULE_INVALID');
  }
  const existing = registry.get(name);
  if (existing && existing.version !== version) {
    throw new FrameworkError(
      `Module "${name}" registered twice with different versions (${existing.version}, ${version})`,
      'MODULE_CONFLICT',
    );
  }
  registry.set(name, Object.freeze({ ...descriptor }));
  return descriptor;
}

/** Guards every use of a module: blocks retired/disabled modules, warns once on deprecated ones. */
export function useModule(name: string, config?: Pick<FrameworkConfig, 'modules'>): ModuleDescriptor {
  const descriptor = registry.get(name);
  if (!descriptor) throw new FrameworkError(`Module "${name}" is not registered`, 'MODULE_NOT_FOUND');

  if (descriptor.status === 'retired') {
    throw new FrameworkError(
      `Module "${name}" is retired; use "${descriptor.replacedBy}" instead`,
      'MODULE_RETIRED',
    );
  }
  if (config?.modules[name]?.enabled === false) {
    throw new FrameworkError(`Module "${name}" is disabled in client config`, 'MODULE_DISABLED');
  }
  if (descriptor.status === 'deprecated' && !warned.has(name)) {
    warned.add(name);
    log.warn(`Module "${name}" is deprecated; migrate to "${descriptor.replacedBy}"`);
  }
  return descriptor;
}

export const listModules = (): ModuleDescriptor[] => [...registry.values()];
