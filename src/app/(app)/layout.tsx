import { redirect } from 'next/navigation';
import { BottomNav } from '@/components/BottomNav';
import { getCurrentUser } from '@/server/auth';
import { countToReview } from '@/server/data';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!(await getCurrentUser())) redirect('/auth/signin');

  return (
    <>
      <main className='mx-auto max-w-xl px-4 pt-5 pb-28'>{children}</main>
      <BottomNav toReview={await countToReview()} />
    </>
  );
}
