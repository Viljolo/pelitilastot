export type JsonFetcher = (url: string) => Promise<unknown>;

export type BinaryFetcher = (url: string) => Promise<{ body: Buffer; contentType: string }>;

const USER_AGENT = 'Tulospalvelu/1.0 (personal, non-commercial)';

export function createHttpFetcher(fetchImpl: typeof fetch = globalThis.fetch): JsonFetcher {
  return async (url: string) => {
    const response = await fetchImpl(url, {
      headers: { accept: 'application/json', 'user-agent': USER_AGENT },
      redirect: 'follow',
    });
    if (!response.ok) {
      throw new Error(`Upstream ${response.status} ${url}`);
    }
    return response.json() as Promise<unknown>;
  };
}

export function createBinaryFetcher(fetchImpl: typeof fetch = globalThis.fetch): BinaryFetcher {
  return async (url: string) => {
    if (!url.startsWith('https://')) throw new Error('Logo URL must be https');
    const response = await fetchImpl(url, {
      headers: { 'user-agent': USER_AGENT },
      redirect: 'follow',
    });
    if (!response.ok) throw new Error(`Logo ${response.status}`);
    const body = Buffer.from(await response.arrayBuffer());
    const contentType = response.headers.get('content-type') || 'application/octet-stream';
    return { body, contentType };
  };
}
