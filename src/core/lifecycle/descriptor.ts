import { FrameworkError } from '../errors';
import { createLogger } from '../logger';

/**
 * Lifecycle shared by capability modules and adapters:
 * experimental → stable → deprecated → retired.
 * Retired entries stay registered so callers get a clear error instead of a missing import.
 */
export const LIFECYCLE_STATUSES = ['experimental', 'stable', 'deprecated', 'retired'] as const;
export type LifecycleStatus = (typeof LIFECYCLE_STATUSES)[number];

export interface LifecycleDescriptor {
  /** Unique, kebab-case. Also the key in client config. */
  readonly name: string;
  /** Semver of the public surface. */
  readonly version: string;
  readonly status: LifecycleStatus;
  readonly description: string;
  /** Required when deprecated/retired: what to migrate to. */
  readonly replacedBy?: string;
}

/** Error code prefix and wording for the kind of entry being checked. */
export interface LifecycleSubject {
  code: 'MODULE' | 'ADAPTER';
  label: 'Module' | 'Adapter';
}

const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const warned = new Set<string>();
const log = createLogger('lifecycle');

export function validateDescriptor(d: LifecycleDescriptor, { code, label }: LifecycleSubject): void {
  const { name, version, status, replacedBy } = d;
  if (!/^[a-z][a-z0-9-]*$/.test(name)) {
    throw new FrameworkError(`${label} name "${name}" must be kebab-case`, `${code}_INVALID`);
  }
  if (!SEMVER.test(version)) {
    throw new FrameworkError(`${label} "${name}" has invalid version "${version}"`, `${code}_INVALID`);
  }
  if (!LIFECYCLE_STATUSES.includes(status)) {
    throw new FrameworkError(`${label} "${name}" has invalid status "${status}"`, `${code}_INVALID`);
  }
  if ((status === 'deprecated' || status === 'retired') && !replacedBy) {
    throw new FrameworkError(`${label} "${name}" is ${status} but declares no replacedBy`, `${code}_INVALID`);
  }
}

/** Blocks retired/disabled entries and warns once per run on deprecated ones. */
export function guardUse(d: LifecycleDescriptor, enabled: boolean, { code, label }: LifecycleSubject): void {
  if (d.status === 'retired') {
    throw new FrameworkError(
      `${label} "${d.name}" is retired; use "${d.replacedBy}" instead`,
      `${code}_RETIRED`,
    );
  }
  if (!enabled) {
    throw new FrameworkError(`${label} "${d.name}" is disabled in client config`, `${code}_DISABLED`);
  }
  const key = `${code}:${d.name}`;
  if (d.status === 'deprecated' && !warned.has(key)) {
    warned.add(key);
    log.warn(`${label} "${d.name}" is deprecated; migrate to "${d.replacedBy}"`);
  }
}
