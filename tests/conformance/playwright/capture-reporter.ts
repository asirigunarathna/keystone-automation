import fs from 'node:fs';
import type { Reporter, TestCase, TestResult } from '@playwright/test/reporter';
import type { CaseResult } from '../../../src/core';
import { isFinalAttempt, toCase } from '../../../src/runner/playwright-reporter';

/** Records each final attempt exactly as the Keystone bridge converts it. */
export default class CaptureReporter implements Reporter {
  private readonly cases: CaseResult[] = [];

  onTestEnd(test: TestCase, result: TestResult): void {
    if (isFinalAttempt(test, result)) this.cases.push(toCase(test, result));
  }

  onEnd(): void {
    fs.writeFileSync(process.env.CONFORMANCE_OUT ?? 'conformance.json', JSON.stringify(this.cases));
  }
}
