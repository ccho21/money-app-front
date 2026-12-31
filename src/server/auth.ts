import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { eq } from 'drizzle-orm';
import { getServerSession, type NextAuthOptions } from 'next-auth';
import GoogleProvider from 'next-auth/providers/google';
import { isAllowedEmail } from './allowlist';
import { getDb } from './db';
import { users } from './db/schema';
import { readLock } from './lock';

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID ?? '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
    }),
  ],
  session: { strategy: 'jwt' },
  pages: { signIn: '/auth/signin', error: '/auth/signin' },
  callbacks: {
    async signIn({ user, profile }) {
      const verified = (profile as { email_verified?: boolean } | undefined)
        ?.email_verified;
      if (!verified || !isAllowedEmail(user.email)) return false;

      const email = user.email!.trim().toLowerCase();
      await getDb()
        .insert(users)
        .values({ email, name: user.name })
        .onConflictDoUpdate({ target: users.email, set: { name: user.name } });
      return true;
    },
  },
};

/** 로그인한 가족 사용자. 없거나 허용 목록에서 빠졌으면 null. 앱이 잠겨 있어도 돌려준다. */
export const getSignedInUser = cache(async () => {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email;
  if (!email || !isAllowedEmail(email)) return null;

  const [user] = await getDb()
    .select({ id: users.id, email: users.email, timezone: users.timezone })
    .from(users)
    .where(eq(users.email, email.trim().toLowerCase()));
  return user ?? null;
});

/** 지금 앱을 쓸 수 있는 사용자. 로그인했어도 앱이 잠겨 있으면 null. */
export const getCurrentUser = cache(async () => {
  const jar = await cookies();
  const { locked } = await readLock((name) => jar.get(name)?.value);
  return locked ? null : getSignedInUser();
});
