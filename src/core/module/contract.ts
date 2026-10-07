import { LIFECYCLE_STATUSES, type LifecycleDescriptor, type LifecycleStatus } from '../lifecycle/descriptor';

/**
 * Lifecycle of a capability module:
 * experimental → stable → deprecated → retired.
 * Retired modules stay registered so callers get a clear error instead of a missing import.
 */
export const MODULE_STATUSES = LIFECYCLE_STATUSES;
export type ModuleStatus = LifecycleStatus;

export type ModuleDescriptor = LifecycleDescriptor;
