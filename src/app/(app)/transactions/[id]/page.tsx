import { notFound } from 'next/navigation';
import { ShopMonths } from '@/components/ShopMonths';
import { isUuid } from '@/lib/scope';
import { getTransaction, listCategories, listSameShop } from '@/server/data';
import { EditTransaction } from './EditTransaction';

export default async function TransactionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const tx = isUuid(id) ? await getTransaction(id) : null;
  if (!tx) notFound();
  const [categories, sameShop] = await Promise.all([listCategories(), listSameShop(tx)]);
  return (
    <EditTransaction
      tx={tx}
      categories={categories}
      sameShop={sameShop.length}
      about={<ShopMonths tx={tx} />}
    />
  );
}
