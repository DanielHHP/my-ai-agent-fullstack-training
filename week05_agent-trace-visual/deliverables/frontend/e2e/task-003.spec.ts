import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import type { TraceView } from '@pi-trace-visual/shared';
import {
  createTask003InteractionTrace,
  createTraceWithCallCount
} from '../src/__tests__/fixtures/trace-fixtures';

test('500 Call trace scrolls, selects, switches time mode, and preserves totals', async ({
  page
}) => {
  const trace = createTraceWithCallCount(500);
  await interceptTrace(page, trace);
  await page.goto('/traces/trace-test', { waitUntil: 'networkidle' });

  const rows = page.locator('[data-call-id]');
  await expect(rows).toHaveCount(500);
  const scroller = page.locator('.turn-timeline__scroll');
  const before = await scroller.evaluate((element) => ({
    scrollTop: element.scrollTop,
    scrollHeight: element.scrollHeight,
    clientHeight: element.clientHeight
  }));
  expect(before.scrollHeight).toBeGreaterThan(before.clientHeight);

  await scroller.evaluate((element) => {
    element.scrollTop = 1_200;
    element.dispatchEvent(new Event('scroll'));
  });
  await expect
    .poll(() => scroller.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(0);

  await page.locator('[data-call-id="call-250"]').click();
  await expect(page.getByRole('heading', { name: 'model-a', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '等宽步骤' }).click();
  await expect(
    page.getByRole('button', { name: '等宽步骤' })
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '真实时长' }).click();
  await expect(
    page.getByRole('button', { name: '真实时长' })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.summary-card').nth(2)).toContainText('500');

  await page.screenshot({
    path: screenshot('task-003-500-call.png'),
    fullPage: true
  });
});

test('multi-tool, failed, and parallel fixture keeps search, fold, mode, and selection independent', async ({
  page
}) => {
  const trace = createTask003InteractionTrace();
  await interceptTrace(page, trace);
  await page.goto('/traces/trace-test', { waitUntil: 'networkidle' });

  const search = page.getByRole('searchbox');
  await search.fill('README content');
  await expect(page.getByTestId('result-scope')).toHaveText(
    '局部结果 1 / 全部 5'
  );
  await page.locator('[data-call-id="tool-read"]').click();
  await page.getByRole('button', { name: '调用 (Tool Call)' }).click();
  await expect(page.locator('[data-call-id="tool-read"]')).toHaveCount(0);
  await expect(page.locator('.tool-fold-summary')).toContainText(
    '1 个工具调用'
  );
  await expect(page.locator('.hidden-notice--fold')).toContainText(
    '选中调用位于折叠内容中'
  );

  await page.getByRole('button', { name: '等宽步骤' }).click();
  await page.locator('.tool-fold-summary').click();
  await expect(page.locator('[data-call-id="tool-read"]')).toBeVisible();
  await expect(
    page.locator('[data-call-id="tool-read"]')
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.call-detail')).toContainText('tool-read');

  await search.fill('');
  await expect(page.getByTestId('result-scope')).toHaveText('全量结果 5');
  await page.getByRole('button', { name: '失败', exact: true }).click();
  await expect(page.getByTestId('result-scope')).toHaveText(
    '局部结果 1 / 全部 5'
  );
  await expect(page.locator('[data-call-id="tool-failed"]')).toBeVisible();
  await expect(page.locator('.summary-card').nth(2)).toContainText('5');

  await page.screenshot({
    path: screenshot('task-003-filter-fold-parallel.png'),
    fullPage: true
  });
});

test('raw data loads only after explicit expansion', async ({
  page
}) => {
  const trace = createTask003InteractionTrace();
  const toolCall = trace.calls.find((call) => call.id === 'tool-read');
  if (!toolCall || toolCall.type !== 'tool') {
    throw new Error('raw fixture tool missing');
  }
  await interceptTrace(page, trace);
  await page.route(
    new RegExp(
      `/api/v1/traces/${trace.traceId}/calls/${toolCall.id}/raw$`
    ),
    (route) =>
      route.fulfill({
        status: 200,
        headers: {
          'cache-control': 'no-store'
        },
        json: {
          data: {
            callId: toolCall.id,
            contentType: 'application/json',
            content: {
              arguments: {
                path: 'docs/README.md'
              },
              result: {
                text: 'fixture raw content'
              }
            },
            truncated: false,
            redactedFields: []
          }
        }
      })
  );
  const rawRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/raw')) {
      rawRequests.push(request.url());
    }
  });
  await page.goto(`/traces/${trace.traceId}`, {
    waitUntil: 'networkidle'
  });
  await page.locator(`[data-call-id="${toolCall.id}"]`).click();
  await expect(page.locator('.call-detail')).toContainText('model-1');
  expect(rawRequests).toHaveLength(0);

  const rawResponse = page.waitForResponse(
    (response) =>
      response.url().includes('/raw') && response.status() === 200
  );
  await page.getByRole('button', { name: /原始内容/ }).click();
  const response = await rawResponse;
  expect(response.headers()['cache-control']).toBe('no-store');
  await expect(page.locator('.raw-viewer')).toContainText(
    'fixture raw content'
  );
  expect(rawRequests).toHaveLength(1);
});

