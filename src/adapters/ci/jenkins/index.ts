import { defineAdapter } from '@core';

/** Maps Jenkins' environment (Pipeline and Multibranch) to the core CiContext. */
export const jenkins = defineAdapter({
  name: 'jenkins',
  kind: 'ci',
  version: '1.0.0',
  status: 'experimental',
  description: 'Detects Jenkins runs (branch, commit, build URL).',
  create: () => ({
    detect() {
      const env = process.env;
      if (!env.JENKINS_URL) return undefined;
      return {
        system: 'jenkins',
        branch: env.CHANGE_BRANCH || env.BRANCH_NAME || env.GIT_BRANCH?.replace(/^origin\//, ''),
        commit: env.GIT_COMMIT,
        trigger: env.CHANGE_ID ? 'pull-request' : 'build',
        runUrl: env.BUILD_URL,
      };
    },
  }),
});
