import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The mobile app runs the same adapters on-device (mobile/src/direct).
// Keep them in sync with `node mobile/scripts/sync-direct.mjs`.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const files = [
  'service.ts',
  'mockLive.ts',
  'util.ts',
  'labels.ts',
  ...readdirSync(path.join(root, 'backend/src/adapters')).map((file) => `adapters/${file}`),
];

describe('mobile on-device adapters', () => {
  for (const file of files) {
    it(`${file} matches backend`, () => {
      expect(readFileSync(path.join(root, 'mobile/src/direct', file), 'utf8')).toBe(
        readFileSync(path.join(root, 'backend/src', file), 'utf8'),
      );
    });
  }
});
