import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { buildApp } from './app.js';

const port = Number(process.env.PORT ?? 8787);
const defaultStaticRoot = fileURLToPath(
  new URL('../../../frontend/dist', import.meta.url)
);
const staticRoot = resolve(
  process.env.FRONTEND_DIST_DIR ?? defaultStaticRoot
);

const app = await buildApp({
  staticRoot,
  logger: true
});

await app.listen({
  host: '127.0.0.1',
  port
});
