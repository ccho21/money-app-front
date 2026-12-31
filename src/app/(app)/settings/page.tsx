import { getCurrentUser } from '@/server/auth';
import { listCategories, listRules } from '@/server/data';
import { CategoryList, RuleList, SignOutButton } from './SettingsLists';

export default async function SettingsPage() {
  const [user, categories, rules] = await Promise.all([
    getCurrentUser(),
    listCategories(),
    listRules(),
  ]);
  return (
    <div className='space-y-8'>
      <h1 className='text-lg font-semibold'>설정</h1>
      <CategoryList categories={categories} />
      <RuleList rules={rules} />
      <section className='space-y-3'>
        <h2 className='font-semibold'>계정</h2>
        <p className='text-muted-foreground text-sm'>{user?.email}</p>
        <SignOutButton />
      </section>
    </div>
  );
}
