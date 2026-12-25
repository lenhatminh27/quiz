import { describe, expect, it } from 'vitest';
import { newCard, parseBackup, parseImport, sameKey, toBackup, toCsv, toJson } from '../src/lib/io';
import { buildItems } from '../src/lib/engine';
import { matches, topicsOf } from '../src/lib/session';
import { review } from '../src/lib/srs';
import { mergeBackup } from '../src/lib/store';
import { gradeText } from '../src/lib/text';
import { addTopics, fixAnswers, seedDecks } from '../src/seed';

const NOW = new Date(2026, 0, 10, 9).getTime();
const deck = seedDecks()[0];
const bare = (list: object[]) => list.map((c) => ({ ...c, id: '' }));

describe('nhập xuất không mất gì', () => {
  it('CSV và JSON giữ cả thứ tự A–D lẫn chủ đề', () => {
    expect(bare(parseImport(toCsv(deck)).cards)).toEqual(bare(deck.cards));
    expect(bare(parseImport(toJson(deck)).cards)).toEqual(bare(deck.cards));
  });
  it('nhận ra thẻ đã có', () => {
    const have = new Set(deck.cards.map(sameKey));
    expect(parseImport(toCsv(deck)).cards.filter((c) => !have.has(sameKey(c)))).toHaveLength(0);
    expect(have.has(sameKey(newCard({ term: 'mới', def: 'x' })))).toBe(false);
  });
});

describe('sao lưu', () => {
  const id = deck.cards[0].id, p = review(undefined, true, NOW);
  it('đọc lại đúng thứ đã ghi', () => {
    const b = parseBackup(toBackup({ decks: [deck], progress: { [id]: p }, stars: { [id]: true } }));
    expect(b.decks[0].cards).toEqual(deck.cards);
    expect(b.progress).toEqual({ [id]: p });
    expect(b.stars).toEqual({ [id]: true });
  });
  it('từ chối tệp lạ và bỏ tiến độ hỏng', () => {
    expect(() => parseBackup('xin chào')).toThrow('không phải bản sao lưu');
    expect(() => parseBackup(toJson(deck))).toThrow('không phải bản sao lưu');
    expect(parseBackup('{"kind":"sao-luu","decks":[],"progress":{"a":{"box":"x"},"b":null}}').progress).toEqual({});
    expect(() => parseImport(toBackup({ decks: [deck], progress: {}, stars: {} }))).toThrow('tệp sao lưu');
  });
  it('khôi phục không xóa bộ khác và không làm lùi tiến độ', () => {
    const mine = { ...deck, id: 'cua-toi' }, more = review(review(p, false, NOW), true, NOW);
    const out = mergeBackup({ decks: [deck, mine], progress: { [id]: more }, stars: { z: true } }, { decks: [{ ...deck, name: 'Bản cũ' }], progress: { [id]: p }, stars: {} });
    expect(out.decks.map((d) => d.name)).toEqual(['Bản cũ', 'Tiêu hóa']);
    expect(out.progress[id]).toEqual(more);
    expect(out.stars).toEqual({ z: true });
  });
});

describe('chủ đề và bộ lọc', () => {
  it('50 thẻ chia đủ ba chủ đề', () => {
    expect(topicsOf(deck.cards).sort()).toEqual(['Cấp cứu bụng', 'Gan', 'Đường mật'].sort());
    expect(deck.cards.every((c) => c.topic)).toBe(true);
  });
  it('thêm chủ đề mà giữ thẻ đã sửa, đã xóa và bộ tự tạo', () => {
    const { topic, ...old } = deck.cards[0];
    const mine = { ...deck, id: 'x', cards: [newCard({ term: 'a', def: 'b' })] };
    const [a, b] = addTopics([{ ...deck, cards: [{ ...old, term: 'đã sửa' }] }, mine]);
    expect(a.cards).toEqual([{ ...old, term: 'đã sửa', topic }]);
    expect(b).toBe(mine);
  });
  it('cập nhật đáp án mà giữ thẻ đã sửa, đã thêm và tên bộ', () => {
    const [a, b] = deck.cards, own = newCard({ term: 'thẻ của tôi', def: 'x' });
    const stale = { ...a, def: a.wrong![0], also: [a.def], wrong: a.wrong!.slice(1), term: 'câu đã sửa chữ' };
    const edited = { ...b, wrong: ['phương án tự viết'] };
    const [out] = fixAnswers([{ ...deck, name: 'Tên mới', cards: [stale, edited, own] }], NOW);
    expect(out).toEqual({ ...deck, name: 'Tên mới', updatedAt: NOW, cards: [{ ...a, term: 'câu đã sửa chữ' }, edited, own] });
  });
  it('lọc theo tiến độ và dấu sao', () => {
    const c = deck.cards[0], bad = { [c.id]: review(undefined, false, NOW) }, good = { [c.id]: review(undefined, true, NOW) };
    expect([matches(c, 'again', bad, {}), matches(c, 'again', good, {}), matches(c, 'again', {}, {})]).toEqual([true, false, false]);
    expect([matches(c, 'new', {}, {}), matches(c, 'new', good, {})]).toEqual([true, false]);
    expect([matches(c, 'star', {}, { [c.id]: true }), matches(c, 'star', {}, {})]).toEqual([true, false]);
  });
});

it('chấm bài gõ: khoảng trắng trước đơn vị và gạch nối không tính lỗi', () => {
  expect(gradeText('5 cm', ['5cm'])).toBe('exact');
  expect(gradeText('60 %', ['60%'])).toBe('exact');
  expect(gradeText('x-quang', ['X quang'])).toBe('exact');
  expect(gradeText('5 cm', ['50cm'])).toBe('wrong');
  expect(gradeText('1 2', ['12'])).toBe('wrong');
});

it('đề thi thử toàn câu trắc nghiệm, đủ phương án', () => {
  const items = buildItems('exam', deck.cards.map((card) => ({ card, deckId: deck.id })), () => deck.cards);
  expect(items).toHaveLength(50);
  expect(items.every((x) => x.type === 'choice' && x.answers.length > 0 && x.answers.every((i) => i >= 0))).toBe(true);
});
