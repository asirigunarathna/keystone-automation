import { test as base } from '@playwright/test';
import { loadConfig, useModule } from '@core';
import { dataModule } from './module';

export interface Cleanup {
  /** Registers an undo step; steps run after the test in reverse order, pass or fail. */
  add(label: string, undo: () => Promise<unknown>): void;
}

export interface DataFixtures {
  cleanup: Cleanup;
}

export const test = base.extend<DataFixtures>({
  cleanup: async ({}, use, testInfo) => {
    useModule(dataModule.name, loadConfig());
    const steps: { label: string; undo: () => Promise<unknown> }[] = [];
    await use({ add: (label, undo) => void steps.push({ label, undo }) });
    for (const { label, undo } of steps.reverse()) {
      try {
        await undo();
      } catch (error) {
        // Leaked data is reported, never hidden, and never masks the test's own result.
        testInfo.annotations.push({
          type: 'amber',
          description: `cleanup failed (${label}): ${String((error as Error).message ?? error).split('\n')[0]}`,
        });
      }
    }
  },
});
