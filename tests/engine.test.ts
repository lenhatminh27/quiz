import { accuracy, extend } from '../src/lib/srs';
import { pitch } from '../src/lib/sfx';
import { describe, expect, it } from 'vitest';
import { reseed, seedDecks } from '../src/seed';
import { buildItems, distractors, lettered, isPair, matchRounds, parseCloze, pickEntries } from '../src/lib/engine';
import { newCard, parseImport, toCsv, toJson } from '../src/lib/io';
import { deckStats, review } from '../src/lib/srs';
import { gradeText } from '../src/lib/text';
import type { Card, Entry } from '../src/types';

const rngFrom = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const cards = (n: number): Card[] => Array.from({ length: n }, (_, i) => newCard({ id: `c${i}`, term: `t${i}`, def: `d${i}` }));
const entries = (cs: Card[]): Entry[] => cs.map((card) => ({ card, deckId: 'x' }));
const NOW = new Date(2026, 0, 10, 15).getTime();
const DAY = 86400000;

describe('chấm chữ', () => {
  it('bỏ qua hoa thường, khoảng trắng, dấu câu', () => expect(gradeText('  hà   NỘI. ', ['Hà Nội'])).toBe('exact'));
  it('chuẩn hóa Unicode dựng sẵn và tổ hợp', () => expect(gradeText('Hà Nội'.normalize('NFD'), ['Hà Nội'.normalize('NFC')])).toBe('exact'));
  it('thiếu dấu là gần đúng, kể cả đ', () => expect(gradeText('da nang', ['Đà Nẵng'])).toBe('near'));
  it('không coi か và が là một', () => expect(gradeText('か', ['が'])).toBe('wrong'));
  it('để trống là sai', () => expect(gradeText('  ', ['a'])).toBe('wrong'));
});

describe('chỗ trống', () => {
  it('tách nhiều chỗ trống và nhiều đáp án', () =>
    expect(parseCloze('A {{b|c}} d {{e}}')).toEqual([
      { kind: 'text', text: 'A ' }, { kind: 'blank', answers: ['b', 'c'] },
      { kind: 'text', text: ' d ' }, { kind: 'blank', answers: ['e'] },
    ]));
  it('null khi không có chỗ trống', () => { expect(parseCloze('abc')).toBeNull(); expect(parseCloze('')).toBeNull(); expect(parseCloze('{{ }}')).toBeNull(); });
  it('không có câu soạn sẵn thì hỏi thuật ngữ, nhận đáp án khác', () => {
    const [q] = buildItems('fill', entries([newCard({ term: '水', def: 'nước', alts: ['mizu'] })]), () => []);
    expect(q).toMatchObject({ hint: 'nước', segments: [{ kind: 'blank', answers: ['水', 'mizu'] }] });
  });
});

describe('sinh câu hỏi', () => {
  const pool = cards(12);
  it('trắc nghiệm: 4 đáp án khác nhau, đúng vị trí', () => {
    for (let s = 1; s < 60; s++) for (const q of buildItems('choice', entries(pool), () => pool, { rng: rngFrom(s) })) {
      if (q.type !== 'choice') throw new Error(q.type);
      expect(new Set(q.options).size).toBe(4);
      const c = q.entry.card;
      expect(q.options[q.answers[0]]).toBe(q.prompt === c.term ? c.def : c.term);
    }
  });
  it('đáp án nhiễu không vô tình đúng', () => {
    const p = [newCard({ term: 'bank', def: 'ngân hàng' }), newCard({ term: 'bank', def: 'bờ sông' }), newCard({ term: 'tree', def: 'cây' })];
    expect(distractors(p[0], p, 'term', rngFrom(3))).toEqual(['cây']);
  });
  it('đúng/sai: câu "sai" thật sự sai, có cả hai loại', () => {
    const seen = new Set<boolean>();
    for (const q of buildItems('tf', entries(pool), () => pool, { rng: rngFrom(9) })) {
      if (q.type !== 'tf') throw new Error(q.type);
      seen.add(q.truth);
      expect(q.right === q.entry.card.def).toBe(q.truth);
    }
    expect(seen.size).toBe(2);
  });
  it('bộ chỉ có một thẻ không làm hỏng trắc nghiệm', () =>
    expect(buildItems('choice', entries(cards(1)), () => cards(1))[0].type).toBe('fill'));
  it('ghép cặp không bao giờ còn vòng một cặp', () => {
    for (let n = 2; n < 40; n++) {
      const r = matchRounds(entries(cards(n)), rngFrom(n)).map((i) => (i.type === 'match' ? i.entries.length : 0));
      expect(Math.min(...r)).toBeGreaterThan(1); expect(Math.max(...r)).toBeLessThanOrEqual(6);
      expect(r.reduce((a, b) => a + b)).toBe(n);
    }
  });
  it('hai thẻ cùng nghĩa ghép chéo vẫn đúng', () => {
    expect(isPair(newCard({ term: 'a', def: 'x' }), newCard({ term: 'b', def: 'X ' }))).toBe(true);
    expect(isPair(newCard({ term: 'a', def: 'x' }), newCard({ term: 'b', def: 'y' }))).toBe(false);
  });
  it('trộn lẫn dùng mỗi thẻ đúng một lần', () => {
    const ids = buildItems('mix', entries(pool), () => pool, { rng: rngFrom(4) }).flatMap((i) => (i.type === 'match' ? i.entries : [i.entry]).map((e) => e.card.id));
    expect(ids.sort()).toEqual(pool.map((c) => c.id).sort());
  });
  it('chọn thẻ đến hạn trước, rồi thẻ mới', () => {
    const p = { box: 3, right: 1, wrong: 0 };
    const prog = { c0: { ...p, due: NOW + 9 * DAY }, c1: { ...p, due: NOW - DAY }, c2: { ...p, due: NOW + DAY } };
    const got = (n: number) => pickEntries(entries(cards(4)), prog, n, NOW).map((e) => e.card.id).sort();
    expect(got(1)).toEqual(['c1']); expect(got(2)).toEqual(['c1', 'c3']); expect(got(3)).toEqual(['c1', 'c2', 'c3']); expect(got(0)).toHaveLength(4);
  });
});

