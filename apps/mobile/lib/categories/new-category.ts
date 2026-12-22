import { router } from 'expo-router';

type Kind = 'expense' | 'income';

let waiting: ((categoryId: string | null) => void) | null = null;

export function settleNewCategory(categoryId: string | null) {
  const resolve = waiting;
  waiting = null;
  resolve?.(categoryId);
}

export function pickNewCategory(type: Kind): Promise<string | null> {
  settleNewCategory(null);
  return new Promise((resolve) => {
    waiting = resolve;
    router.push({ pathname: '/categories/form', params: { type } });
  });
}
