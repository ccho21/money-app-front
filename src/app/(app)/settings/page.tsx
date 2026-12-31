import { cookies } from 'next/headers';
import { getCurrentUser } from '@/server/auth';
import { listCategories, listJoins, listRules } from '@/server/data';
import { readLock } from '@/server/lock';
import { LockSwitch } from './LockSwitch';
import { CategoryList, JoinList, RuleList, SignOutButton } from './SettingsLists';

export default async function SettingsPage() {
  const jar = await cookies();
  const [user, { passkey }, categories, joins, rules] = await Promise.all([
    getCurrentUser(),
    readLock((name) => jar.get(name)?.value),
    listCategories(),
    listJoins(),
    listRules(),
  ]);
  return (
    <div className='space-y-8'>
      <h1 className='text-lg font-semibold'>설정</h1>
      <LockSwitch on={passkey !== null} />
      <CategoryList categories={categories} />
      <JoinList joins={joins} />
      <RuleList rules={rules} />
      <section className='space-y-3'>
        <h2 className='font-semibold'>계정</h2>
        <p className='text-muted-foreground text-sm'>{user?.email}</p>
        <SignOutButton />
      </section>
    </div>
  );
}
