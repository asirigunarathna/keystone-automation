import { FrameworkError } from '../errors';
import type { FrameworkConfig } from '../config/schema';
import { guardUse, validateDescriptor, type LifecycleSubject } from '../lifecycle/descriptor';
import { satisfies } from '../lifecycle/semver';
import type { ModuleDescriptor } from './contract';

const registry = new Map<string, ModuleDescriptor>();
const SUBJECT: LifecycleSubject = { code: 'MODULE', label: 'Module' };

export function defineModule<T extends ModuleDescriptor>(descriptor: T): T {
  validateDescriptor(descriptor, SUBJECT);
  const { name, version } = descriptor;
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

/**
 * Guards every use of a module: blocks retired/disabled modules and versions outside the client's
 * pinned range, warns once on deprecated ones.
 */
export function useModule(name: string, config?: Pick<FrameworkConfig, 'modules'>): ModuleDescriptor {
  const descriptor = registry.get(name);
  if (!descriptor) throw new FrameworkError(`Module "${name}" is not registered`, 'MODULE_NOT_FOUND');
  const settings = config?.modules[name];
  guardUse(descriptor, settings?.enabled !== false, SUBJECT);
  if (settings?.version && !satisfies(descriptor.version, settings.version)) {
    throw new FrameworkError(
      `Module "${name}" is ${descriptor.version}; client config pins ${settings.version}`,
      'MODULE_VERSION_MISMATCH',
    );
  }
  return descriptor;
}

export const listModules = (): ModuleDescriptor[] => [...registry.values()];
