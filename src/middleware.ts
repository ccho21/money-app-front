import { getToken } from 'next-auth/jwt';
import { NextRequest, NextResponse } from 'next/server';
import { isAllowedEmail } from '@/server/allowlist';

export async function middleware(request: NextRequest) {
  const token = await getToken({ req: request });
  if (isAllowedEmail(token?.email)) return NextResponse.next();

  if (request.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }
  return NextResponse.redirect(new URL('/auth/signin', request.url));
}

// 기본이 "로그인 필요"다. 여기 적힌 경로만 로그인 없이 열린다.
export const config = {
  matcher: [
    '/((?!api/auth/|auth/signin$|_next/static/|_next/image$|manifest\\.webmanifest$|icons/|apple-icon\\.png$|favicon\\.ico$).*)',
  ],
};
