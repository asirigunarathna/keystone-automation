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
