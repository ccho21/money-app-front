import { redirect } from 'next/navigation';
import { InstallGuide } from '@/components/InstallGuide';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getSignedInUser } from '@/server/auth';
import { GoogleButton } from './GoogleButton';

export default async function SigninPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (await getSignedInUser()) redirect('/');
  const { error } = await searchParams;

  return (
    <main className='bg-muted flex min-h-svh flex-col items-center justify-center gap-4 p-6'>
      <Card className='w-full max-w-sm'>
        <CardHeader className='text-center'>
          <CardTitle className='text-xl'>가계 지출 정리</CardTitle>
          <CardDescription>허용된 가족 계정만 들어올 수 있어요</CardDescription>
        </CardHeader>
        <CardContent className='space-y-4'>
          {error && (
            <p role='alert' className='text-destructive text-center text-sm'>
              {error === 'AccessDenied'
                ? '허용된 가족 계정이 아니에요.'
                : '로그인하지 못했어요. 다시 시도해 주세요.'}
            </p>
          )}
          <GoogleButton />
        </CardContent>
      </Card>
      <div className='w-full max-w-sm'>
        <InstallGuide />
      </div>
    </main>
  );
}
