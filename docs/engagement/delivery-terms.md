# Delivery terms and IP protection

> Working template for engagements. Have counsel review the licence and any contract wording before use.

## What Keystone delivers

| Part                                                     | Owner                          | Client may                                                                      |
| -------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------- |
| Keystone framework (`src/`, `tests/core`, scripts, docs) | Keystone's owner (IP retained) | use, run and modify for its own testing; not redistribute, sublicense or resell |
| Client workspace (`clients/<client>/`)                   | the client                     | everything                                                                      |
| Generated artefacts (strategy, API clients)              | the client                     | everything                                                                      |

## Options

| Model                       | When                                               | Protection                                                                               |
| --------------------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| **Source export** (today)   | one or few clients, client wants full transparency | licence file in every export (`LICENSE`, `NOTICE`); only selected modules, no IP history |
| **Versioned package** (#33) | many clients, frequent upgrades                    | client repos hold no framework source; licence on the package                            |

## In every export

- `LICENSE` — the Keystone licence (from `templates/LICENSE-keystone.txt`) naming the owner and year.
- `NOTICE` — "Built on Keystone" with version and the owner.
- `keystone.lock.json` — exactly what was delivered.
