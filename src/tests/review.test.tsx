import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ReviewQueue } from '@/app/(app)/review/ReviewQueue';
import { loadClues, saveNote, saveTransaction, undoSave } from '@/server/actions';
import type { Category, ToReview } from '@/server/data';

jest.mock('@/server/actions', () => ({
  loadClues: jest.fn(),
  saveNote: jest.fn(),
  saveTransaction: jest.fn(),
  undoSave: jest.fn(),
}));
const save = jest.mocked(saveTransaction);
const undo = jest.mocked(undoSave);
const note = jest.mocked(saveNote);

const categories: Category[] = [
  { id: 'shop', key: 'shopping', name: '쇼핑', icon: 'tag', reducible: false },
  { id: 'gift', key: 'gift', name: '선물', icon: 'gift', reducible: false },
];
const tx = (id: string, merchantKey: string, sameShop = 0, mixed = false): ToReview => ({
  id, merchantKey, mixed, sameShop, description: `${merchantKey} #${id}`, date: '2026-12-01', cents: 1000,
  excluded: false, reviewed: false, note: null, repeat: null, categoryId: null, category: null, categoryKey: null,
  card: 'BMO',
});
const items = [
  tx('1', 'POP SHOP', 1), tx('2', 'TOY BARN'), tx('3', 'POP SHOP', 1), tx('4', 'AMAZON.CA', 0, true),
];

let now = 0;
const tap = async (name: string | RegExp) => {
  now += 1000;
  await act(async () => void fireEvent.click(screen.getByRole('button', { name })));
};
const memo = () => screen.getByLabelText<HTMLInputElement>('메모');
const write = (value: string) => fireEvent.change(memo(), { target: { value } });
const shows = (text: string) => waitFor(() => expect(screen.getByText(text)).toBeTruthy());

beforeEach(() => {
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  save.mockReset().mockImplementation(async ({ id, categoryId }) => ({
    ok: true,
    alsoChanged: 0,
    others: id === '1' && categoryId === 'shop' ? 1 : 0,
    undo: {
      id, categoryId: null, excluded: false, reviewed: false, others: [],
      after: { categoryId, excluded: categoryId === null },
    },
  }));
  undo.mockReset().mockResolvedValue({ ok: true });
  note.mockReset().mockResolvedValue({ ok: true });
  jest.mocked(loadClues).mockReset().mockResolvedValue({ sameDay: [items[1]], sameShop: [] });
  render(<ReviewQueue items={items} total={4} categories={categories} />);
});

it('saves on tap and shows the next one without waiting', async () => {
  save.mockReturnValue(new Promise(() => {})); // 저장이 끝나지 않아도
  await tap('쇼핑');
  expect(save).toHaveBeenCalledWith({ id: '1', categoryId: 'shop', remember: true, all: false });
  await shows('TOY BARN #2');
  await shows('3건 남았어요');
});

it('ignores a double tap', async () => {
  await tap('쇼핑');
  now += 100;
  fireEvent.click(screen.getByRole('button', { name: '쇼핑' }));
  expect(save).toHaveBeenCalledTimes(1);
});

it('never remembers gifts or shops that sell everything', async () => {
  await tap('선물');
  await tap('쇼핑');
  await tap('쇼핑');
  await tap('쇼핑');
  expect(save.mock.calls.map(([c]) => [c.id, c.remember])).toEqual([
    ['1', false], ['2', true], ['3', true], ['4', false],
  ]);
  await shows('모두 정리됐어요.');
});

it('moves back and forth without saving anything', async () => {
  await tap('건너뛰기');
  await shows('TOY BARN #2');
  await tap('이전');
  await shows('POP SHOP #1');
  await tap('다음');
  await shows('TOY BARN #2');
  expect(save).not.toHaveBeenCalled();
  await shows('4건 남았어요');
});

it('changes an earlier decision, cancelling the old one first', async () => {
  await tap('쇼핑');
  await tap('이전');
  await shows('정한 거래: 쇼핑');
  expect(screen.getByRole('button', { name: '쇼핑' }).getAttribute('aria-pressed')).toBe('true');
  await tap('선물');
  await shows('TOY BARN #2');
  expect(undo).toHaveBeenCalledTimes(1);
  expect(save).toHaveBeenLastCalledWith({ id: '1', categoryId: 'gift', remember: false, all: false });
  await shows('3건 남았어요');
});

it('brings skipped ones back at the end', async () => {
  await tap('건너뛰기');
  for (let i = 0; i < 3; i++) await tap('쇼핑');
  await shows('건너뛴 거래가 1건 있어요');
  await tap('건너뛴 거래 보기');
  await shows('POP SHOP #1');
});

it('changes the whole shop only when asked, and undoes it in order', async () => {
  await tap('쇼핑');
  await tap('같은 가게 1건도 모두 바꾸기');
  expect(save).toHaveBeenLastCalledWith({ id: '1', categoryId: 'shop', remember: true, all: true });
  await shows('2건 남았어요');
  await tap('되돌리기');
  await shows('3건 남았어요');
  await tap('되돌리기');
  await shows('POP SHOP #1');
  expect(undo).toHaveBeenCalledTimes(2);
});

