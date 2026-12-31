// 브라우저에서 Face ID나 지문을 부르는 부분. 얼굴과 지문은 기기 밖으로 나가지 않는다.

const toBase64 = (data: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(data)));
const toBytes = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

/** 이 기기에 패스키를 만든다. 취소했거나 쓸 수 없는 기기면 null. */
export async function createPasskey(): Promise<{ id: string; key: string } | null> {
  try {
    const made = (await navigator.credentials.create({
      publicKey: {
        rp: { name: '가계 지출 정리' },
        // 매번 새 값이어야 다른 기기에서 켜도 이 기기의 패스키가 덮이지 않는다.
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: '가계부', displayName: '가계부' },
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
      },
    })) as PublicKeyCredential | null;
    const key = (made?.response as AuthenticatorAttestationResponse | undefined)?.getPublicKey();
    return made && key ? { id: toBase64(made.rawId), key: toBase64(key) } : null;
  } catch {
    return null;
  }
}

/** 이 기기의 패스키로 답한다. 취소하면 null. */
export async function askPasskey(id: string, challenge: string) {
  try {
    const got = (await navigator.credentials.get({
      publicKey: {
        challenge: toBytes(challenge),
        allowCredentials: [{ type: 'public-key', id: toBytes(id), transports: ['internal'] }],
        userVerification: 'required',
      },
    })) as PublicKeyCredential | null;
    if (!got) return null;
    const answer = got.response as AuthenticatorAssertionResponse;
    return {
      clientData: toBase64(answer.clientDataJSON),
      authData: toBase64(answer.authenticatorData),
      signature: toBase64(answer.signature),
    };
  } catch {
    return null;
  }
}
