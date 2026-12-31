import { notFound } from 'next/navigation';
import { isUuid } from '@/lib/scope';
import { getTransaction, listCategories } from '@/server/data';
import { EditTransaction } from './EditTransaction';

export default async function TransactionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const tx = isUuid(id) ? await getTransaction(id) : null;
  if (!tx) notFound();
  return <EditTransaction tx={tx} categories={await listCategories()} />;
}
