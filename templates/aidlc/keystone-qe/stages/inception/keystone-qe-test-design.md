---
slug: keystone-qe-test-design
number: 2.95
name: Test Design and Failing Acceptance Tests
plugin: keystone-qe
phase: inception
execution: ALWAYS
condition: Always runs when on the plan - the requirements must become failing tests before Construction generates code.
lead_agent: aidlc-quality-agent
support_agents:
  - keystone-qe-test-architect-agent
mode: inline
produces:
  - keystone-qe-test-plan
  - keystone-qe-acceptance-tests
consumes:
  - artifact: requirements
    required: true
  - artifact: stories
    required: false
  - artifact: contract-summary
    required: false
requires_stage:
  - requirements-analysis
  - user-stories
sensors:
  - required-sections
  - upstream-coverage
  - keystone-qe-testability
  - keystone-qe-traceability
scopes:
  - keystone-qe-tdd
  - enterprise
  - feature
  - mvp
  - classic
ars:
  targets: [ve, r]
  cost: 3
inputs: <record>/inception/requirements-analysis/requirements.md and, when produced, the user stories and contract summary
outputs: keystone-qe-test-plan.md, keystone-qe-acceptance-tests.md (under this stage's record dir, engine-resolved), and failing tests in the project's Keystone framework
---

# Test Design and Failing Acceptance Tests

MANDATORY: Follow stage-protocol.md for approval gates, question format, and completion messages.

The requirements are agreed; before any code is generated, each acceptance criterion becomes a test
that fails for the right reason. Code Generation then works until these tests pass, and Build and
Test proves them in the team's own suites.

## Steps

### Step 1: Read the Requirements

Read `<record>/inception/requirements-analysis/requirements.md` and, when produced, the user stories
and the contract summary. List every requirement and story id with its `AC-<n>:` criteria. A
criterion a test cannot decide (no measure, a vague word) goes back to the person as a question
before anything else; the `keystone-qe-testability` sensor reports the ones left.

### Step 2: Choose the Technique per Rule

For each business rule, choose how it is tested: equivalence classes and boundary values for inputs,
a decision table for rule combinations, state transitions for lifecycles, pairwise for
configuration, error guessing for known failure modes. High-risk rules get every technique that
applies. Record the choice per criterion.

### Step 3: Write the Test Plan

Write `keystone-qe-test-plan.md` with a `## Test Plan` section (scope, risks by impact and
likelihood, levels: unit, API, web, mobile, load, as the project has them) and a `## Cases`
section: one row per case with its requirement, criterion, technique, level and suite (`@smoke`,
`@regression`).

### Step 4: Write the Failing Tests

In the project's Keystone framework, write one test per case at
`domains/<domain>/tests/<web|api|mobile>/<name>.spec.ts`, through the domain's flows and page
objects, each tagged with its suite, `@domain:<domain>`, `@req:<id>` and `@ac:<id>/AC-<n>`, and
in high-risk domains `@technique:<name>` and `@risk:<id>`. A test the agent writes is a draft
(`*.draft.spec.ts`) until the person reviews it. Run them (`npx keystone run --grep @req:<id>` or
the team's command) and confirm each fails because the behaviour is missing, not because the test
is broken.

### Step 5: Record the Acceptance Tests

Write `keystone-qe-acceptance-tests.md` with an `## Acceptance Tests` table
(`| requirement | criterion | test file | test title | first run |`) and a `## Not Automated`
section naming each criterion a person decides (usability, accessibility judgement, exploratory),
which `npx keystone manual plan` turns into charters.

### Step 6: Open the Approval Gate

Run `bun {{HARNESS_DIR}}/tools/aidlc-orchestrate.ts report --stage keystone-qe-test-design --result awaiting-approval`.

### Step 7: Present Completion and Request Approval

Completion emoji: :test_tube:
Review path: this stage's engine-resolved record dir and the new test files.
Standard 2-option approval (Approve / Request Changes).
STOP for the human response. Report Approve with
`--result approved --user-input "<exact choice>"`; report Request Changes with
`--result rejected --user-input "<feedback>"`, revise the plan and tests, then report
`--result revised` before re-presenting.

## Sensors

This stage's outputs are markdown artefacts under its record dir plus test files in the project.
Imports: `required-sections`, `upstream-coverage`, `keystone-qe-testability`,
`keystone-qe-traceability`. Upstream targets: `requirements`, `stories`, `contract-summary`.

## Learn

When `directive.protocol_modules` lists `learnings`, follow `stage-protocol-learnings.md`: keep the
diary at `directive.memory_path` while working and run the ritual before the approval gate. When
the module is absent, skip both the diary and the ritual.
