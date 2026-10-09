// Importing the module registers its lens (#74); it adds no fixtures.
export { test } from '@playwright/test';
export { compareImages, type ImageDiff } from './compare';
export { baselinePath, VISUAL_UPDATE_ENV, visualModule } from './module';
