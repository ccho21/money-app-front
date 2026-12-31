// src/modules/auth/hooks/__tests__/authActions.test.ts

import { signOut } from 'next-auth/react';
import { QueryClient } from '@tanstack/react-query';
import { fetchUserAPI } from '@/modules/auth/api';
import { fetchUser, signout } from '@/modules/auth/hooks/hooks';
import { useAuthStore } from '@/modules/auth/store/useAuthStore';

jest.mock('@/modules/auth/api');
jest.mock('next-auth/react', () => ({ signOut: jest.fn() }));
jest.mock('@/modules/auth/store/useAuthStore', () => ({
  useAuthStore: {
    getState: jest.fn(),
  },
}));

describe('auth actions', () => {
  const setUser = jest.fn();
  const setLoading = jest.fn();
  const setError = jest.fn();

  beforeEach(() => {
    (useAuthStore.getState as jest.Mock).mockReturnValue({
      setUser,
      setLoading,
      setError,
    });

    jest.clearAllMocks();
  });

  describe('fetchUser', () => {
    it('calls setUser on success', async () => {
      (fetchUserAPI as jest.Mock).mockResolvedValue({
        id: 'u3',
        email: 'c@test.com',
      });

      await fetchUser();

      expect(setUser).toHaveBeenCalledWith({ id: 'u3', email: 'c@test.com' });
    });

    it('handles error and sets user to null', async () => {
      (fetchUserAPI as jest.Mock).mockRejectedValue(
        new Error('not authenticated')
      );

      await fetchUser();

      expect(setUser).toHaveBeenCalledWith(null);
      expect(setError).toHaveBeenCalledWith('');
    });
  });

  describe('signout', () => {
    it('calls setUser(null) on success', async () => {
      (signOut as jest.Mock).mockResolvedValue(undefined);

      const queryClient = new QueryClient();
      queryClient.setQueryData(['tx'], 1);

      await signout(queryClient);

      expect(signOut).toHaveBeenCalledWith({ redirect: false });
      expect(queryClient.getQueryData(['tx'])).toBeUndefined();
      expect(setUser).toHaveBeenCalledWith(null);
    });

    it('logs error if signout fails', async () => {
      const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
      (signOut as jest.Mock).mockRejectedValue(new Error('signout failed'));

      await signout(new QueryClient());

      expect(console.error).toHaveBeenCalledWith(
        '❌ Signout error:',
        expect.any(Error)
      );
      expect(setUser).toHaveBeenCalledWith(null);

      spy.mockRestore();
    });
  });
});
