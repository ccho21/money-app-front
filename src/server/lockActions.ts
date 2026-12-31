'use server';

import { cookies, headers } from 'next/headers';
import { z } from 'zod';
import type { Result } from './actions';
import { getCurrentUser, getSignedInUser } from './auth';
import {
  cookieOptions,
  LOCK_COOKIE,
  LOCK_FOR,
  OPEN_COOKIE,
  OPEN_FOR,
  readLock,
  seal,
  unseal,
} from './lock';
import { isPasskeyKey, isRightAnswer } from './passkey';

const base64 = z.string().min(1).max(4000).regex(/^[A-Za-z0-9+/]+=*$/);

async function openFor(id: string, key: string) {
  const jar = await cookies();
  jar.set(LOCK_COOKIE, await seal(LOCK_COOKIE, { id, key }, LOCK_FOR), cookieOptions(LOCK_FOR));
  jar.set(OPEN_COOKIE, await seal(OPEN_COOKIE, { id }, OPEN_FOR), cookieOptions(OPEN_FOR));
}

const lockSchema = z.object({ id: base64, key: base64.refine(isPasskeyKey) });

export async function turnOnLock(input: z.input<typeof lockSchema>): Promise<Result> {
  if (!(await getCurrentUser())) throw new Error('Unauthorized');
  const parsed = lockSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: '이 기기에서는 잠금을 켤 수 없어요.' };
  await openFor(parsed.data.id, parsed.data.key);
  return { ok: true };
}

/** 잠긴 상태에서는 getCurrentUser가 null이라 끌 수 없다. */
export async function turnOffLock(): Promise<Result> {
  if (!(await getCurrentUser())) throw new Error('Unauthorized');
  const jar = await cookies();
  jar.delete(LOCK_COOKIE);
  jar.delete(OPEN_COOKIE);
  return { ok: true };
}

const answerSchema = z.object({
  ticket: z.string().max(4000),
  clientData: base64,
  authData: base64,
  signature: base64,
});

export async function unlock(input: z.input<typeof answerSchema>): Promise<Result> {
  if (!(await getSignedInUser())) throw new Error('Unauthorized');
  const jar = await cookies();
  const { passkey } = await readLock((name) => jar.get(name)?.value);
  if (!passkey) return { ok: true };

  const parsed = answerSchema.safeParse(input);
  const asked = parsed.success ? await unseal('app-challenge', parsed.data.ticket) : null;
  const host = (await headers()).get('host') ?? '';
  if (
    !parsed.success ||
    !asked ||
    !isRightAnswer(parsed.data, { key: passkey.key, challenge: asked.challenge, host })
  )
    return { ok: false, message: '확인하지 못했어요. 다시 눌러 주세요.' };

  await openFor(passkey.id, passkey.key);
  return { ok: true };
}
