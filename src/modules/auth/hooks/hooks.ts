import { useAuthStore } from '@/modules/auth/store/useAuthStore';
import { fetchUserAPI } from '../api';
import { signOut } from 'next-auth/react';
import { QueryClient } from '@tanstack/react-query';

export const fetchUser = async () => {
  const { setUser, setLoading, setError } = useAuthStore.getState();

  setLoading(true);
  try {
    const user = await fetchUserAPI();
    setUser(user);
  } catch {
    setUser(null);
    setError('');
  } finally {
    setLoading(false);
  }
};

export const signout = async (queryClient: QueryClient) => {
  const { setUser } = useAuthStore.getState();
  try {
    await signOut({ redirect: false });

    await queryClient.clear();
  } catch (err) {
    console.error('❌ Signout error:', err);
  } finally {
    setUser(null);
  }
};