const wholeShop = () => screen.queryByLabelText<HTMLInputElement>(/같은 가게 1건도 모두/);

it('decides the whole shop with one tap, and undoes it with one tap', async () => {
  fireEvent.click(wholeShop()!);
  await tap('쇼핑');
  expect(save).toHaveBeenCalledWith({ id: '1', categoryId: 'shop', remember: true, all: true });
  await shows('TOY BARN #2');
  await shows('2건 남았어요');
  expect(wholeShop()).toBeNull(); // 같은 가게가 없는 거래
  await tap('건너뛰기');
  await shows('AMAZON.CA #4'); // 3번은 이미 정해졌다
  expect(wholeShop()).toBeNull(); // 매번 묻는 가게
  await tap('되돌리기');
  await shows('POP SHOP #1');
  await shows('4건 남았어요');
  expect(undo).toHaveBeenCalledTimes(1);
});

it('starts each charge with the whole shop left alone, and never uses it for gifts', async () => {
  expect(wholeShop()!.checked).toBe(false);
  fireEvent.click(wholeShop()!);
  await tap('선물');
  expect(save).toHaveBeenCalledWith({ id: '1', categoryId: 'gift', remember: false, all: false });
  await shows('3건 남았어요');
  await tap('건너뛰기');
  await shows('POP SHOP #3');
  expect(wholeShop()!.checked).toBe(false);
});

it('shows the new category on earlier charges a later tap changed', async () => {
  await tap('쇼핑');
  await tap('건너뛰기');
  await shows('POP SHOP #3');
  fireEvent.click(wholeShop()!);
  await tap('합계에서 제외');
  await tap('이전');
  await tap('이전');
  await tap('이전');
  await shows('POP SHOP #1');
  await shows('정한 거래: 합계에서 제외');
  await tap('선물');
  expect(undo).not.toHaveBeenCalled(); // 앞의 결정은 이미 덮어써서 취소할 수 없다
  expect(save).toHaveBeenLastCalledWith({ id: '1', categoryId: 'gift', remember: false, all: false });
});

it('puts the rest of the shop back when a whole-shop decision becomes a single one', async () => {
  fireEvent.click(wholeShop()!);
  await tap('쇼핑');
  await tap('이전');
  expect(wholeShop()!.checked).toBe(true);
  fireEvent.click(wholeShop()!);
  await tap('선물');
  expect(undo).toHaveBeenCalledTimes(1);
  await shows('3건 남았어요');
  await tap('건너뛰기');
  await shows('POP SHOP #3');
});

it('brings the charge back when saving fails', async () => {
  save.mockResolvedValue({ ok: false, message: 'x' });
  await tap('쇼핑');
  await shows('POP SHOP #1');
  await shows('4건 남았어요');
});

it('searches the web for the charge on screen', async () => {
  const href = () => screen.getByRole('link', { name: '웹 검색' }).getAttribute('href');
  expect(href()).toBe('https://www.google.com/search?q=POP+SHOP+%231');
  await tap('건너뛰기');
  expect(href()).toBe('https://www.google.com/search?q=TOY+BARN+%232');
});

it('shows clues and sets an unknown charge aside, with or without a memo', async () => {
  await tap('모르는 거래예요');
  await shows('TOY BARN #2');
  await tap('모르는 거래에 모아두기');
  expect(note).toHaveBeenLastCalledWith({ id: '1', note: '' });
  await shows('3건 남았어요');
  write('물어보기');
  await tap('메모 저장');
  expect(note).toHaveBeenLastCalledWith({ id: '2', note: '물어보기' });
  await shows('2건 남았어요');
  expect(memo().value).toBe('');
  expect(save).not.toHaveBeenCalled();
});

it('saves the memo together with the category', async () => {
  write('엄마 생일');
  await tap('선물');
  expect(save.mock.calls[0][0]).toMatchObject({ id: '1', categoryId: 'gift', note: '엄마 생일' });
  await tap('쇼핑');
  expect(save.mock.calls[1][0].note).toBeUndefined();
  expect(note).not.toHaveBeenCalled();
});

it('adds a memo to a charge already decided without undoing the decision', async () => {
  await tap('선물');
  await tap('이전');
  write('엄마 생일');
  await tap('메모 저장');
  expect(note).toHaveBeenCalledWith({ id: '1', note: '엄마 생일' });
  await shows('정한 거래: 선물');
  await shows('3건 남았어요');
  expect(undo).not.toHaveBeenCalled();
});

it('keeps a memo when moving on without pressing save', async () => {
  write('물어보기');
  await tap('다음');
  expect(note).toHaveBeenCalledWith({ id: '1', note: '물어보기' });
  await tap('이전');
  expect(memo().value).toBe('물어보기');
});

it('keeps the memo text and the charge when saving the memo fails', async () => {
  note.mockResolvedValue({ ok: false, message: 'x' });
  write('물어보기');
  await tap('메모 저장');
  await shows('POP SHOP #1');
  await shows('4건 남았어요');
  expect(memo().value).toBe('물어보기');
});
