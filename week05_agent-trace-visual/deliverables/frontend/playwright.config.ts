import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';

const localChrome =
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const executablePath =
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ??
  (existsSync(localChrome) ? localChrome : undefined);

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  fullyParallel: false,
  reporter: 'line',
  use: {
    baseURL: 'http://127.0.0.1:8787',
    browserName: 'chromium',
    headless: true,
    launchOptions: executablePath ? { executablePath } : {}
  },
  webServer: {
    command: 'npm --prefix .. run build && npm --prefix .. start',
    url: 'http://127.0.0.1:8787/healthz',
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      PI_TRACE_VISUAL_DIR: fileURLToPath(
        new URL('../.e2e-traces', import.meta.url)
      ),
      PORT: '8787'
    }
  }
});
