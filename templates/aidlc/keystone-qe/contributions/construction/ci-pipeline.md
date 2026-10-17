---
target: ci-pipeline
plugin: keystone-qe
adds:
  scopes:
    - keystone-qe-tdd
  produces: []
fragments:
  - anchor: after-step:4
    order: 500
---

## fragment: after-step:4

### Keystone QA/QE: Shared gates in the team’s CI, anywhere

Use Keystone's CI templates for the team's CI (GitHub Actions, GitLab, Azure DevOps, Jenkins,
Gitea): pull requests run the shared gates; heavy suites run on the team's own runners or local
containers (`KEYSTONE_RUNNER=local`), or hosted when they choose. No cloud or vendor is assumed.