describe('ôn ngắt quãng', () => {
  it('mỗi ngày chỉ lên một mức', () => {
    const a = review(undefined, true, NOW), b = review(a, true, NOW + 1000);
    expect(a.box).toBe(2); expect(b.box).toBe(2); expect(b.right).toBe(2);
    expect(review(b, true, NOW + DAY).box).toBe(3);
  });
  it('sai thì về mức 1 và cần ôn ngay hôm nay', () => {
    const p = review({ box: 5, due: NOW + 9 * DAY, right: 4, wrong: 0 }, false, NOW);
    expect(p).toMatchObject({ box: 1, wrong: 1 }); expect(p.due).toBeLessThanOrEqual(NOW);
  });
  it('không vượt mức 5', () => expect(review({ box: 5, due: NOW - 1, right: 4, wrong: 0 }, true, NOW).box).toBe(5));
  it('bấm "Đã thuộc" là tính ngay, "Học lại" thì bỏ ra', () => {
    const known = review(undefined, true, NOW), again = review(known, false, NOW);
    expect(deckStats(cards(1), { c0: known }, NOW)).toMatchObject({ known: 1, learning: 0 });
    expect(deckStats(cards(1), { c0: again }, NOW)).toMatchObject({ known: 0, learning: 1 });
    expect(deckStats(cards(1), { c0: review(again, true, NOW) }, NOW)).toMatchObject({ known: 1, learning: 0 });
  });
  it('thống kê', () => expect(deckStats(cards(3), { c0: { box: 1, due: 0, right: 0, wrong: 1 }, c1: { box: 4, due: NOW + DAY, right: 3, wrong: 0 } }, NOW))
    .toEqual({ total: 3, fresh: 1, learning: 1, known: 1, due: 1 }));
});

describe('nhập và xuất', () => {
  const pairs = (s: string) => parseImport(s).cards.map((c) => [c.term, c.def]);
  it('dòng có gạch ngang, giữ gạch nối trong từ', () => expect(pairs('well-known - nổi tiếng\nsea – biển')).toEqual([['well-known', 'nổi tiếng'], ['sea', 'biển']]));
  it('bảng dán từ Excel', () => expect(pairs('a\tb, c\nd\te')).toEqual([['a', 'b, c'], ['d', 'e']]));
  it('CSV có tiêu đề, dấu ngoặc kép, dấu phẩy và gạch ngang trong nội dung', () =>
    expect(pairs('term,definition\n"x, y","nói ""chào"" - rồi đi"\nz,w - v')).toEqual([['x, y', 'nói "chào" - rồi đi'], ['z', 'w - v']]));
  it('đếm dòng bị bỏ qua', () => expect(parseImport('a - b\nchỉ một cột\nc - d')).toMatchObject({ skipped: 1 }));
  it('xuất rồi nhập lại không mất gì', () => {
    const deck = { id: 'd', name: 'Bộ "A"', updatedAt: 0, cards: [newCard({ term: 'a,b', def: 'dòng 1\ndòng 2 "x"', alts: ['m', 'n'], cloze: 'x {{a,b|c}}', wrong: ['sai 1', 'sai, 2'], also: ['đúng 2'] }), newCard({ term: '1', def: '2' })] };
    const strip = (cs: Card[]) => cs.map(({ id: _, ...c }) => c);
    expect(strip(parseImport(toCsv(deck)).cards)).toEqual(strip(deck.cards));
    const j = parseImport(toJson(deck));
    expect(strip(j.cards)).toEqual(strip(deck.cards)); expect(j.name).toBe(deck.name);
  });
  it('báo lỗi JSON dễ hiểu', () => { expect(() => parseImport('{"cards": [')).toThrow('cú pháp'); expect(() => parseImport('{"x":1}')).toThrow('cards'); });
});

