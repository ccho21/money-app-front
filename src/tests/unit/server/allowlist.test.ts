import { isAllowedEmail } from '@/server/allowlist';

describe('isAllowedEmail', () => {
  const list = 'Mom@gmail.com, dad@gmail.com';

  it('ignores case and spaces', () => {
    expect(isAllowedEmail('mom@gmail.com', list)).toBe(true);
    expect(isAllowedEmail('DAD@gmail.com', list)).toBe(true);
  });

  it('rejects everyone else, partial matches included', () => {
    expect(isAllowedEmail('om@gmail.com', list)).toBe(false);
    expect(isAllowedEmail('mom@gmail.com.evil.com', list)).toBe(false);
    expect(isAllowedEmail(undefined, list)).toBe(false);
  });

  it('lets no one in when the list is empty', () => {
    expect(isAllowedEmail('mom@gmail.com', '')).toBe(false);
    expect(isAllowedEmail('', ',')).toBe(false);
  });
});
