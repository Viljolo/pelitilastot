import type { BinaryFetcher } from './http.js';

interface CachedLogo {
  body: Buffer;
  contentType: string;
  at: number;
}

export function createLogoStore(fetchBinary: BinaryFetcher) {
  const upstream = new Map<string, string>();
  const memory = new Map<string, CachedLogo>();

  return {
    remember(teamId: string, url?: string | null) {
      if (!teamId || !url || !url.startsWith('https://')) return;
      upstream.set(teamId, url);
    },
    async read(teamId: string): Promise<CachedLogo | undefined> {
      const cached = memory.get(teamId);
      if (cached && Date.now() - cached.at < 24 * 60 * 60 * 1000) return cached;
      const url = upstream.get(teamId);
      if (!url) return undefined;
      const loaded = await fetchBinary(url);
      const entry = { ...loaded, at: Date.now() };
      memory.set(teamId, entry);
      return entry;
    },
    has(teamId: string) {
      return upstream.has(teamId);
    },
  };
}

export type LogoStore = ReturnType<typeof createLogoStore>;
