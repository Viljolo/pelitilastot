/**
 * On-device replacement for the backend logo proxy: remembers the public HTTPS
 * logo/headshot URL for each team or player key so the UI can load it directly.
 */
export function createLogoStore() {
  const upstream = new Map<string, string>();
  return {
    remember(key: string, url?: string | null) {
      if (!key || !url || !url.startsWith('https://')) return;
      upstream.set(key, url);
    },
    url(key: string): string | undefined {
      return upstream.get(key);
    },
    has(key: string) {
      return upstream.has(key);
    },
  };
}

export type LogoStore = ReturnType<typeof createLogoStore>;
