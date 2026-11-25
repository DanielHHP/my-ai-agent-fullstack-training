import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import {
  createInteractionTrace,
  createLargeTrace,
  createTraceWithCallCount
} from '../src/test/factories/trace-factory';
import { interceptTraceApi } from './helpers/trace-api';

test('default example opens offline with summary, timeline, details, and unavailable raw', async ({
  page
}) => {
  const apiRequests: string[] = [];
  const consoleErrors: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) {
      apiRequests.push(new URL(request.url()).pathname);
    }
  });
  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(message.text());
    }
  });

  await page.goto('/examples/default', { waitUntil: 'networkidle' });

  await expect(page.getByRole('heading', { name: /2 个 Turn/ })).toBeVisible();
  await expect(page.getByTestId('example-badge')).toHaveText('示例数据');
  const cards = page.locator('.summary-card');
  await expect(cards.nth(0)).toContainText('7.20 s');
  await expect(cards.nth(1)).toContainText('2');
  await expect(cards.nth(2)).toContainText('5');
  await expect(cards.nth(3)).toContainText('2');
  await expect(cards.nth(4)).toContainText('3');
  await expect(cards.nth(5)).toContainText('1');
  await expect(cards.nth(6)).toContainText('demo-summary');
  await expect(page.locator('[data-call-id]')).toHaveCount(5);
  await expect(page.locator('[data-lane-type]')).toHaveCount(2);
  await expect(
    page.locator('[data-lane-type="model"] [data-overview-call-id]')
  ).toHaveCount(2);
  await expect(
    page.locator('[data-lane-type="tool"] [data-overview-call-id]')
  ).toHaveCount(3);
  await expect(
    page.locator(
      '[data-call-id="tool-read"] .timeline-call__summary'
    )
  ).toContainText('export function demo()');

  await page.locator('[data-call-id="tool-read"]').click();
  await expect(page.locator('.call-detail')).toContainText('src/demo.ts');
  const rawToggle = page.locator('.raw-viewer__toggle');
  await expect(rawToggle).toBeDisabled();
  await expect(rawToggle).toContainText('示例数据不提供 raw 文件');

  expect(apiRequests).toEqual(['/api/v1/examples/default']);
  expect(
    apiRequests.some(
      (path) =>
        path.includes('/workspaces') ||
        path.includes('/sessions') ||
        path.includes('/traces/') ||
        path.endsWith('/raw')
    )
  ).toBe(false);
  expect(consoleErrors).toEqual([]);

  await revealOverview(page);
  await page.locator('.app-shell__detail').evaluate((element) => {
    element.scrollTop = 0;
  });
  await page.screenshot({
    path: screenshot('task-004-example-desktop.png'),
    fullPage: true
  });
});

test('real and equal-width modes preserve original timing text', async ({ page }) => {
  await page.goto('/examples/default', { waitUntil: 'networkidle' });
  const timing = page.locator(
    '[data-call-id="tool-read"] .timeline-call__timing'
  );
  const originalTiming = await timing.locator('span').allTextContents();
  const modelCall = page.locator(
    '[data-overview-call-id="model-summary"]'
  );
  const ttftRatio = async (): Promise<number> => {
    const values = await modelCall.evaluate((element) => {
      const bar = element.querySelector<HTMLElement>('.overview-call__bar');
      const ttft = element.querySelector<HTMLElement>('.overview-call__ttft');
      return {
        barWidth: bar?.getBoundingClientRect().width ?? 0,
        ttftWidth: ttft?.getBoundingClientRect().width ?? 0
      };
    });
    return values.barWidth > 0 ? values.ttftWidth / values.barWidth : 0;
  };
  expect(await ttftRatio()).toBeCloseTo(680 / 3_000, 2);
  const modelPlanWidth = await overviewBarWidth(page, 'model-plan');
  const modelSummaryWidth = await overviewBarWidth(
    page,
    'model-summary'
  );
  expect(Math.abs(modelPlanWidth - modelSummaryWidth)).toBeGreaterThan(20);

  await page.getByRole('button', { name: '等宽步骤' }).click();
  await expect(
    page.getByRole('button', { name: '等宽步骤' })
  ).toHaveAttribute('aria-pressed', 'true');
  expect(await timing.locator('span').allTextContents()).toEqual(
    originalTiming
  );
  expect(await ttftRatio()).toBeCloseTo(680 / 3_000, 2);
  const equalPlanWidth = await overviewBarWidth(page, 'model-plan');
  const equalSummaryWidth = await overviewBarWidth(
    page,
    'model-summary'
  );
  expect(Math.abs(equalPlanWidth - equalSummaryWidth)).toBeLessThan(1);
  await revealOverview(page);
  await page.screenshot({
    path: screenshot('task-004-example-equal-step.png'),
    fullPage: true
  });

  await page.getByRole('button', { name: '真实时长' }).click();
  await expect(
    page.getByRole('button', { name: '真实时长' })
  ).toHaveAttribute('aria-pressed', 'true');
  expect(await timing.locator('span').allTextContents()).toEqual(
    originalTiming
  );
});

