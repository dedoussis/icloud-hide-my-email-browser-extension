import { defineConfig } from '@playwright/test';

// Playwright 1.56 requires this to route requests from Manifest V3 workers.
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = '1';
const live = process.env.HME_LIVE;
if (
  live &&
  (process.env.CI ||
    process.env.GITHUB_ACTIONS ||
    !['read', 'suggest', 'lifecycle'].includes(live) ||
    process.env.npm_lifecycle_event !==
      (live === 'read' ? 'test:live' : 'test:live:' + live))
) {
  throw new Error(
    'Use the explicit live npm scripts on a trusted local machine outside CI.'
  );
}
if (live) process.env.PLAYWRIGHT_NO_COPY_PROMPT = '1';
export default defineConfig({
  testDir: 'tests',
  preserveOutput: live ? 'never' : 'failures-only',
  testMatch: live ? 'icloud.spec.ts' : '*.spec.ts',
  workers: live ? 1 : 2,
  retries: 0,
  outputDir: live ? 'tests/test-results/live' : 'tests/test-results',
  use: { trace: live ? 'off' : 'retain-on-failure' },
  snapshotPathTemplate: process.env.HME_REFERENCE_DIR
    ? '{testDir}/.baseline/' + process.env.HME_REFERENCE_DIR + '/{arg}{ext}'
    : '{testDir}/.baseline/screenshots/{arg}{ext}',
  updateSnapshots: 'none',
  expect: { toHaveScreenshot: { threshold: 0, maxDiffPixels: 8 } },
  reporter: live
    ? [['line']]
    : [
        [process.env.GITHUB_ACTIONS ? 'github' : 'list'],
        ['html', { open: 'never', outputFolder: 'tests/playwright-report' }],
      ],
});
