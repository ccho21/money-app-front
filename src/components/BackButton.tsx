'use client';

import { useRouter } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** 여러 화면에서 들어오는 곳에 쓴다. 보던 화면으로 돌아간다. */
export function BackButton({ fallback }: { fallback: string }) {
  const router = useRouter();
  return (
    <Button
      variant='ghost'
      className='-ml-3'
      onClick={() => (window.history.length > 1 ? router.back() : router.push(fallback))}
    >
      <ChevronLeft aria-hidden />
      뒤로
    </Button>
  );
}
