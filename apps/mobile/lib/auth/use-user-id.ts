import { useAuth } from '@/lib/auth/auth-context';

export function useUserId(): string | null {
  return useAuth().user?.id ?? null;
}
