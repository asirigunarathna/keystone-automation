import { defineModule, registerLens, type LensFinding } from '@core';

export const responsiveModule = defineModule({
  name: 'responsive',
  version: '1.0.0',
  coreApi: '^1.7.0',
  status: 'experimental',
  description:
    'Responsive lens: each page re-checked at a viewport matrix for horizontal overflow and clipped controls.',
});

export const DEFAULT_VIEWPORTS = [
  { name: 'mobile', width: 375, height: 812 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 },
];

registerLens({
  name: 'responsive',
  module: responsiveModule.name,
  async inspect({ page, testInfo, options }) {
    const viewports = (options.viewports as typeof DEFAULT_VIEWPORTS | undefined) ?? DEFAULT_VIEWPORTS;
    const original = page.viewportSize();
    const findings: LensFinding[] = [];
    try {
      for (const vp of viewports) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        const layout = await page.evaluate(() => {
          const width = document.documentElement.clientWidth;
          const overflow = document.documentElement.scrollWidth - width;
          // Interactive controls pushed outside the viewport horizontally cannot be reached on that device.
          const clipped = [
            ...document.querySelectorAll<HTMLElement>('a, button, input, select, textarea, [role="button"]'),
          ]
            .filter((el) => {
              const r = el.getBoundingClientRect();
              const style = getComputedStyle(el);
              return (
                r.width > 0 &&
                r.height > 0 &&
                style.visibility !== 'hidden' &&
                (r.right > width + 1 || r.left < -1)
              );
            })
            .slice(0, 5)
            .map(
              (el) =>
                el.getAttribute('aria-label') ??
                el.textContent?.trim().slice(0, 30) ??
                el.tagName.toLowerCase(),
            );
          return { overflow, clipped };
        });
        if (layout.overflow > 1)
          findings.push({
            level: 'red',
            message: `${vp.name} ${vp.width}px: page scrolls horizontally by ${layout.overflow}px`,
          });
        if (layout.clipped.length)
          findings.push({
            level: 'amber',
            message: `${vp.name} ${vp.width}px: controls outside the viewport: ${layout.clipped.join(', ')}`,
          });
        if (options.screenshots)
          await testInfo.attach(`responsive-${vp.name}`, {
            body: await page.screenshot(),
            contentType: 'image/png',
          });
      }
    } finally {
      if (original) await page.setViewportSize(original);
    }
    return findings;
  },
});
