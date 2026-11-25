import { defineConfig } from '@playwright/test';
import original from './playwright.config';

/** Upstream explorer/quiz regressions on installed Chrome. Tour rendering is verified by verify-offline.mjs without stubs. */
export default defineConfig(original, {
  use: { channel: 'chrome' },
  testMatch: ['**/explorer.spec.ts', '**/quiz.spec.ts'],
});
