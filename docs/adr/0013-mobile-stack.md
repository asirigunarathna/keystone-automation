# 0013 — Mobile stack: Playwright emulation for mobile web, Appium for native

- Status: accepted (native spike pending, see Consequences)
- Date: 2026-10-09

## Context

Clients ship mobile web, hybrid and native apps. Keystone needs one decision per kind so the mobile module (#27) starts from a stack, not a debate, and so journeys keep one contract (flows, tags, results model) whatever runs them.

## Options, scored

Scores 1–5 (5 best); weights as agreed on the card (#53).

| Criterion (weight)                                   | Appium 2 + WebdriverIO              | Maestro                      | Detox                 | Espresso / XCUITest           |
| ---------------------------------------------------- | ----------------------------------- | ---------------------------- | --------------------- | ----------------------------- |
| iOS and Android from one suite (×3)                  | 5                                   | 5                            | 4 — React Native only | 1 — one platform each         |
| TypeScript, same language as Keystone (×3)           | 5 — WebdriverIO is TS-first         | 2 — YAML flows, JS scripting | 5                     | 1 — Kotlin/Java, Swift        |
| Device clouds (BrowserStack, Sauce, LambdaTest) (×2) | 5 — the common protocol             | 3 — Maestro Cloud, some      | 2                     | 4 — Firebase Test Lab, clouds |
| Stability / flakiness (×2)                           | 3 — needs good waits                | 4 — built-in tolerance       | 5 — grey-box sync     | 5 — in-process                |
| Native, hybrid and webview coverage (×1)             | 5                                   | 3                            | 3                     | 4                             |
| Setup and maintenance cost (×1)                      | 2 — drivers, WebDriverAgent signing | 5                            | 3                     | 3 — lives in the app repo     |
| **Weighted total (max 60)**                          | **53**                              | **43**                       | **47**                | **31**                        |

## Decision

- **Mobile web:** Playwright device emulation (viewport, touch, user agent, device scale) runs the client's existing web journeys on phone and tablet profiles. Cheap, local, no devices; it does not replace real-device checks for rendering engines.
- **Native and hybrid:** Appium 2 driven by WebdriverIO, behind the mobile module's session fixture, so flows and results stay Keystone's. Local emulators and simulators for development; device clouds through an adapter for coverage and real hardware.
- **Alternatives by criterion:** Maestro for quick smoke flows owned by non-engineers; Detox when a React Native team wants grey-box sync; Espresso or XCUITest when tests live inside the app repository. They enter through results import (#199), not rewrites.

## Consequences

- Mobile web emulation ships first (module `mobile`), proven on the existing demo and proving-ground journeys.
- **Native spike pending:** the owner's machine has no Xcode or Android SDK and about 13 GB free; an Android emulator image needs 8–10 GB. The native session fixture and the spike on a sample app wait for the owner's choice: install the Android SDK locally, or use a device-cloud trial account.
- Emulation results are labelled as emulation in the results model (project name), never reported as device coverage.
