import { useSyncExternalStore, type ReactNode } from 'react';

let current: ReactNode | null = null;
const listeners = new Set<() => void>();

export function setTabBarTakeover(node: ReactNode | null) {
  current = node;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useTabBarTakeover(): ReactNode | null {
  return useSyncExternalStore(subscribe, () => current);
}
