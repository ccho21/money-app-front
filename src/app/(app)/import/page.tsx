import { listAccounts } from '@/server/data';
import { ImportForm } from './ImportForm';

export default async function ImportPage() {
  const saved = (await listAccounts()).map((a) => a.name);
  return <ImportForm cards={[...new Set(['BMO', 'PC', 'CIBC', ...saved])]} />;
}
