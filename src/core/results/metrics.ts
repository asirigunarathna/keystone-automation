import type { TestInfo } from '@playwright/test';
import { metricSchema, type Metric } from './model';

/** Content type that marks a test attachment as a results-model metric. */
export const METRIC_CONTENT_TYPE = 'application/vnd.keystone.metric+json';

/** Records a metric on the current test; the run lifecycle lifts it into the case result. */
export async function attachMetric(testInfo: TestInfo, metric: Metric): Promise<void> {
  const parsed = metricSchema.parse(metric);
  await testInfo.attach(`metric:${parsed.name}`, {
    body: JSON.stringify(parsed),
    contentType: METRIC_CONTENT_TYPE,
  });
}
