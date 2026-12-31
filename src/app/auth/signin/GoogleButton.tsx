'use client';

import { signIn } from 'next-auth/react';
import { Button } from '@/components/ui/button';

export function GoogleButton() {
  return (
    <Button className='w-full' onClick={() => signIn('google', { callbackUrl: '/' })}>
      Google로 로그인
    </Button>
  );
}