test.describe('390px detail drawer', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('opens with trapped focus, closes with Escape, and restores focus', async ({
    page
  }) => {
    const trace = createTask003InteractionTrace();
    await interceptTrace(page, trace);
    await page.goto(`/traces/${trace.traceId}`, {
      waitUntil: 'networkidle'
    });
    const trigger = page.locator('[data-call-id="tool-read"]');
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();

    const drawer = page.getByRole('dialog', { name: '调用详情' });
    await expect(drawer).toBeVisible();
    expect(
      await page.evaluate(
        () => document.activeElement?.closest('#detail-drawer') !== null
      )
    ).toBe(true);

    await drawer.getByRole('button', { name: '关闭详情' }).focus();
    await page.keyboard.press('Shift+Tab');
    expect(
      await page.evaluate(
        () => document.activeElement?.closest('#detail-drawer') !== null
      )
    ).toBe(true);

    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(trigger).toBeFocused();
  });
});

async function interceptTrace(page: Page, trace: TraceView): Promise<void> {
  await page.route(/\/api\/v1\/workspaces$/, (route) =>
    route.fulfill({
      json: {
        data: {
          items: [
            {
              id: 'local',
              name: 'Local Pi traces',
              sourceType: 'filesystem',
              readOnly: true
            }
          ]
        }
      }
    })
  );
  await page.route(/\/api\/v1\/sessions(?:\?.*)?$/, (route) =>
    route.fulfill({
      json: {
        data: {
          items: [
            {
              id: trace.session.id,
              name: trace.session.name,
              cwdSummary: trace.session.cwdSummary,
              traceCount: 1,
              lastActivityAt: trace.startedAt
            }
          ],
          nextCursor: null
        },
        meta: { catalogWarnings: [] }
      }
    })
  );
  await page.route(
    new RegExp(`/api/v1/sessions/${trace.session.id}/traces$`),
    (route) =>
      route.fulfill({
        json: {
          data: {
            items: [
              {
                traceId: trace.traceId,
                startedAt: trace.startedAt,
                endedAt: trace.endedAt,
                totalDurationMs: trace.summary.totalDurationMs,
                turnCount: trace.summary.turnCount,
                callCount: trace.summary.callCount,
                modelCallCount: trace.summary.modelCallCount,
                toolCallCount: trace.summary.toolCallCount,
                errorCount: trace.summary.errorCount,
                mainModel: trace.summary.mainModel,
                status: trace.status,
                completeness: trace.completeness
              }
            ]
          },
          meta: { catalogWarnings: [] }
        }
      })
  );
  await page.route(
    new RegExp(`/api/v1/traces/${trace.traceId}$`),
    (route) =>
      route.fulfill({
        json: {
          data: trace,
          meta: { catalogWarnings: [] }
        }
      })
  );
}

function screenshot(name: string): string {
  return fileURLToPath(new URL(`../../../check/assets/${name}`, import.meta.url));
}
