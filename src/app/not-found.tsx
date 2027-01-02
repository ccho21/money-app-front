import Link from 'next/link';
import { SearchX } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <main className='flex min-h-svh flex-col items-center justify-center gap-6 p-6 text-center'>
      <SearchX className='text-primary size-10' aria-hidden />
      <div className='space-y-2'>
        <h1 className='text-xl font-semibold'>찾는 화면이 없어요</h1>
        <p className='text-muted-foreground text-sm'>주소가 잘못됐거나 없어진 화면이에요.</p>
      </div>
      <Button asChild size='lg' className='w-full max-w-xs'>
        <Link href='/'>홈으로</Link>
      </Button>
    </main>
  );
}
