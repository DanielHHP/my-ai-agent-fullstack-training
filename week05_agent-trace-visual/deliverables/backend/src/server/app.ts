import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import fastifyStatic from '@fastify/static';
import Fastify, {
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest
} from 'fastify';

export interface AppOptions {
  staticRoot?: string;
  logger?: boolean;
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

  app.get('/healthz', async () => ({ status: 'ok' }));

  app.get('/api/v1/meta', async () => ({
    data: {
      serviceVersion: '0.1.0',
      schemaVersions: [1],
      supportedPiVersionRange: '>=1.5.0 <2.0.0',
      dataSourceLabel: 'Local Pi traces',
      readOnly: true
    },
    meta: {
      requestId: 'bootstrap',
      generatedAt: new Date().toISOString()
    }
  }));

  if (options.staticRoot) {
    const root = resolve(options.staticRoot);
    if (existsSync(root)) {
      await app.register(fastifyStatic, {
        root,
        prefix: '/'
      });
    }
  }

  return app;
}
