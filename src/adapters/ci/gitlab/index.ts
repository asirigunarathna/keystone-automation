import { defineAdapter } from '@core';

/** Maps GitLab CI's environment to the core CiContext. */
export const gitlabCi = defineAdapter({
  name: 'gitlab-ci',
  kind: 'ci',
  version: '1.0.0',
  status: 'experimental',
  description: 'Detects GitLab CI runs (branch, commit, pipeline source, job URL).',
  create: () => ({
    detect() {
      const env = process.env;
      if (env.GITLAB_CI !== 'true') return undefined;
      return {
        system: 'gitlab-ci',
        branch: env.CI_MERGE_REQUEST_SOURCE_BRANCH_NAME || env.CI_COMMIT_REF_NAME,
        commit: env.CI_COMMIT_SHA,
        trigger: env.CI_PIPELINE_SOURCE,
        runUrl: env.CI_JOB_URL,
      };
    },
  }),
});
