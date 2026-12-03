import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const KEY = 'tulospalvelu.favorites.v1';

interface FavoritesValue {
  ready: boolean;
  ids: Set<string>;
  list: string[];
  toggle: (teamId: string) => void;
  has: (teamId: string) => boolean;
}

const FavoritesContext = createContext<FavoritesValue | null>(null);

export function FavoritesProvider({ children }: { children: React.ReactNode }) {
  const [list, setList] = useState<string[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (cancelled || !raw) return;
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          setList(parsed.filter((item): item is string => typeof item === 'string'));
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    AsyncStorage.setItem(KEY, JSON.stringify(list)).catch(() => undefined);
  }, [list, ready]);

  const toggle = useCallback((teamId: string) => {
    setList((current) => (current.includes(teamId) ? current.filter((id) => id !== teamId) : [...current, teamId]));
  }, []);

  const value = useMemo<FavoritesValue>(
    () => ({
      ready,
      list,
      ids: new Set(list),
      toggle,
      has: (teamId: string) => list.includes(teamId),
    }),
    [list, ready, toggle],
  );

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export function useFavorites() {
  const value = useContext(FavoritesContext);
  if (!value) throw new Error('Suosikit puuttuvat');
  return value;
}
