/** @jest-environment node */
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { encode } from 'next-auth/jwt';
import { NextRequest } from 'next/server';
import { middleware } from '@/middleware';
import { LOCK_COOKIE, OPEN_COOKIE, readLock, seal } from '@/server/lock';
import { isPasskeyKey, isRightAnswer } from '@/server/passkey';

const HOST = 'home.example.com';
const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest();
const b64 = (data: string | Buffer) => Buffer.from(data).toString('base64');

function device() {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const answer = (challenge: string, change: { origin?: string; type?: string; rp?: string; flags?: number } = {}) => {
    const client = JSON.stringify({
      type: change.type ?? 'webauthn.get',
      challenge: Buffer.from(challenge, 'base64').toString('base64url'),
      origin: change.origin ?? `https://${HOST}`,
    });
    const auth = Buffer.concat([sha256(change.rp ?? HOST), Buffer.from([change.flags ?? 0b101, 0, 0, 0, 1])]);
    const signature = sign('sha256', Buffer.concat([auth, sha256(client)]), privateKey);
    return { clientData: b64(client), authData: b64(auth), signature: b64(signature) };
  };
  return { key: publicKey.export({ format: 'der', type: 'spki' }).toString('base64'), answer };
}

describe('the answer from Face ID', () => {
  const phone = device();
  const challenge = b64('a fresh question');
  const asked = { key: phone.key, challenge, host: HOST };

  test('opens with this device, this address and this question', () => {
    expect(isPasskeyKey(phone.key)).toBe(true);
    expect(isRightAnswer(phone.answer(challenge), asked)).toBe(true);
    const local = phone.answer(challenge, { origin: 'http://localhost:3000', rp: 'localhost' });
    expect(isRightAnswer(local, { ...asked, host: 'localhost:3000' })).toBe(true);
  });

  test.each([
    ['another device', device().answer(challenge)],
    ['an old question', phone.answer(b64('an old question'))],
    ['another site', phone.answer(challenge, { origin: 'https://evil.example.com' })],
    ['a passkey for another site', phone.answer(challenge, { rp: 'evil.example.com' })],
    ['a tap without a face or a code', phone.answer(challenge, { flags: 0b001 })],
    ['the answer to making a passkey', phone.answer(challenge, { type: 'webauthn.create' })],
    ['a changed signature', { ...phone.answer(challenge), signature: b64('nope') }],
    ['nothing readable', { clientData: 'AA==', authData: 'AA==', signature: 'AA==' }],
  ])('does not open with %s', (_, answer) => {
    expect(isRightAnswer(answer, asked)).toBe(false);
  });

  test('takes only a P-256 key', () => {
    expect(isPasskeyKey(b64('not a key'))).toBe(false);
    const other = generateKeyPairSync('ec', { namedCurve: 'P-384' }).publicKey;
    expect(isPasskeyKey(other.export({ format: 'der', type: 'spki' }).toString('base64'))).toBe(false);
  });
});

describe('a locked app', () => {
  const EMAIL = 'mom@example.com';
  const SESSION = 'next-auth.session-token';
  const before = { ...process.env };
  let session: string, lock: string, open: string;

  beforeAll(async () => {
    process.env.NEXTAUTH_SECRET = 'a secret for tests only';
    process.env.NEXTAUTH_URL = 'http://localhost:3000';
    process.env.ALLOWED_EMAILS = EMAIL;
    session = await encode({ token: { email: EMAIL }, secret: process.env.NEXTAUTH_SECRET });
    lock = await seal(LOCK_COOKIE, { id: 'phone', key: 'key' }, 60);
    open = await seal(OPEN_COOKIE, { id: 'phone' }, 60);
  });
  afterAll(() => {
    process.env = before;
  });

  const visit = async (path: string, cookies: Record<string, string>) => {
    const cookie = Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ');
    const response = await middleware(new NextRequest(`http://localhost:3000${path}`, { headers: { cookie } }));
    const to = response.headers.get('location');
    return {
      status: response.status,
      to: to && to.replace('http://localhost:3000', ''),
      longer: Boolean(response.cookies.get(OPEN_COOKIE)),
    };
  };

  test('asks for the lock and remembers where it was going', async () => {
    const cookies = { [SESSION]: session, [LOCK_COOKIE]: lock };
    expect(await visit('/transactions?month=2026-12', cookies)).toEqual({
      status: 307,
      to: `/unlock?next=${encodeURIComponent('/transactions?month=2026-12')}`,
      longer: false,
    });
    expect((await visit('/api/open', cookies)).status).toBe(401);
    expect((await visit('/unlock', cookies)).status).toBe(200);
  });

  test('stays open while it is used', async () => {
    const cookies = { [SESSION]: session, [LOCK_COOKIE]: lock, [OPEN_COOKIE]: open };
    expect(await visit('/', cookies)).toEqual({ status: 200, to: null, longer: true });
  });

  test('changes nothing for a device without the lock', async () => {
    expect(await visit('/', { [SESSION]: session })).toEqual({ status: 200, to: null, longer: false });
  });

  test('asks for the login first', async () => {
    const cookies = { [LOCK_COOKIE]: lock, [OPEN_COOKIE]: open };
    expect((await visit('/', cookies)).to).toBe('/auth/signin');
    expect((await visit('/unlock', cookies)).to).toBe('/auth/signin');
  });

  test('is not opened by a cookie made for something else, for another device, or one that ran out', async () => {
    const jar = (value: string) => (name: string) => ({ [LOCK_COOKIE]: lock, [OPEN_COOKIE]: value })[name];
    for (const value of [
      lock,
      session,
      'made up',
      await seal(OPEN_COOKIE, { id: 'another phone' }, 60),
      await seal(OPEN_COOKIE, { id: 'phone' }, -60),
    ])
      expect((await readLock(jar(value))).locked).toBe(true);
    expect((await readLock(jar(open))).locked).toBe(false);
  });
});
