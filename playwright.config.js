// Browser acceptance tests are *.spec.js; node --test files are *.test.js and are ignored here.
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/acceptance',
  testMatch: '**/*.spec.js',
  globalSetup: './tests/acceptance/simulation/global-setup.js',
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'narrow-360', use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 740 } } },
  ],
});
