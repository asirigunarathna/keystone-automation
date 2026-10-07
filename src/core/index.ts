/** Stable core contract. Changes here follow semver; breaking changes require an ADR. */
export const CORE_API_VERSION = '1.1.0';

export { FrameworkError } from './errors';
export { createLogger, type Logger, type LogLevel } from './logger';
export { deepMerge, type DeepPartial } from './util/merge';
export {
  defineClientConfig,
  type ClientConfig,
  type FrameworkConfig,
  type FrameworkSettings,
  type SustainabilitySettings,
} from './config/schema';
export { loadConfig, resetConfigCache, PROJECT_ROOT, CLIENTS_DIR } from './config/loader';
export { MODULE_STATUSES, type ModuleDescriptor, type ModuleStatus } from './module/contract';
export { defineModule, useModule, listModules } from './module/registry';
