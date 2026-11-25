import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const reportRoot = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.dirname(reportRoot);
const deliverablesRoot = path.join(repoRoot, 'deliverables');
const assetsRoot = path.join(reportRoot, 'assets');
const traceRoot = path.join(reportRoot, 'trace-data');
const traceId = 'a4705792-0a85-44da-9285-25b111a6a470';
const port = 8791;
const baseUrl = `http://127.0.0.1:${port}`;
const localChrome =
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

execFileSync('npm', ['run', 'build'], {
  cwd: deliverablesRoot,
  env: process.env,
  stdio: 'inherit'
});

await mkdir(assetsRoot, { recursive: true });
await rm(path.join(assetsRoot, '01-startup-summary.png'), { force: true });
await rm(path.join(assetsRoot, '02-overview-order.png'), { force: true });
await rm(path.join(assetsRoot, '03-model-detail.png'), { force: true });
await rm(path.join(assetsRoot, '04-tool-detail.png'), { force: true });
await rm(path.join(assetsRoot, '05-raw-data.png'), { force: true });
await rm(path.join(assetsRoot, '06-equal-width.png'), { force: true });

const server = spawn(
  process.execPath,
  [path.join('backend', 'dist', 'server', 'index.js')],
  {
    cwd: deliverablesRoot,
    env: {
      ...process.env,
      PI_TRACE_VISUAL_DIR: traceRoot,
      PORT: String(port)
    },
    stdio: ['ignore', 'pipe', 'pipe']
  }
);

let serverError = '';
server.stderr.setEncoding('utf8');
server.stderr.on('data', (chunk) => {
  serverError += chunk;
});

const frontendRequire = createRequire(
  path.join(deliverablesRoot, 'frontend', 'package.json')
);
const { chromium } = frontendRequire('playwright');
const executablePath =
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ??
  (existsSync(localChrome) ? localChrome : undefined);

let browser;
try {
  await waitForHealth();
  browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {})
  });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1
  });
  const consoleErrors = [];
  const pageErrors = [];

  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(message.text());
    }
  });
  page.on('pageerror', (error) => {
    pageErrors.push(error.message);
  });

  await page.goto(`${baseUrl}/traces/${traceId}`, {
    waitUntil: 'networkidle'
  });
  await requireText(
    page.getByRole('heading', { name: '6 个 Turn 的轨迹回放' }),
    '6 个 Turn 的轨迹回放'
  );
  const summary = page.locator('.summary-card');
  await requireText(summary.nth(0), '12.9 s');
  await requireText(summary.nth(1), '6');
  await requireText(summary.nth(2), '17');
  await requireText(summary.nth(3), '6');
  await requireText(summary.nth(4), '11');

  await page.locator('.app-shell__main').evaluate((element) => {
    element.scrollTop = 0;
  });
  await page.locator('.app-shell__detail').evaluate((element) => {
    element.scrollTop = 0;
  });
  await screenshot(page, '01-startup-summary.png');

  await revealOverview(page);
  await screenshot(page, '02-overview-order.png');

  await page.locator('[data-overview-call-id="model-1-1"]').click();
  await requireText(
    page.locator('.call-detail__header h2'),
    'deepseek-flash'
  );
  await revealOverview(page);
  await page.locator('.app-shell__detail').evaluate((element) => {
    element.scrollTop = 0;
  });
  await screenshot(page, '03-model-detail.png');

  await page
    .locator(
      '[data-call-id="call_00_ET_VfZHj9DVzl7TWqF36YQA8352"]'
    )
    .click();
  await requireText(page.locator('.call-detail'), '15 ms');
  await revealOverview(page);
  await page.locator('.app-shell__detail').evaluate((element) => {
    element.scrollTop = 0;
  });
  await screenshot(page, '04-tool-detail.png');

  await page.locator('.raw-viewer__toggle').click();
  await page.locator('.raw-viewer__content').waitFor();
  await revealOverview(page);
  await page.locator('.app-shell__detail').evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await screenshot(page, '05-raw-data.png');

  await page.getByRole('button', { name: '等宽步骤' }).click();
  await page.locator('[data-overview-call-id="model-2-2"]').click();
  await requireText(
    page.getByRole('button', { name: '等宽步骤' }),
    '等宽步骤'
  );
  const ttftRatio = await page
    .locator(
      '[data-overview-call-id="model-2-2"] .overview-call__ttft'
    )
    .evaluate((element) => {
      const bar = element.parentElement?.getBoundingClientRect().width ?? 0;
      const ttft = element.getBoundingClientRect().width;
      return bar > 0 ? ttft / bar : 0;
    });
  assertClose(ttftRatio, 637 / 2096, 0.02);
  await revealOverview(page);
  await page.locator('.app-shell__detail').evaluate((element) => {
    element.scrollTop = 0;
  });
  await screenshot(page, '06-equal-width.png');

  if (consoleErrors.length > 0 || pageErrors.length > 0) {
    throw new Error(
      `Browser errors: ${JSON.stringify({ consoleErrors, pageErrors })}`
    );
  }

  console.log(
    JSON.stringify(
      {
        traceId,
        screenshots: [
          'report/assets/01-startup-summary.png',
          'report/assets/02-overview-order.png',
          'report/assets/03-model-detail.png',
          'report/assets/04-tool-detail.png',
          'report/assets/05-raw-data.png',
          'report/assets/06-equal-width.png'
        ],
        consoleErrors,
        pageErrors
      },
      null,
      2
    )
  );
} finally {
  await browser?.close();
  server.kill('SIGTERM');
  await waitForExit(server);
  if (serverError && server.exitCode !== 0) {
    process.stderr.write(serverError);
  }
}

async function waitForHealth() {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${baseUrl}/healthz`);
      if (response.ok) {
        return;
      }
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Server did not become healthy: ${serverError}`);
}

async function revealOverview(page) {
  await page.locator('.trace-overview').evaluate((element) => {
    element.scrollIntoView({ block: 'start', inline: 'nearest' });
  });
  await page.waitForTimeout(120);
}

async function screenshot(page, name) {
  await page.screenshot({
    path: path.join(assetsRoot, name),
    fullPage: false
  });
}

async function requireText(locator, expected) {
  await locator.waitFor();
  const text = await locator.textContent();
  if (!text?.includes(expected)) {
    throw new Error(
      `Expected "${expected}" in "${text ?? ''}"`
    );
  }
}

function assertClose(actual, expected, tolerance) {
  if (Math.abs(actual - expected) > tolerance) {
    throw new Error(
      `Expected ${actual} to be within ${tolerance} of ${expected}`
    );
  }
}

async function waitForExit(child) {
  if (child.exitCode !== null) {
    return;
  }
  await Promise.race([
    new Promise((resolve) => child.once('exit', resolve)),
    new Promise((resolve) => setTimeout(resolve, 3_000))
  ]);
}
