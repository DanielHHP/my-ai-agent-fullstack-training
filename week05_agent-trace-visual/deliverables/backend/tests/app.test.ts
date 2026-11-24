import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/server/app.js';

const apps: Awaited<ReturnType<typeof buildApp>>[] = [];

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

describe('local API scaffold', () => {
  it('returns health status', async () => {
    const app = await buildApp();
    apps.push(app);

    const response = await app.inject({
      method: 'GET',
      url: '/healthz',
      headers: {
        host: '127.0.0.1:8787'
      }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok' });
  });

  it('rejects non-local hosts', async () => {
    const app = await buildApp();
    apps.push(app);

    const response = await app.inject({
      method: 'GET',
      url: '/healthz',
      headers: {
        host: 'example.com'
      }
    });

    expect(response.statusCode).toBe(403);
  });
});
