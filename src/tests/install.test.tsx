import { act, fireEvent, render, screen } from '@testing-library/react';
import { InstallGuide } from '@/components/InstallGuide';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 16) Chrome/140.0 Mobile Safari/537.36';

const on = (userAgent: string, matches: string[] = []) => {
  jest.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  window.matchMedia = ((query: string) => ({ matches: matches.includes(query) })) as never;
};

describe('the install guide', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => jest.restoreAllMocks());

  test('shows the steps on an iPhone browser, and stays closed once closed', () => {
    on(IPHONE);
    const { unmount } = render(<InstallGuide closable />);
    expect(screen.getByText('홈 화면에 추가')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '설치 안내 닫기' }));
    expect(screen.queryByText('홈 화면에 추가')).toBeNull();
    unmount();
    render(<InstallGuide closable />);
    expect(screen.queryByText('홈 화면에 추가')).toBeNull();
  });

  test('is not shown in the installed app or on a computer', () => {
    on(IPHONE, ['(display-mode: standalone)']);
    const { container, unmount } = render(<InstallGuide />);
    expect(container).toBeEmptyDOMElement();
    unmount();
    on('Mozilla/5.0 (Macintosh) Chrome/140.0');
    const computer = render(<InstallGuide />);
    act(() => void window.dispatchEvent(new Event('beforeinstallprompt')));
    expect(computer.container).toBeEmptyDOMElement();
  });

  test('opens the real install window on Android', async () => {
    on(ANDROID, ['(pointer: coarse)']);
    const { container } = render(<InstallGuide />);
    expect(container).toBeEmptyDOMElement();
    const prompt = jest.fn().mockResolvedValue({ outcome: 'accepted' });
    act(() => void window.dispatchEvent(Object.assign(new Event('beforeinstallprompt'), { prompt })));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '설치' })));
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(container).toBeEmptyDOMElement();
  });
});
