import SigninPage from '@/app/auth/signin/page';
import { render, screen, fireEvent } from '@testing-library/react';
import { signIn } from 'next-auth/react';
import { useSearchParams } from 'next/navigation';

jest.mock('next-auth/react', () => ({ signIn: jest.fn() }));
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useSearchParams: jest.fn(),
}));

describe('SigninPage integration', () => {
  const open = (query = '') => {
    (useSearchParams as jest.Mock).mockReturnValue(new URLSearchParams(query));
    render(<SigninPage />);
  };

  it('starts Google sign-in', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Google로 로그인' }));
    expect(signIn).toHaveBeenCalledWith('google', { callbackUrl: '/dashboard' });
  });

  it('explains when the account is not on the family list', () => {
    open('error=AccessDenied');
    expect(screen.getByText('허용된 가족 계정이 아니에요.')).toBeInTheDocument();
  });
});
