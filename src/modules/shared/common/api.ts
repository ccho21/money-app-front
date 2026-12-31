import { useAuthStore } from '@/modules/auth/store/useAuthStore';

const API_BASE_URL = '/api';

// ⛳ 에러 응답 핸들링
async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    const message = error.message || 'API 요청 실패';
    throw new Error(message);
  }
  return res.json();
}

function logoutAndRedirect() {
  const { clear } = useAuthStore.getState();
  clear();
}

// 🌐
export async function api<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {


  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (res.status === 401) {
    logoutAndRedirect();
    return Promise.reject('Unauthorized');
  }

  return handleResponse<T>(res);
}

// ✅
export function get<T>(path: string): Promise<T> {
  return api<T>(path, { method: 'GET' });
}

export function post<Res, Req>(path: string, data: Req): Promise<Res> {
  return api<Res>(path, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function put<Res, Req>(path: string, data: Req): Promise<Res> {
  return api<Res>(path, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export function del<T = void>(path: string): Promise<T> {
  return api<T>(path, {
    method: 'DELETE',
  });
}

export function patch<Res, Req>(path: string, data: Req): Promise<Res> {
  return api<Res>(path, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export function handleAsync<T>(
  asyncFn: () => Promise<T>,
  setLoading: (l: boolean) => void,
  setError: (e: string | null) => void
): Promise<T | undefined> {
  setLoading(true);
  setError(null);
  return asyncFn()
    .catch((err) => {
      const msg = err instanceof Error ? err.message : '요청 실패';
      setError(msg);
      console.error('❌ Service Error:', msg);
      return undefined;
    })
    .finally(() => {
      setLoading(false);
    });
}