test('model detail exposes TTFT and generation duration separately', async ({
  page
}) => {
  await page.goto('/examples/default', { waitUntil: 'networkidle' });

  await page.locator('[data-overview-call-id="model-summary"]').click();
  const detail = page.locator('.call-detail');
  await expect(detail).toContainText('模型指标');
  await expect(detail).toContainText('680 ms');
  await expect(detail).toContainText('3.00 s');
  await revealOverview(page);
  await page.locator('.app-shell__detail').evaluate((element) => {
    element.scrollTop = 0;
  });
  await page.screenshot({
    path: screenshot('task-004-example-model-detail.png'),
    fullPage: true
  });
});

test('search, Turn fold, and Tool Call fold remain independently usable', async ({
  page
}) => {
  await page.goto('/examples/default', { waitUntil: 'networkidle' });

  const firstTurn = page.locator('[data-turn-id="turn-1"]');
  await firstTurn.locator('.turn-group__fold').click();
  await expect(page.locator('[data-call-id="model-plan"]')).toHaveCount(0);
  await firstTurn.locator('.turn-group__fold').click();
  await expect(page.locator('[data-call-id="model-plan"]')).toBeVisible();

  await page.getByRole('button', { name: '调用 (Tool Call)' }).click();
  await expect(page.locator('[data-call-id="model-plan"]')).toBeVisible();
  await expect(page.locator('[data-call-id="tool-read"]')).toHaveCount(0);
  await expect(page.locator('.tool-fold-summary').first()).toContainText(
    '2 个工具调用'
  );

  await page.getByRole('searchbox').fill('src/demo.ts');
  await expect(page.getByTestId('result-scope')).toHaveText(
    '局部结果 1 / 全部 5'
  );
  await expect(page.locator('.summary-card').nth(2)).toContainText('5');
  await revealOverview(page);
  await page.screenshot({
    path: screenshot('task-004-search-fold.png'),
    fullPage: true
  });
});

test('fixture tool raw loads on demand and stays text-only', async ({ page }) => {
  const trace = createInteractionTrace();
  await interceptTraceApi(page, trace);
  await page.route(
    new RegExp(
      `/api/v1/traces/${trace.traceId}/calls/tool-read/raw$`
    ),
    (route) =>
      route.fulfill({
        headers: { 'cache-control': 'no-store' },
        json: {
          data: {
            callId: 'tool-read',
            contentType: 'application/json',
            content: {
              arguments: { path: '<workspace>/docs/README.md' },
              result: { text: '<script>unsafe()</script> fixture content' }
            },
            truncated: false,
            redactedFields: ['arguments.apiKey']
          }
        }
      })
  );
  await page.goto('/traces/trace-test', { waitUntil: 'networkidle' });
  await page.locator('[data-call-id="tool-read"]').click();
  await page.getByRole('button', { name: /原始内容/ }).click();

  await expect(page.locator('.raw-viewer')).toContainText('fixture content');
  await expect(page.locator('.raw-viewer')).toContainText(
    'arguments.apiKey'
  );
  await expect(page.locator('.raw-viewer script')).toHaveCount(0);
  await revealOverview(page);
  await page.locator('.app-shell__detail').evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await page.screenshot({
    path: screenshot('task-004-tool-raw-fixture.png'),
    fullPage: true
  });
});

test('deep-link refresh keeps the selected Trace route', async ({ page }) => {
  const trace = createInteractionTrace();
  await interceptTraceApi(page, trace);

  await page.goto(`/traces/${trace.traceId}`, { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: /2 个 Turn/ })).toBeVisible();
  await page.reload({ waitUntil: 'networkidle' });

  await expect(page).toHaveURL(new RegExp(`/traces/${trace.traceId}$`));
  await expect(page.getByRole('heading', { name: /2 个 Turn/ })).toBeVisible();
  await expect(page.locator('[data-call-id]')).toHaveCount(5);
});

