import fs from 'node:fs';
import path from 'node:path';
import { CLIENTS_DIR, defineModule, loadConfig, registerLens } from '@core';
import { compareImages } from './compare';

export const visualModule = defineModule({
  name: 'visual',
  version: '1.0.0',
  coreApi: '^1.7.0',
  status: 'experimental',
  description: 'Visual lens: each page compared with its reviewed baseline screenshot at page-ready.',
});

/** Set to refresh baselines on purpose (after a reviewed UI change): KEYSTONE_VISUAL_UPDATE=1. */
export const VISUAL_UPDATE_ENV = 'KEYSTONE_VISUAL_UPDATE';

/**
 * Baselines live in the client workspace, per platform and project, because fonts and rendering
 * differ between operating systems: clients/<client>/visual/<platform>-<project>/<Page>.png.
 * Record and compare them on one target (the container gives Linux everywhere).
 */
export function baselinePath(client: string, project: string, label: string): string {
  return path.join(CLIENTS_DIR, client, 'visual', `${process.platform}-${project}`, `${label}.png`);
}

registerLens({
  name: 'visual',
  module: visualModule.name,
  async inspect({ page, label, testInfo, options }) {
    const mask = ((options.mask as string[] | undefined) ?? []).map((s) => page.locator(s));
    const actual = await page.screenshot({
      fullPage: options.fullPage === true,
      animations: 'disabled',
      caret: 'hide',
      mask,
    });
    const file = baselinePath(loadConfig().client, testInfo.project.name, label);
    const existed = fs.existsSync(file);
    if (!existed || process.env[VISUAL_UPDATE_ENV]) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, actual);
      return [
        {
          level: 'amber',
          message: `baseline ${existed ? 'updated' : 'created'}: review and commit ${path.relative(process.cwd(), file)}`,
        },
      ];
    }
    const maxRatio = (options.maxDiffPixelRatio as number | undefined) ?? 0.01;
    const result = compareImages(
      fs.readFileSync(file),
      actual,
      (options.threshold as number | undefined) ?? 0.1,
    );
    if (!result.sizeChanged && result.ratio <= maxRatio) return [];
    await testInfo.attach(`visual-${label}-expected`, { path: file, contentType: 'image/png' });
    await testInfo.attach(`visual-${label}-actual`, { body: actual, contentType: 'image/png' });
    if (result.diff)
      await testInfo.attach(`visual-${label}-diff`, { body: result.diff, contentType: 'image/png' });
    return [
      {
        level: 'red',
        message: result.sizeChanged
          ? 'page size changed from the baseline'
          : `${(result.ratio * 100).toFixed(2)}% of pixels changed (allowed ${(maxRatio * 100).toFixed(2)}%)`,
      },
    ];
  },
});
