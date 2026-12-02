import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

const keyFor = (orderId: string) => `pickup-checklist:${orderId}`;

/**
 * Which pickup locations the rider has ticked off, per order. Saved on this phone so a
 * location isn't collected twice after the app restarts.
 */
export function useCollectedStops(orderIds: string[]) {
  const [collected, setCollected] = useState<Record<string, string[]>>({});
  const idsKey = orderIds.join(',');

  useEffect(() => {
    const ids = idsKey ? idsKey.split(',') : [];
    if (!ids.length) return;
    let alive = true;
    AsyncStorage.multiGet(ids.map(keyFor))
      .then((pairs) => {
        if (!alive) return;
        const next: Record<string, string[]> = {};
        pairs.forEach(([, value], i) => {
          try {
            next[ids[i]] = value ? (JSON.parse(value) as string[]) : [];
          } catch {
            next[ids[i]] = [];
          }
        });
        setCollected((prev) => ({ ...prev, ...next }));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [idsKey]);

  const toggle = useCallback((orderId: string, stopKey: string) => {
    setCollected((prev) => {
      const current = prev[orderId] ?? [];
      const next = current.includes(stopKey)
        ? current.filter((k) => k !== stopKey)
        : [...current, stopKey];
      AsyncStorage.setItem(keyFor(orderId), JSON.stringify(next)).catch(() => {});
      return { ...prev, [orderId]: next };
    });
  }, []);

  return { collected, toggle };
}
