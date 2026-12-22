import { redirect } from 'next/navigation';
import { oldReviewHref } from '@/lib/review-view';

export default async function ReviewPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { view, capture } = await searchParams;
  redirect(oldReviewHref(typeof view === 'string' ? view : null, typeof capture === 'string' ? capture : null));
}
