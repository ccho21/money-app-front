import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { OnReturn } from '@/components/OnReturn';
import { getSignedInUser } from '@/server/auth';
import { readLock, seal } from '@/server/lock';
import { Unlock } from './Unlock';

/** 이 앱 안의 주소만 받는다. */
const inside = (next: string | undefined) =>
  next && /^\/(?![/\\])/.test(next) && !next.startsWith('/unlock') ? next : '/';

export default async function UnlockPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  if (!(await getSignedInUser())) redirect('/auth/signin');
  const next = inside((await searchParams).next);
  const jar = await cookies();
  const { passkey, locked } = await readLock((name) => jar.get(name)?.value);
  if (!passkey || !locked) redirect(next);

  const challenge = randomBytes(32).toString('base64');
  return (
    <main className='flex min-h-svh flex-col items-center justify-center gap-6 p-6 text-center'>
      <OnReturn lock={false} />
      <Unlock
        id={passkey.id}
        challenge={challenge}
        ticket={await seal('app-challenge', { challenge }, 10 * 60)}
        next={next}
      />
    </main>
  );
}
