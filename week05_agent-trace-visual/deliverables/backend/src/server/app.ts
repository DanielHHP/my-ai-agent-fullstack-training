import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import fastifyStatic from '@fastify/static';
import Fastify, {
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest
} from 'fastify';
import { TraceCatalog } from '../catalog/trace-catalog.js';
import { resolveTraceRoot } from '../catalog/trace-root.js';

export interface AppOptions {
  staticRoot?: string;
  logger?: boolean;
  catalog?: TraceCatalog;
}

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

function hostnameFromHeader(hostHeader: string | undefined): string {
  if (!hostHeader) {
    return '';
  }

  const lastColon = hostHeader.lastIndexOf(':');
  if (lastColon > 0 && !hostHeader.endsWith(']')) {
    return hostHeader.slice(0, lastColon);
  }

  return hostHeader;
}

export async function buildApp(options: AppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: options.logger ?? false
  });
  const catalog =
    options.catalog ?? new TraceCatalog({ root: resolveTraceRoot() });

  app.addHook(
    'onRequest',
    async (request: FastifyRequest, reply: FastifyReply) => {
      const hostname = hostnameFromHeader(request.headers.host);
      if (!LOCAL_HOSTS.has(hostname)) {
        await reply.code(403).send({
          error: {
            code: 'HOST_NOT_ALLOWED',
            message: 'Only local access is supported.',
            requestId: request.id
          }
        });
      }
    }
  );

  app.setErrorHandler((error, request, reply) => {
    if (
      error instanceof Error &&
      error.message === 'DATA_SOURCE_UNAVAILABLE'
    ) {
      return reply.code(503).send({
        error: {
          code: 'DATA_SOURCE_UNAVAILABLE',
          message: 'The local trace directory is unavailable.',
          requestId: request.id
        }
      });
    }

    return reply.code(500).send({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'The local trace service could not complete the request.',
        requestId: request.id
      }
    });
  });

  app.get('/healthz', async () => ({ status: 'ok' }));

  app.get('/api/v1/meta', async (request) => ({
    data: {
      serviceVersion: '0.1.0',
      schemaVersions: [1],
      supportedPiVersionRange: '>=1.5.0 <2.0.0',
      dataSourceLabel: 'Local Pi traces',
      readOnly: true
    },
    meta: {
      requestId: request.id,
      generatedAt: new Date().toISOString()
    }
  }));

  app.get('/api/v1/workspaces', async (request) => ({
    data: {
      items: [
        {
          id: 'local',
          name: 'Local Pi traces',
          sourceType: 'filesystem',
          readOnly: true
        }
      ]
    },
    meta: {
      requestId: request.id,
      generatedAt: new Date().toISOString()
    }
  }));

  app.get<{ Querystring: { limit?: string } }>(
    '/api/v1/sessions',
    async (request, reply) => {
      const requestedLimit = Number(request.query.limit ?? 50);
      const limit =
        Number.isInteger(requestedLimit) && requestedLimit > 0
          ? Math.min(requestedLimit, 200)
          : 50;
      const sessions = await catalog.listSessions();

      return reply.send({
        data: {
          items: sessions.slice(0, limit),
          nextCursor: null
        },
        meta: {
          requestId: request.id,
          generatedAt: new Date().toISOString(),
          catalogWarnings: catalog.getWarnings()
        }
      });
    }
  );

  app.get<{ Params: { sessionId: string } }>(
    '/api/v1/sessions/:sessionId/traces',
    async (request, reply) => {
      const traces = await catalog.listTraces(request.params.sessionId);
      if (!traces) {
        return reply.code(404).send({
          error: {
            code: 'SESSION_NOT_FOUND',
            message: 'Session does not exist or contains no readable traces.',
            requestId: request.id
          }
        });
      }

      return reply.send({
        data: {
          items: traces
        },
        meta: {
          requestId: request.id,
          generatedAt: new Date().toISOString(),
          catalogWarnings: catalog.getWarnings()
        }
      });
    }
  );

  app.get<{ Params: { traceId: string } }>(
    '/api/v1/traces/:traceId',
    async (request, reply) => {
      const trace = await catalog.getTrace(request.params.traceId);
      if (!trace) {
        return reply.code(404).send({
          error: {
            code: 'TRACE_NOT_FOUND',
            message: 'Trace does not exist or cannot be read.',
            requestId: request.id
          }
        });
      }

      return reply.send({
        data: trace,
        meta: {
          requestId: request.id,
          generatedAt: new Date().toISOString(),
          catalogWarnings: catalog.getWarnings()
        }
      });
    }
  );

  let serveSpaFallback = false;
  if (options.staticRoot) {
    const root = resolve(options.staticRoot);
    const indexFile = resolve(root, 'index.html');
    if (existsSync(root) && existsSync(indexFile)) {
      await app.register(fastifyStatic, {
        root,
        prefix: '/'
      });
      serveSpaFallback = true;
    }
  }

  app.setNotFoundHandler(async (request, reply) => {
    const pathname = (request.raw.url ?? '/').split('?')[0] ?? '/';
    const isSpaRoute =
      pathname === '/' ||
      pathname === '/traces' ||
      pathname.startsWith('/traces/') ||
      pathname === '/examples' ||
      pathname.startsWith('/examples/');

    if (
      serveSpaFallback &&
      (request.method === 'GET' || request.method === 'HEAD') &&
      isSpaRoute &&
      options.staticRoot
    ) {
      const html = await readFile(
        resolve(options.staticRoot, 'index.html'),
        'utf8'
      );
      return reply
        .code(200)
        .header('cache-control', 'no-cache')
        .type('text/html; charset=utf-8')
        .send(html);
    }

    return reply.code(404).send({
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: 'Route does not exist.',
        requestId: request.id
      }
    });
  });

  return app;
}
