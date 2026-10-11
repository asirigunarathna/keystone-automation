import { defineAdapter } from '@core';

/**
 * Gitea and Forgejo Actions (open source, self-hosted forges): GitHub-compatible workflows, so the
 * GitHub Actions template runs unchanged; detection and run links are their own.
 */
export const giteaActions = defineAdapter({
  name: 'gitea-actions',
  kind: 'ci',
  version: '1.0.0',
  status: 'experimental',
  description: 'Detects Gitea and Forgejo Actions runs (open source forges; GitHub-compatible workflows).',
  create: () => ({
    detect() {
      const env = process.env;
      if (env.GITEA_ACTIONS !== 'true' && env.FORGEJO_ACTIONS !== 'true') return undefined;
      // Both forges link runs by their run number.
      const runUrl =
        env.GITHUB_SERVER_URL && env.GITHUB_REPOSITORY && env.GITHUB_RUN_NUMBER
          ? `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_NUMBER}`
          : undefined;
      return {
        system: env.FORGEJO_ACTIONS === 'true' ? 'forgejo-actions' : 'gitea-actions',
        branch: env.GITHUB_HEAD_REF || env.GITHUB_REF_NAME,
        commit: env.GITHUB_SHA,
        trigger: env.GITHUB_EVENT_NAME,
        runUrl,
      };
    },
  }),
});
