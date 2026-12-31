import { decode, encode } from 'next-auth/jwt';

// 앱 잠금은 기기마다 따로 켠다. 이 기기의 패스키 공개키는 암호화한 쿠키에 두고, DB에는 남기지 않는다.
// 미들웨어(edge)에서도 쓰므로 node 전용 모듈을 넣지 않는다.
export const LOCK_COOKIE = 'app-lock';
export const OPEN_COOKIE = 'app-open';

/** 앱을 떠난 뒤 이만큼(초) 지나면 다시 잠긴다. 쓰는 동안에는 계속 늘어난다. */
export const OPEN_FOR = 5 * 60;
export const LOCK_FOR = 400 * 24 * 60 * 60; // 브라우저가 허용하는 가장 긴 기간

type Purpose = 'app-lock' | 'app-open' | 'app-challenge';

const secret = () => process.env.NEXTAUTH_SECRET ?? '';

// salt가 달라서 로그인 쿠키나 다른 용도의 값과 바꿔 쓸 수 없다.
export const seal = (salt: Purpose, token: Record<string, string>, maxAge: number) =>
  encode({ token, secret: secret(), salt, maxAge });

export async function unseal(salt: Purpose, value: string | undefined) {
  if (!value) return null;
  try {
    return (await decode({ token: value, secret: secret(), salt })) as Record<string, string> | null;
  } catch {
    return null; // 기한이 지났거나 우리가 만든 값이 아니다.
  }
}

export const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge,
});

export type Passkey = { id: string; key: string };

/** 이 기기의 잠금. 켜지 않았으면 passkey가 null이다. */
export async function readLock(
  cookie: (name: string) => string | undefined
): Promise<{ passkey: Passkey | null; locked: boolean }> {
  const lock = await unseal(LOCK_COOKIE, cookie(LOCK_COOKIE));
  if (!lock) return { passkey: null, locked: false };
  const open = await unseal(OPEN_COOKIE, cookie(OPEN_COOKIE));
  return { passkey: { id: lock.id, key: lock.key }, locked: open?.id !== lock.id };
}
