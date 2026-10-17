# Keystone QE method for AI-DLC

How a test architect works in a project whose quality engineering runs on Keystone.

## The framework the team owns

Tests live in the project's Keystone framework, by domain: `domains/<domain>/tests/<web|api|mobile>/`,
over the domain's flows (`flows/`) and page objects (`ui/`), with test data from factories (`data/`).
Suites come from tags, not folders: `@smoke` for the fast proof, `@regression` for the full one.

## Tags that carry the trace

| Tag                 | Meaning                                         |
| ------------------- | ----------------------------------------------- |
| `@req:<id>`         | the requirement the test proves                 |
| `@ac:<id>/AC-<n>`   | the acceptance criterion                        |
| `@domain:<domain>`  | the business domain                             |
| `@technique:<name>` | the test design technique (high-risk domains)   |
| `@risk:<id>`        | the product risk it reduces (high-risk domains) |

## Commands the stages use

| Command                     | What it answers                                                       |
| --------------------------- | --------------------------------------------------------------------- |
| `npx keystone run`          | runs the suites; `--grep @req:<id>` for one requirement               |
| `npx keystone requirements` | the requirement ledger: which requirements pass, fail or have no test |
| `npx keystone design`       | test-design findings: techniques and risks the plan expects           |
| `npx keystone gate`         | the release verdict: GO, CONDITIONAL with risks, or NO-GO             |
| `npx keystone manual plan`  | charters for criteria a person decides                                |

## Criteria a test can decide

A criterion names something observable and a value: "the order total equals the sum of its lines",
"p95 below 800 ms at 50 users", "WCAG 2.2 AA on the checkout pages". Words such as fast, easy,
intuitive or robust without a measure cannot be decided; they go back as questions.
