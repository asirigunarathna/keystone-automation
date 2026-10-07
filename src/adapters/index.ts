/** Shared adapters. Importing this registers them; client config decides which take part in a run. */
export { githubActions } from './ci/github-actions';
export { jsonReporter } from './reporters/json';
