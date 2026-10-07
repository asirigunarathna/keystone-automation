/**
 * Lifecycle of a capability module:
 * experimental → stable → deprecated → retired.
 * Retired modules stay registered so callers get a clear error instead of a missing import.
 */
export const MODULE_STATUSES = ['experimental', 'stable', 'deprecated', 'retired'] as const;
export type ModuleStatus = (typeof MODULE_STATUSES)[number];

export interface ModuleDescriptor {
  /** Unique, kebab-case. Also the key under `modules` in client config. */
  readonly name: string;
  /** Semver of the module's public surface. */
  readonly version: string;
  readonly status: ModuleStatus;
  readonly description: string;
  /** Required for deprecated/retired modules: what to migrate to. */
  readonly replacedBy?: string;
}