test.describe('390px example navigation and detail drawers', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('opens both drawers and keeps the example offline', async ({ page }) => {
    const catalogRequests: string[] = [];
    page.on('request', (request) => {
      const path = new URL(request.url()).pathname;
      if (
        path.includes('/workspaces') ||
        path.includes('/sessions') ||
        path.includes('/traces/')
      ) {
        catalogRequests.push(path);
      }
    });
    await page.goto('/examples/default', { waitUntil: 'networkidle' });

    await page.getByRole('button', { name: '导航' }).click();
    const navigation = page.getByRole('dialog', { name: '轨迹导航' });
    await expect(navigation).toBeVisible();
    await expect(navigation).toContainText('内置脱敏轨迹');
    await navigation.getByRole('button', { name: '关闭导航' }).click();
    await expect(navigation).toBeHidden();

    await page.locator('[data-call-id="tool-read"]').click();
    const detail = page.getByRole('dialog', { name: '调用详情' });
    await expect(detail).toBeVisible();
    await expect(detail).toContainText('示例数据不提供 raw 文件');
    expect(catalogRequests).toEqual([]);
    await page.waitForTimeout(250);
    await page.screenshot({
      path: screenshot('task-004-example-mobile.png'),
      fullPage: true
    });
  });
});

test('50 Turn / 500 Call sample loads and remains interactive', async ({
  page
}) => {
  const trace = createLargeTrace();
  await interceptTraceApi(page, trace);
  const startedAt = Date.now();
  await page.goto(`/traces/${trace.traceId}`, { waitUntil: 'networkidle' });
  await expect(page.locator('[data-call-id]')).toHaveCount(500);
  const loadMs = Date.now() - startedAt;

  await expect(page.locator('[data-turn-id]')).toHaveCount(50);
  for (let index = 0; index < 6; index += 1) {
    await page.getByRole('button', { name: '放大时间轴' }).click();
  }
  await page.locator('[data-call-id="model-25-0"]').click();
  await expect(page.getByRole('heading', { name: 'model-1', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '等宽步骤' }).click();
  await page.getByRole('button', { name: '真实时长' }).click();
  await expect(page.locator('.summary-card').nth(2)).toContainText('500');
  await revealOverview(page);
  test.info().annotations.push({
    type: 'performance',
    description: `50 Turn / 500 Call loaded in ${loadMs} ms`
  });
  console.log(
    JSON.stringify({
      scenario: '50-turn-500-call',
      loadMs,
      renderedRows: 500,
      interactive: true
    })
  );
  await page.screenshot({
    path: screenshot('task-004-50-turn-500-call.png'),
    fullPage: true
  });
});

test('2000 Call trace uses segmented rendering without dropping data', async ({
  page
}) => {
  const trace = createTraceWithCallCount(2_000);
  await interceptTraceApi(page, trace);
  const startedAt = Date.now();
  await page.goto(`/traces/${trace.traceId}`, { waitUntil: 'networkidle' });
  await expect(page.locator('.summary-card').nth(2)).toContainText('2000');
  const loadMs = Date.now() - startedAt;

  await expect(page.locator('.segment-navigation')).toContainText('1 / 5 段');
  await expect(page.locator('[data-call-id]')).toHaveCount(400);
  for (let index = 0; index < 4; index += 1) {
    await page.getByRole('button', { name: '下一段' }).click();
  }
  await expect(page.locator('.segment-navigation')).toContainText('5 / 5 段');
  await expect(page.locator('[data-call-id="call-1999"]')).toBeVisible();

  await page.getByRole('button', { name: '调用 (Tool Call)' }).click();
  await expect(page.locator('[data-call-id="call-1999"]')).toHaveCount(0);
  await expect(page.locator('.summary-card').nth(2)).toContainText('2000');
  await page.locator('.tool-fold-summary').first().click();
  await expect(page.locator('.tool-fold-summary').first()).toHaveAttribute(
    'aria-expanded',
    'true'
  );
  await revealOverview(page);

  test.info().annotations.push({
    type: 'performance',
    description: `2000 Call reached the last segment in ${loadMs} ms; viewport virtualization is not implemented`
  });
  console.log(
    JSON.stringify({
      scenario: '2000-call',
      loadMs,
      segments: 5,
      renderedRowsPerSegment: 400,
      allDataReachable: true,
      viewportVirtualization: false
    })
  );
  await page.screenshot({
    path: screenshot('task-004-2000-call-segment.png'),
    fullPage: true
  });
});

function screenshot(name: string): string {
  return fileURLToPath(new URL(`../../../check/assets/${name}`, import.meta.url));
}

async function revealOverview(page: Page): Promise<void> {
  await page.locator('.trace-overview').evaluate((element) => {
    element.scrollIntoView({ block: 'start', inline: 'nearest' });
  });
  await page.waitForTimeout(100);
}

async function overviewBarWidth(
  page: Page,
  callId: string
): Promise<number> {
  return (
    (await page
      .locator(
        `[data-overview-call-id="${callId}"] .overview-call__bar`
      )
      .boundingBox())?.width ?? 0
  );
}
