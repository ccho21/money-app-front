import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { BottomNav } from '@/components/BottomNav';
import { OnReturn } from '@/components/OnReturn';
import { getCurrentUser } from '@/server/auth';
import { countToReview } from '@/server/data';
import { readLock } from '@/server/lock';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!(await getCurrentUser())) redirect('/auth/signin');
  const jar = await cookies();
  const { passkey } = await readLock((name) => jar.get(name)?.value);

  return (
    <>
      <OnReturn lock={passkey !== null} />
      <main className='mx-auto max-w-xl px-4 pt-5 pb-28'>{children}</main>
      <BottomNav toReview={await countToReview()} />
    </>
  );
}
