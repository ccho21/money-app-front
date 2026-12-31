import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { BottomNav } from '@/components/BottomNav';
import { OnReturn } from '@/components/OnReturn';
import { Repaint } from '@/components/Repaint';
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
      <Repaint />
      {/* 짧은 화면도 1px은 움직일 수 있어야 Repaint가 듣는다. */}
      <main className='mx-auto min-h-[calc(100lvh+1px)] max-w-xl pt-[calc(1.25rem+env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pb-[calc(7rem+env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))]'>
        {children}
      </main>
      <BottomNav toReview={await countToReview()} />
    </>
  );
}
