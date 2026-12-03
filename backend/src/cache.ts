import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

interface Entry {
  value: unknown;
  at: number;
  ttl: number;
}

export class TtlCache {
  private entries = new Map<string, Entry>();
  private readonly clock: () => number;
  private readonly dir?: string;

  constructor(opts: { clock?: () => number; dir?: string } = {}) {
    this.clock = opts.clock ?? Date.now;
    this.dir = opts.dir;
    if (this.dir) mkdirSync(this.dir, { recursive: true });
  }

  async getOrLoad<T>(
    key: string,
    ttlFor: (value: T) => number,
    loader: () => Promise<T>,
  ): Promise<{ value: T; stale: boolean; fetchedAt: string }> {
    const existing = this.entries.get(key) ?? this.readDisk(key);
    const now = this.clock();
    if (existing && now - existing.at < existing.ttl) {
      this.entries.set(key, existing);
      return { value: existing.value as T, stale: false, fetchedAt: new Date(existing.at).toISOString() };
    }
    try {
      const value = await loader();
      const entry: Entry = { value, at: this.clock(), ttl: ttlFor(value) };
      this.entries.set(key, entry);
      this.writeDisk(key, entry);
      return { value, stale: false, fetchedAt: new Date(entry.at).toISOString() };
    } catch (error) {
      if (existing) {
        this.entries.set(key, existing);
        return { value: existing.value as T, stale: true, fetchedAt: new Date(existing.at).toISOString() };
      }
      throw error;
    }
  }

  expire(key?: string) {
    if (!key) {
      for (const entry of this.entries.values()) entry.at = 0;
      return;
    }
    const entry = this.entries.get(key);
    if (entry) entry.at = 0;
  }

  private file(key: string) {
    if (!this.dir) return undefined;
    const name = createHash('sha1').update(key).digest('hex');
    return path.join(this.dir, `${name}.json`);
  }

  private readDisk(key: string): Entry | undefined {
    const file = this.file(key);
    if (!file) return undefined;
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8')) as Entry;
      if (!parsed || typeof parsed.at !== 'number') return undefined;
      return parsed;
    } catch {
      return undefined;
    }
  }

  private writeDisk(key: string, entry: Entry) {
    const file = this.file(key);
    if (!file) return;
    try {
      writeFileSync(file, JSON.stringify(entry));
    } catch {
      // Disk cache is best-effort. Memory still serves the response.
    }
  }
}
