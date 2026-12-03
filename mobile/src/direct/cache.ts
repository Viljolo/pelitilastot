/**
 * Mobile TTL cache: memory first, with a best-effort persistent copy
 * (AsyncStorage on device) so a stale value can still be shown offline.
 */
export interface CacheStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

interface Entry {
  value: unknown;
  at: number;
  ttl: number;
}

const PREFIX = 'tulostaulu:cache:';

export class TtlCache {
  private entries = new Map<string, Entry>();
  private readonly clock: () => number;
  private readonly storage?: CacheStorage;
  private inflight = new Map<string, Promise<unknown>>();

  constructor(opts: { clock?: () => number; storage?: CacheStorage } = {}) {
    this.clock = opts.clock ?? Date.now;
    this.storage = opts.storage;
  }

  async getOrLoad<T>(
    key: string,
    ttlFor: (value: T) => number,
    loader: () => Promise<T>,
  ): Promise<{ value: T; stale: boolean; fetchedAt: string }> {
    const existing = this.entries.get(key) ?? (await this.readStorage(key));
    const now = this.clock();
    if (existing && now - existing.at < existing.ttl) {
      this.entries.set(key, existing);
      return { value: existing.value as T, stale: false, fetchedAt: new Date(existing.at).toISOString() };
    }
    try {
      let pending = this.inflight.get(key) as Promise<T> | undefined;
      if (!pending) {
        pending = loader();
        this.inflight.set(key, pending);
      }
      let value: T;
      try {
        value = await pending;
      } finally {
        this.inflight.delete(key);
      }
      const entry: Entry = { value, at: this.clock(), ttl: ttlFor(value) };
      this.entries.set(key, entry);
      void this.writeStorage(key, entry);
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

  private async readStorage(key: string): Promise<Entry | undefined> {
    if (!this.storage) return undefined;
    try {
      const raw = await this.storage.getItem(PREFIX + key);
      if (!raw) return undefined;
      const parsed = JSON.parse(raw) as Entry;
      if (!parsed || typeof parsed.at !== 'number' || typeof parsed.ttl !== 'number') return undefined;
      return parsed;
    } catch {
      return undefined;
    }
  }

  private async writeStorage(key: string, entry: Entry) {
    if (!this.storage) return;
    try {
      await this.storage.setItem(PREFIX + key, JSON.stringify(entry));
    } catch {
      // Persistent cache is best-effort. Memory still serves the response.
    }
  }
}
