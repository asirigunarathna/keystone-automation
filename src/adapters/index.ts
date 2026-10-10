/** Shared adapters. Importing this registers them; client config decides which take part in a run. */
export { azureDevOps } from './ci/azure-devops';
export { githubActions } from './ci/github-actions';
export { gitlabCi } from './ci/gitlab';
export { jenkins } from './ci/jenkins';
export { slackNotifier } from './notifiers/slack';
export { teamsNotifier } from './notifiers/teams';
export { issueBundleReporter } from './reporters/issue-bundle';
export { jsonReporter } from './reporters/json';
export { onePasswordSecrets } from './secrets/onepassword';
export { awsSecretsManager } from './secrets/aws-secrets-manager';
export { azureKeyVault } from './secrets/azure-key-vault';
export { bitwardenSecrets } from './secrets/bitwarden';
export { gcpSecretManager } from './secrets/gcp-secret-manager';
export { hashicorpVault } from './secrets/hashicorp-vault';
export { macosKeychain } from './secrets/macos-keychain';
