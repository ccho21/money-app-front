import { getToken } from 'next-auth/jwt';
import { NextRequest, NextResponse } from 'next/server';
import { isAllowedEmail } from '@/server/allowlist';
import { cookieOptions, OPEN_COOKIE, OPEN_FOR, readLock, seal } from '@/server/lock';

export async function middleware(request: NextRequest) {
  const token = await getToken({ req: request });
  const { pathname, search } = request.nextUrl;
  const refuse = (to: string) =>
    pathname.startsWith('/api/')
      ? NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
      : NextResponse.redirect(new URL(to, request.url));

  if (!isAllowedEmail(token?.email)) return refuse('/auth/signin');
  if (pathname === '/unlock') return NextResponse.next();

  const { passkey, locked } = await readLock((name) => request.cookies.get(name)?.value);
  if (locked) return refuse(`/unlock?next=${encodeURIComponent(pathname + search)}`);

  const response = NextResponse.next();
  if (passkey) {
    // 쓰는 동안에는 잠기지 않게 시간을 늘린다.
    const open = await seal(OPEN_COOKIE, { id: passkey.id }, OPEN_FOR);
    response.cookies.set(OPEN_COOKIE, open, cookieOptions(OPEN_FOR));
  }
  return response;
}

// 기본이 "로그인 필요"다. 여기 적힌 경로만 로그인 없이 열린다.
export const config = {
  matcher: [
    '/((?!api/auth/|auth/signin$|_next/static/|_next/image$|manifest\\.webmanifest$|icons/|apple-icon\\.png$|favicon\\.ico$|sw\\.js$|offline\\.html$).*)',
  ],
};
