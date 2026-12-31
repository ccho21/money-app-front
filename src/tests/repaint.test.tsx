import { repaint } from '@/components/Repaint';

describe('drawing again after a move on an iPhone', () => {
  let y: number;
  let moves: number[];

  beforeEach(() => {
    jest.useFakeTimers();
    moves = [];
    Object.defineProperty(window, 'scrollY', { get: () => y, configurable: true });
    window.scrollTo = ((_: number, to: number) => {
      y = to;
      moves.push(to);
    }) as typeof window.scrollTo;
  });
  afterEach(() => {
    jest.useRealTimers();
    Reflect.deleteProperty(navigator, 'standalone');
  });
  const iphone = () => Object.defineProperty(navigator, 'standalone', { value: true, configurable: true });

  test.each([622, 0])('moves one pixel and comes back to %i', (start) => {
    iphone();
    y = start;
    repaint();
    jest.advanceTimersByTime(1000);
    const away = start ? start - 1 : 1;
    expect(moves).toEqual([away, start, away, start]);
  });

  test('comes back to the same place when the phone is slow to draw', () => {
    iphone();
    y = 622;
    const slow = jest.spyOn(window, 'requestAnimationFrame');
    slow.mockImplementation((draw) => Number(setTimeout(() => draw(0), 700)));
    repaint();
    jest.advanceTimersByTime(5000);
    expect(moves).toEqual([621, 622]);
    slow.mockRestore();
  });

  test('leaves the page alone once it is touched', () => {
    iphone();
    y = 300;
    repaint();
    window.dispatchEvent(new Event('touchstart'));
    jest.advanceTimersByTime(1000);
    expect(moves).toEqual([]);
  });

  test('does not pull back someone who has started to scroll', () => {
    iphone();
    y = 300;
    repaint();
    jest.advanceTimersByTime(17);
    y = 500;
    window.dispatchEvent(new Event('touchstart'));
    jest.advanceTimersByTime(1000);
    expect(y).toBe(500);
  });

  test('does nothing on other devices', () => {
    y = 300;
    repaint();
    jest.advanceTimersByTime(1000);
    expect(moves).toEqual([]);
  });
});
