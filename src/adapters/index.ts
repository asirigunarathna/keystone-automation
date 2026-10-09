/** Shared adapters. Importing this registers them; client config decides which take part in a run. */
export { azureDevOps } from './ci/azure-devops';
export { githubActions } from './ci/github-actions';
export { gitlabCi } from './ci/gitlab';
export { jenkins } from './ci/jenkins';
export { slackNotifier } from './notifiers/slack';
export { teamsNotifier } from './notifiers/teams';
export { issueBundleReporter } from './reporters/issue-bundle';
export { jsonReporter } from './reporters/json';
