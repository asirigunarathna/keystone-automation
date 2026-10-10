import { defineAdapter } from '@core';

/** Maps Azure Pipelines' environment to the core CiContext. */
export const azureDevOps = defineAdapter({
  name: 'azure-devops',
  kind: 'ci',
  version: '1.0.0',
  status: 'experimental',
  description: 'Detects Azure Pipelines runs (branch, commit, reason, build URL).',
  create: () => ({
    detect() {
      const env = process.env;
      if (env.TF_BUILD !== 'True') return undefined;
      const runUrl =
        env.SYSTEM_COLLECTIONURI && env.SYSTEM_TEAMPROJECT && env.BUILD_BUILDID
          ? `${env.SYSTEM_COLLECTIONURI}${env.SYSTEM_TEAMPROJECT}/_build/results?buildId=${env.BUILD_BUILDID}`
          : undefined;
      return {
        system: 'azure-devops',
        branch: env.SYSTEM_PULLREQUEST_SOURCEBRANCH?.replace('refs/heads/', '') || env.BUILD_SOURCEBRANCHNAME,
        commit: env.BUILD_SOURCEVERSION,
        trigger: env.BUILD_REASON,
        runUrl,
      };
    },
  }),
});
