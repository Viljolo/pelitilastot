// Copies the platform-neutral adapter code from backend/src into mobile/src/direct
// so the iOS/Android app can fetch NHL and Liiga data directly over HTTPS without
// the Fastify proxy. cache.ts, http.ts and logos.ts are mobile-specific and are not copied.
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const from = path.resolve(here, '../../backend/src');
const to = path.resolve(here, '../src/direct');
const files = ['service.ts', 'mockLive.ts', 'util.ts', 'labels.ts'];

mkdirSync(path.join(to, 'adapters'), { recursive: true });
for (const file of files) copyFileSync(path.join(from, file), path.join(to, file));
for (const file of readdirSync(path.join(from, 'adapters'))) {
  if (file.endsWith('.ts')) copyFileSync(path.join(from, 'adapters', file), path.join(to, 'adapters', file));
}
console.log(`synced ${from} -> ${to}`);
