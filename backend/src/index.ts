import { buildApp } from './app.js';

const port = Number(process.env.PORT || 4780);
const host = process.env.HOST || '0.0.0.0';
const cacheDir = process.env.CACHE_DIR || new URL('../data/cache', import.meta.url).pathname;

const app = await buildApp({ logger: true, cacheDir });

try {
  await app.listen({ port, host });
  app.log.info({ port, host }, 'Tulospalvelu API kuuntelee');
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
