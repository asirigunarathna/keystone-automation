/** Shared adapters. Importing this registers them; client config decides which take part in a run. */
export { githubActions } from './ci/github-actions';
export { issueBundleReporter } from './reporters/issue-bundle';
export { jsonReporter } from './reporters/json';
