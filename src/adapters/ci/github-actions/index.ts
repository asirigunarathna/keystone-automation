import { defineAdapter } from '@core';

/** Maps GitHub Actions' environment to the core CiContext. */
export const githubActions = defineAdapter({
  name: 'github-actions',
  kind: 'ci',
  version: '1.0.0',
  status: 'experimental',
  description: 'Detects GitHub Actions runs (branch, commit, trigger, run URL).',
  create: () => ({
    detect() {
      const env = process.env;
      if (env.GITHUB_ACTIONS !== 'true') return undefined;
      const runUrl =
        env.GITHUB_SERVER_URL && env.GITHUB_REPOSITORY && env.GITHUB_RUN_ID
          ? `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`
          : undefined;
      return {
        system: 'github-actions',
        branch: env.GITHUB_HEAD_REF || env.GITHUB_REF_NAME,
        commit: env.GITHUB_SHA,
        trigger: env.GITHUB_EVENT_NAME,
        runUrl,
      };
    },
  }),
});
