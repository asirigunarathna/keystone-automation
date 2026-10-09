/**
 * Where a Keystone tool works (ADR 0015): the Keystone repo (clients/<name>/) or a client framework
 * repository with its workspace at the root. The `keystone` CLI of @keystone/runtime sets
 * KEYSTONE_ROOT to the client project; in the Keystone repo it defaults to the repo.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';

export const projectRoot = process.env.KEYSTONE_ROOT
  ? path.resolve(process.env.KEYSTONE_ROOT)
  : path.resolve(import.meta.dirname, '../..');
export const singleClient = existsSync(path.join(projectRoot, 'client.config.ts'));
/** A client's workspace: the project itself in a client framework, clients/<name> in the Keystone repo. */
export const clientDir = (client = '') =>
  singleClient ? projectRoot : path.join(projectRoot, 'clients', client);
