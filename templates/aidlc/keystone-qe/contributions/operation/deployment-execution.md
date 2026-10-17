---
target: deployment-execution
plugin: keystone-qe
adds:
  sensors:
    - keystone-qe-release-gate
fragments:
  - anchor: after-step:3
    order: 500
---

## fragment: after-step:3

### Keystone QA/QE: Verify where it lands

After each deployment, start Keystone's deploy verification for the deployed service only
(`keystone-deploy` workflow, `KEYSTONE_SERVICE`) and record the deployment (`npx keystone deploy`)
so change failure rate and lead time are measured from real events.
