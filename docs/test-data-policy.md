# Test data policy

Rule DAT-001: **no real person's data appears in tests, fixtures, code, reports or evidence** — in Keystone and in every client framework built on it.

## Approved values

| Kind          | Use                                                                                                                 | Never                                      |
| ------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Names         | Fictional and obviously synthetic (`Keystone Probe`, `Test Customer`)                                               | Real customers, colleagues, public figures |
| Email         | Reserved domains only: `example.com`, `example.org`, `example.net`, `*.test`, `*.invalid`, `*.example`, `localhost` | Any real mailbox, including your own       |
| Phone         | `0123456789` or documented test ranges                                                                              | Real numbers                               |
| Addresses     | `1 Test Street, Testville`                                                                                          | Real addresses                             |
| Payment cards | The provider's documented test cards, stored in the client's secret store, never in code                            | Real or randomly generated valid numbers   |
| Bank accounts | The provider's documented test accounts, in the secret store                                                        | Real IBANs                                 |
| Credentials   | Secret store or untracked `.env.<env>` (SEC-001)                                                                    | Code, config, reports                      |

## Factories and cleanup

Every domain builds its data with a typed factory from the `data` module, and every test removes what it creates:

```ts
import { defineFactory, TEST_VALUES } from '@framework';

export const newCustomer = defineFactory<NewCustomer>(({ letters, email }) => ({
  name: `Test Customer ${letters}`, // run-unique, letters only
  email: email('customer'), // customer.<unique>@example.com
  phone: TEST_VALUES.phone,
}));

test('updates a customer', async ({ api, cleanup }) => {
  const id = (await customers.create({ body: newCustomer() })).body.id;
  cleanup.add(`customer ${id}`, () => customers.remove(id)); // runs after the test, pass or fail
  // …
});
```

- Values are unique across workers and runs, so parallel tests never collide and reruns never meet yesterday's data.
- A factory refuses an email outside the reserved domains at build time (`DATA_NOT_SYNTHETIC`).
- Cleanup steps run in reverse order; a failing step is reported as amber (leaked data is visible) and never hides the test's own result.
- No recorded fixtures with real data are committed; fixtures that must be files are synthetic and reviewed.

## Production data

Never copied into tests or fixtures. Exceptions need written client approval, masking that is irreversible, and an expiry date.

## Evidence

Request and response evidence is redacted (headers) and bounded (bodies) by the API module; screenshots and traces are kept only for failures and expire with their artifacts.

## Enforcement

- `npm run pii:check` (part of `verify`) flags emails outside the reserved domains, payment card numbers that pass the Luhn check, and IBAN-shaped values in `clients/`, `tests/` and fixtures.
- A finding is fixed, or allowed on the same line with `pii-allow: <reason>` after review.
- Reviewers reject test data that looks real even when the check passes.
