import { countToReview, listCategories, listToReview } from '@/server/data';
import { ReviewQueue } from './ReviewQueue';

export default async function ReviewPage() {
  const [items, total, categories] = await Promise.all([
    listToReview(),
    countToReview(),
    listCategories(),
  ]);
  return <ReviewQueue items={items} total={total} categories={categories} />;
}
