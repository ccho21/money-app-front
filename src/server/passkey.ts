import { createHash, createPublicKey, verify } from 'node:crypto';

export type Answer = { clientData: string; authData: string; signature: string };

const bytes = (base64: string) => Buffer.from(base64, 'base64');
const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest();

/** 브라우저가 준 공개키가 Face ID가 쓰는 P-256 키인지 본다. */
export function isPasskeyKey(key: string): boolean {
  try {
    const parsed = createPublicKey({ key: bytes(key), format: 'der', type: 'spki' });
    return parsed.asymmetricKeyDetails?.namedCurve === 'prime256v1';
  } catch {
    return false;
  }
}

const PRESENT_AND_VERIFIED = 0b101; // 사람이 있었고, Face ID, 지문, 비밀번호 중 하나로 확인했다.

/** 이 기기의 패스키로, 이 주소에서, 방금 낸 문제에 답했는지 확인한다. */
export function isRightAnswer(
  { clientData, authData, signature }: Answer,
  { key, challenge, host }: { key: string; challenge: string; host: string }
): boolean {
  try {
    const client = JSON.parse(bytes(clientData).toString());
    const auth = bytes(authData);
    return (
      client.type === 'webauthn.get' &&
      Buffer.from(client.challenge, 'base64url').equals(bytes(challenge)) &&
      new URL(client.origin).host === host &&
      auth.subarray(0, 32).equals(sha256(host.replace(/:\d+$/, ''))) &&
      (auth[32] & PRESENT_AND_VERIFIED) === PRESENT_AND_VERIFIED &&
      verify(
        'sha256',
        Buffer.concat([auth, sha256(bytes(clientData))]),
        createPublicKey({ key: bytes(key), format: 'der', type: 'spki' }),
        bytes(signature)
      )
    );
  } catch {
    return false;
  }
}
