# Locator strategy and test-id contract

Rules AUT-002 and AUT-003. For client developers and testers.

## Order of preference

1. **Role and accessible name** — `getByRole('button', { name: 'Pay now' })`. Also checks accessibility.
2. **Label, alt text** — `getByLabel('Email')`, `getByAltText('Apple Juice')`.
3. **Test id** — `getByTestId('checkout-pay')`, when no stable accessible name exists. The attribute is agreed per client (`modules.web.testIdAttribute`, default `data-testid`).
4. **Text, placeholder, title** — only for content that is itself under test; fragile to copy changes.
5. **CSS** — last resort, never positional (`:nth-child`) and never XPath (lint rejects both).

Locators live **only** in ui objects (`domains/<domain>/ui/`); tests and flows reach elements through them (lint rejects locators elsewhere).

## The test-id contract with developers

- Name test ids `<domain>-<element>-<purpose>`, kebab-case: `checkout-card-number`, `orders-row-status`.
- Test ids are stable API: renaming one is a breaking change announced to QA.
- Add a test id when an element has no unique accessible name, or when its text is dynamic or translated.
- Do not put test ids on layout wrappers; put them on the element a user interacts with or reads.

## Gap report

`npm run locators:report` ranks every locator in ui objects:

| Status  | Locators                                  | Action                                 |
| ------- | ----------------------------------------- | -------------------------------------- |
| STABLE  | role, label, alt text, test id            | none                                   |
| FRAGILE | text, placeholder, title, `#id`, `[name]` | request a test id or accessible name   |
| GAP     | other CSS                                 | replace; raise with the front-end team |

The report (`reports/locator-gaps.md`) is the list to hand to front-end teams.

## Screen definitions, scans and healing

Screens can be described once in `domains/<domain>/ui/<screen>.screen.json` (#258) and generated into ui objects:

```json
{
  "name": "TodoPage",
  "path": "./",
  "ready": "newTodo",
  "elements": {
    "newTodo": {
      "placeholder": "What needs to be done?",
      "fallbacks": [{ "role": "textbox", "name": "What needs to be done?" }]
    },
    "items": { "testId": "todo-item", "many": true, "optional": true }
  }
}
```

| Command                                    | Result                                                                                                                                                                                                                                              |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run ui -- gen --client <c>`           | `<screen>.generated.ts` (always regenerated, never edited) and `<screen>.page.ts` (created once; business actions and anything a definition cannot express)                                                                                         |
| `npm run ui -- scan --client <c> --update` | records `clients/<c>/ui-baseline/<Screen>.json`: element status, test ids, accessibility tree                                                                                                                                                       |
| `npm run ui -- scan --client <c>`          | diffs the live screens against the baseline before tests run (#110): broken elements red, healed and removed test ids and accessibility changes amber, each with the ui objects, flows and tests that reach the screen; writes `reports/ui-scan.md` |
| `npm run ui -- heal [--apply]`             | lists, then applies, the fixes proposed by healed runs (#111)                                                                                                                                                                                       |

- Element locators follow this strategy's order; `optional` marks elements present only in some states (after an action, behind a dialog).
- **Healing** happens at page-ready for generated objects: when a primary no longer matches and exactly one fallback does, the element uses the fallback for the rest of the run, the run is marked amber (never silently green) and the fix lands in `reports/heal-proposals.json`. `ui heal --apply` makes the fallback the primary in the definition and regenerates; wrappers are untouched. Review and merge the change as a normal pull request.
- Ambiguous fallbacks never heal; scans wait for the screen to settle so snapshots do not depend on timing.
- Run scans on the target environment before a suite (locally or as a CI job at shared gates), not as part of every run.

## From a recording

Record with `npx playwright codegen <url> -o recording.ts`, then `npm run record -- convert --from recording.ts --client <c> --domain <d> --name "<journey>" --req <id> --tc <id>`. The converter writes the screen definition (user-facing locators only; chained and CSS locators are listed for a person to replace), the generated ui object, a flow with one method per recorded action and a test with steps and expected results. Rename flow methods to business language and review it as a normal pull request.
