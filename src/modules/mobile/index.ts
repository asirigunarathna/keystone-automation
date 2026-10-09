// Mobile web adds projects, not fixtures; journeys use the web module's fixtures.
export { test } from '@playwright/test';
export { mobileModule } from './module';
export { mobileOptionsSchema, mobileProjects, type MobileOptions } from './projects';
