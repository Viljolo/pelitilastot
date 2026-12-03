export type JsonFetcher = (url: string) => Promise<unknown>;

const TIMEOUT_MS = 15_000;

export function createHttpFetcher(fetchImpl: typeof fetch = globalThis.fetch): JsonFetcher {
  return async (url: string) => {
    if (!url.startsWith('https://')) throw new Error('Only https upstreams are allowed');
    const controller = typeof AbortController === 'function' ? new AbortController() : undefined;
    const timer = controller ? setTimeout(() => controller.abort(), TIMEOUT_MS) : undefined;
    try {
      const response = await fetchImpl(url, {
        headers: { accept: 'application/json' },
        credentials: 'omit',
        signal: controller?.signal,
      });
      if (!response.ok) throw new Error(`Upstream ${response.status}`);
      return (await response.json()) as unknown;
    } finally {
      if (timer) clearTimeout(timer);
    }
  };
}
