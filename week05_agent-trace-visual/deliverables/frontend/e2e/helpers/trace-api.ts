import type { Page } from '@playwright/test';
import type { TraceView } from '@pi-trace-visual/shared';

export async function interceptTraceApi(
  page: Page,
  trace: TraceView
): Promise<void> {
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
