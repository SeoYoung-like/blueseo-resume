// Playwright 설정. 사이트는 `scripts/build-sites.sh`(Docker Ruby)로 미리 빌드하고,
// 각 시험이 tests/e2e/support/site.mjs의 worker fixture로 127.0.0.1 빈 포트에서 서빙한다(webServer 없음).
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.mjs',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: true, // 남겨 둔 test.only 때문에 나머지 시험을 건너뛴 채 통과하지 않게 한다
  reporter: 'list',
  expect: { timeout: 3000 },
  use: {
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
});
