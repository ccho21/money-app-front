'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChartNoAxesColumn, ClipboardCheck, List, Settings, Upload } from 'lucide-react';
import { cn } from '@/lib/utils';

const tabs = [
  { href: '/', label: '홈', icon: ChartNoAxesColumn },
  { href: '/review', label: '확인 필요', icon: ClipboardCheck },
  { href: '/import', label: 'CSV 올리기', icon: Upload, main: true },
  { href: '/transactions', label: '내역', icon: List },
  { href: '/settings', label: '설정', icon: Settings },
];

export function BottomNav({ toReview }: { toReview: number }) {
  const pathname = usePathname();

  return (
    <nav className='bg-background fixed inset-x-0 bottom-0 z-40 border-t pb-[env(safe-area-inset-bottom)]'>
      <ul className='mx-auto flex max-w-xl items-stretch'>
        {tabs.map(({ href, label, icon: Icon, main }) => {
          const active = href === '/' ? pathname === '/' || pathname === '/monthly' : pathname.startsWith(href);
          return (
            <li key={href} className='flex-1'>
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-16 flex-col items-center justify-center gap-1 text-xs',
                  active ? 'text-primary font-medium' : 'text-muted-foreground'
                )}
              >
                <span
                  className={cn(
                    'relative',
                    main && 'bg-primary text-primary-foreground -my-1 rounded-full px-3 py-1'
                  )}
                >
                  <Icon className='size-5' aria-hidden />
                  {href === '/review' && toReview > 0 && (
                    <span className='bg-warning text-background absolute -top-1.5 left-3 min-w-4 rounded-full px-1 text-center whitespace-nowrap text-[11px] leading-4 font-medium'>
                      {toReview > 99 ? '99+' : toReview}
                    </span>
                  )}
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
