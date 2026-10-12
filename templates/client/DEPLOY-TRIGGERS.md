# After a deployment — {{CLIENT}} test automation

When an application team deploys, Keystone verifies that environment straight away with the run policy's `deploy` trigger (`@smoke` and `@sanity` by default) and records the deployment for the delivery KPIs. The application's pipeline starts it with one call; pick the line for the system this test repository runs in.

| This repository runs in       | The application pipeline calls                                                                                                                                                                                                        | Token (stored in the application's CI)                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| GitHub Actions                | `gh workflow run keystone-deploy.yml --repo <owner>/<repo> -f env=qa -f service=<app> -f commit=<sha>` (job in `ci/after-deploy.yml`)                                                                                                 | fine-grained token: this repo, Actions read and write only |
| Gitea / Forgejo (open source) | `curl -fsS -X POST -H "Authorization: token $T" -H 'Content-Type: application/json' <forge>/api/v1/repos/<owner>/<repo>/actions/workflows/keystone-deploy.yml/dispatches -d '{"ref":"main","inputs":{"env":"qa","service":"<app>"}}'` | access token scoped to this repository                     |
| GitLab (open source CE)       | `curl -fsS -X POST -F token=$T -F ref=main -F "variables[KEYSTONE_DEPLOY_ENV]=qa" -F "variables[KEYSTONE_DEPLOY_COMMIT]=<sha>" <gitlab>/api/v4/projects/<id>/trigger/pipeline`                                                        | pipeline trigger token of this project                     |
| Jenkins (open source)         | `curl -fsS -X POST -u "<user>:$T" "<jenkins>/job/<job>/buildWithParameters?DEPLOY_ENV=qa&DEPLOY_COMMIT=<sha>"`                                                                                                                        | API token of a user that may only build this job           |
| Azure DevOps                  | `az pipelines run --name <pipeline> --variables TEST_ENV=qa RUN_TRIGGER=deploy`                                                                                                                                                       | PAT with Build (read and execute)                          |

## GitOps: Argo CD (open source)

When deployments happen through Argo CD, let Argo CD start the verification once an application is synced and healthy, so no pipeline needs changing. Add to `argocd-notifications-cm` (and the token to `argocd-notifications-secret` as `keystone-token`):

```yaml
service.webhook.keystone: |
  url: https://api.github.com/repos/<owner>/<repo>/actions/workflows/keystone-deploy.yml/dispatches
  headers:
    - name: Authorization
      value: Bearer $keystone-token
template.keystone-verify: |
  webhook:
    keystone:
      method: POST
      body: |
        {"ref":"main","inputs":{"env":"{{.app.spec.destination.namespace}}","service":"{{.app.metadata.name}}","commit":"{{.app.status.sync.revision}}"}}
trigger.on-deployed: |
  - when: app.status.operationState.phase in ['Succeeded'] and app.status.health.status == 'Healthy'
    oncePer: app.status.sync.revision
    send: [keystone-verify]
```

Then subscribe each application: annotation `notifications.argoproj.io/subscribe.on-deployed.keystone: ""`. For a GitLab or Gitea test repository, point the webhook at the matching URL from the table. Flux users get the same with a notification-controller `Provider` of type `generic` and an `Alert` on `Kustomization` readiness.

## Rules

- One verification per environment at a time; a newer deployment supersedes the older check.
- The token can only start this verification: no read or write access to code, packages or secrets.
- A failed verification records the deployment as failed (change failure rate); fix forward or roll back, then record the recovery with `npx keystone deploy --status restored`.

## What the verification runs

Only the deployed system is verified: the `service` you pass selects that system's projects (its own web or API projects, or the default ones for the main system), with the deploy run policy's `@smoke` and `@sanity` cases. An unknown service fails the run rather than verifying nothing.

Environments that only run on your team's machines are verified by a local runner: start it with `npm run runner -- up --repo <owner>/<repo> --host-network` (ephemeral, no container socket) and dispatch with `-f runner=local`.