describe('câu hỏi đề thi', () => {
  const deck = seedDecks()[0], pool = deck.cards;
  it('trắc nghiệm giữ đúng 4 phương án của đề, không lẫn câu khác', () => {
    for (const q of buildItems('choice', entries(pool), () => pool, { rng: rngFrom(5) })) {
      if (q.type !== 'choice') throw new Error(q.type);
      const c = q.entry.card;
      expect(q.prompt).toBe(c.term);
      expect([...q.options].sort()).toEqual([c.def, ...(c.also ?? []), ...(c.wrong ?? [])].sort());
      expect(new Set(q.options).size).toBe(4);
      expect(q.answers.map((i) => q.options[i])).toEqual([c.def, ...(c.also ?? [])]);
    }
  });
  it('đúng/sai không gọi đáp án của đề là sai', () => {
    for (let s = 1; s < 20; s++) for (const q of buildItems('tf', entries(pool), () => pool, { rng: rngFrom(s) })) {
      if (q.type !== 'tf') throw new Error(q.type);
      expect([q.entry.card.def, ...(q.entry.card.also ?? [])].includes(q.right)).toBe(q.truth);
    }
  });
  it('flashcard giữ thứ tự A–D của đề gốc', () => {
    const letters = (id: string) => lettered(pool.find((c) => c.id === 'tieu-hoa-' + id)!).filter((o) => o.right).map((o) => o.letter).join('');
    expect(['2', '16', '20', '23', '44', '12', '1', '47'].map(letters)).toEqual(['A', 'C', 'AC', 'BD', 'ABCD', 'D', 'BCD', 'D']);
    for (const c of pool) expect(lettered(c)).toHaveLength(4);
  });
  it('cả 50 câu đều có câu điền khuyết', () => {
    expect(pool).toHaveLength(50);
    for (const q of buildItems('fill', entries(pool), () => pool)) expect(q.type).toBe('fill');
  });
  it('câu mà mọi ý đều đúng thì đúng/sai luôn là đúng', () => {
    const c = pool.find((x) => x.id === 'tieu-hoa-44')!;
    expect(c.wrong).toBeUndefined();
    for (let s = 1; s < 20; s++) expect(buildItems('tf', entries([c]), () => pool, { rng: rngFrom(s) })[0]).toMatchObject({ type: 'tf', truth: true });
  });
  it('ghép cặp: trong một vòng, mỗi ý chỉ hợp với một câu', () => {
    for (let s = 1; s < 200; s++) for (const m of matchRounds(entries(pool.toSorted(() => rngFrom(s)() - 0.5)), rngFrom(s))) {
      if (m.type !== 'match') throw new Error(m.type);
      m.entries.forEach((e, i) => {
        expect([e.card.def, ...(e.card.also ?? [])]).toContain(m.rights[i]);
        m.entries.forEach((o, j) => { if (i !== j) expect([o.card.def, ...(o.card.also ?? [])]).not.toContain(m.rights[i]); });
      });
    }
  });
  it('bộ có sẵn đã xóa thì không tự hiện lại', () => {
    expect(reseed([], {}, false).decks).toEqual([]); expect(reseed(seedDecks(), {}, false).decks).toHaveLength(1);
  });
  it('thay hai bộ mẫu cũ, giữ bộ tự tạo và tiến độ của nó', () => {
    const own = { id: 'own', name: 'Của tôi', updatedAt: 0, cards: cards(2) };
    const p = { box: 1, due: 0, right: 0, wrong: 1 };
    const r = reseed([{ ...own, id: 'old', name: 'Thủ đô các nước', cards: [newCard({ id: 'gone' })] }, own], { gone: p, c0: p });
    expect(r.decks.map((d) => d.name)).toEqual(['Tiêu hóa', 'Của tôi']); expect(Object.keys(r.progress)).toEqual(['c0']);
  });
});

describe('âm thanh', () => {
  it('chuỗi đúng càng dài thì nốt càng cao', () => {
    const notes = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(pitch);
    expect(notes).toEqual([...new Set(notes)].sort((a, b) => a - b));
    expect(notes[5]).toBeCloseTo(notes[0] * 2);
  });
});

describe('thống kê', () => {
  it('chuỗi đúng giữ kỷ lục khi trả lời sai', () => {
    let s = { now: 0, best: 0 };
    for (const ok of [true, true, true, false, true]) s = extend(s, ok);
    expect(s).toEqual({ now: 1, best: 3 });
  });
  it('tỷ lệ đúng chỉ tính các thẻ được hỏi, chưa trả lời thì là null', () => {
    const c = (id: string) => ({ id, term: id, def: id, alts: [], cloze: '' });
    const p = { a: { box: 2, due: 0, right: 3, wrong: 1 }, x: { box: 1, due: 0, right: 0, wrong: 9 } };
    expect(accuracy([c('a'), c('b')], p)).toBe(0.75);
    expect(accuracy([c('b')], p)).toBeNull();
  });
});
