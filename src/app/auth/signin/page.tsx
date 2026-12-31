'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { GalleryVerticalEnd } from 'lucide-react';
import RedirectIfAuthenticated from '@/modules/auth/components/RedirectIfAuthenticated';
import { SigninForm } from '@/modules/auth/components/SigninForm';

function SigninContent() {
  const code = useSearchParams().get('error');
  const error =
    code === 'AccessDenied'
      ? '허용된 가족 계정이 아니에요.'
      : code
        ? '로그인하지 못했어요. 다시 시도해 주세요.'
        : null;

  return (
    <SigninForm
      onGoogleSignin={() => signIn('google', { callbackUrl: '/dashboard' })}
      error={error}
    />
  );
}

export default function SigninPage() {
  return (
    <RedirectIfAuthenticated>
      <div className='bg-muted flex min-h-svh flex-col items-center justify-center gap-6 p-6 md:p-10'>
        <div className='flex w-full max-w-sm flex-col gap-6'>
          <div className='flex items-center gap-2 self-center font-medium'>
            <div className='bg-primary text-primary-foreground flex size-6 items-center justify-center rounded-md'>
              <GalleryVerticalEnd className='size-4' />
            </div>
            가계 지출 정리
          </div>
          <Suspense>
            <SigninContent />
          </Suspense>
        </div>
      </div>
    </RedirectIfAuthenticated>
  );
}
