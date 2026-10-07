import fs from 'node:fs';
import path from 'node:path';
import { defineAdapter, PROJECT_ROOT } from '@core';

/** Writes the run's results model as JSON; the file other tools and agents read. */
export const jsonReporter = defineAdapter({
  name: 'json-results',
  kind: 'reporter',
  version: '1.0.0',
  status: 'experimental',
  description: 'Writes the normalized results model to a JSON file.',
  create: ({ options }) => {
    const file = path.resolve(PROJECT_ROOT, String(options.outputFile ?? 'reports/keystone-results.json'));
    return {
      onRunEnd(run) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, `${JSON.stringify(run, null, 2)}\n`);
      },
    };
  },
});
