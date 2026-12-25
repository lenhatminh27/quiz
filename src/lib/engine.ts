import type { Card, Entry, Item, Mode, ProgressMap, Segment } from '../types';
import { normalize } from './text';
import { isDue } from './srs';

export type Rng = () => number;

export const MATCH_PAIRS = 6;

export function shuffle<T>(list: readonly T[], rng: Rng = Math.random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const isUsable = (c: Card) => c.term.trim() !== '' && c.def.trim() !== '';

/** Câu hỏi đề thi có sẵn các phương án, nên không đảo chiều và không bắt gõ lại cả câu hỏi. */
export const isExam = (c: Card) => !!(c.wrong?.length || c.also?.length);

/** Mọi ý đúng của một thẻ. */
export const answersOf = (c: Card) => [c.def, ...(c.also ?? [])];

/** Thẻ đến hạn trước, rồi thẻ mới, rồi thẻ sắp đến hạn. count = 0 nghĩa là lấy hết. */
export function pickEntries(entries: Entry[], progress: ProgressMap, count: number, now: number, rng: Rng = Math.random): Entry[] {
  const rank = (e: Entry) => {
    const p = progress[e.card.id];
    return !p ? 1 : isDue(p, now) ? 0 : 2;
  };
  const sorted = shuffle(entries, rng).sort(
    (a, b) => rank(a) - rank(b) || (rank(a) === 2 ? progress[a.card.id].due - progress[b.card.id].due : 0),
  );
  return shuffle(count > 0 ? sorted.slice(0, count) : sorted, rng);
}

/** Tách "a {{b|c}} d" thành chữ và chỗ trống. Trả về null nếu không có chỗ trống nào. */
export function parseCloze(src: string): Segment[] | null {
  const out: Segment[] = [];
  let last = 0;
  for (const m of src.matchAll(/\{\{([^{}]+)\}\}/g)) {
    const answers = m[1].split('|').map((s) => s.trim()).filter(Boolean);
    if (!answers.length) continue;
    if (m.index > last) out.push({ kind: 'text', text: src.slice(last, m.index) });
    out.push({ kind: 'blank', answers });
    last = m.index + m[0].length;
  }
  if (!last) return null;
  if (last < src.length) out.push({ kind: 'text', text: src.slice(last) });
  return out;
}

/** Phương án A, B, C, D của một câu đề thi. Không biết thứ tự gốc thì xếp cố định theo nội dung, để đáp án không luôn nằm ở A. */
export function lettered(c: Card): { letter: string; text: string; right: boolean }[] {
  const right = answersOf(c), order = c.order ?? [];
  const hash = (s: string) => [...s].reduce((h, ch) => (h * 31 + ch.codePointAt(0)!) % 100003, 7);
  const rank = (s: string) => (order.includes(s) ? order.indexOf(s) : order.length + hash(s));
  return [...right, ...(c.wrong ?? [])].sort((a, b) => rank(a) - rank(b))
    .map((text, i) => ({ letter: String.fromCharCode(65 + i), text, right: right.includes(text) }));
}

export const canFill = (c: Card) => !isExam(c) || parseCloze(c.cloze) !== null;

type Side = 'term' | 'def';

/** Đáp án sai hợp lệ: không trùng nhau và không vô tình cũng đúng với câu hỏi. */
export function distractors(card: Card, pool: Card[], ask: Side, rng: Rng): string[] {
  const want: Side = ask === 'term' ? 'def' : 'term';
  const seen = new Set(
    pool.filter((c) => normalize(c[ask]) === normalize(card[ask])).map((c) => normalize(c[want])),
  );
  seen.add(normalize(card[want]));
  const out: string[] = [];
  for (const c of shuffle(pool, rng)) {
    const key = normalize(c[want]);
    if (!isUsable(c) || seen.has(key)) continue;
    seen.add(key);
    out.push(c[want]);
  }
  return out;
}

function makeFill(entry: Entry): Item {
  const { card } = entry;
  const cloze = parseCloze(card.cloze);
  if (!cloze) return { type: 'fill', entry, hint: card.def, segments: [{ kind: 'blank', answers: [card.term, ...card.alts] }] };
  const segments = cloze.map((s) =>
    s.kind === 'blank' && s.answers.some((a) => normalize(a) === normalize(card.term))
      ? { ...s, answers: [...s.answers, ...card.alts] }
      : s,
  );
  return { type: 'fill', entry, hint: '', segments };
}

function makeChoice(entry: Entry, pool: Card[], rng: Rng): Item {
  if (isExam(entry.card)) {
    const right = answersOf(entry.card);
    const options = shuffle([...right, ...(entry.card.wrong ?? [])], rng);
    return { type: 'choice', entry, prompt: entry.card.term, options, answers: right.map((r) => options.indexOf(r)) };
  }
  const ask: Side = rng() < 0.5 ? 'term' : 'def';
  const wrong = distractors(entry.card, pool, ask, rng).slice(0, 3);
  if (!wrong.length) return makeFill(entry);
  const right = entry.card[ask === 'term' ? 'def' : 'term'];
  const options = shuffle([right, ...wrong], rng);
  return { type: 'choice', entry, prompt: entry.card[ask], options, answers: [options.indexOf(right)] };
}

function makeTf(entry: Entry, pool: Card[], rng: Rng): Item {
  const truth = rng() < 0.5;
  const { term, def } = entry.card;
  if (isExam(entry.card)) {
    const wrong = truth ? [] : entry.card.wrong ?? [];
    return { type: 'tf', entry, left: term, right: shuffle(wrong.length ? wrong : answersOf(entry.card), rng)[0], truth: !wrong.length };
  }
  if (truth) return { type: 'tf', entry, left: term, right: def, truth };
  const wrong = distractors(entry.card, pool, 'term', rng);
  if (!wrong.length) return { type: 'tf', entry, left: term, right: def, truth: true };
  return { type: 'tf', entry, left: term, right: wrong[0], truth };
}

const accepts = (c: Card, text: string) => answersOf(c).some((a) => normalize(a) === normalize(text));
const overlaps = (a: Card, b: Card) => answersOf(a).some((x) => accepts(b, x));

/** Chia đều để không vòng nào chỉ còn một cặp: 7 thẻ thành 4 + 3, không phải 6 + 1. */
export function matchRounds(entries: Entry[], rng: Rng): Item[] {
  // Câu dài thì mỗi vòng ít cặp hơn để vừa màn hình.
  const chars = entries.reduce((n, { card }) => n + card.term.length + card.def.length, 0) / entries.length;
  const rounds = Math.ceil(entries.length / (chars > 70 ? 4 : MATCH_PAIRS));
  const rest = [...entries];
  const out: Item[] = [];
  for (let r = 0; r < rounds; r++) {
    const size = Math.ceil(rest.length / (rounds - r));
    const group: Entry[] = [];
    // Tránh để hai câu có chung một ý đúng vào cùng vòng; hết cách thì mới chấp nhận.
    while (group.length < size) {
      const free = rest.findIndex((e) => !group.some((g) => overlaps(g.card, e.card)));
      group.push(...rest.splice(Math.max(0, free), 1));
    }
    const rights = group.map((e) => {
      const own = shuffle(answersOf(e.card), rng);
      return own.find((a) => !group.some((g) => g !== e && accepts(g.card, a))) ?? own[0];
    });
    out.push({ type: 'match', entries: group, rights, rightOrder: shuffle(group.map((_, i) => i), rng) });
  }
  return out;
}

/** Ghép chéo hai thẻ vẫn đúng khi cả hai nhận được ý của nhau, để cặp còn lại không bị kẹt. */
export function isPair(a: Card, b: Card, ofA = a.def, ofB = b.def): boolean {
  return a.id === b.id || (accepts(a, ofB) && accepts(b, ofA)) || normalize(a.term) === normalize(b.term);
}

/** Số thẻ tối thiểu để một dạng bài có nghĩa. */
export const MIN_CARDS: Record<Mode, number> = { flash: 1, choice: 2, tf: 2, match: 2, fill: 1, mix: 2, exam: 2 };

export function buildItems(
  mode: Mode,
  entries: Entry[],
  poolOf: (deckId: string) => Card[],
  { reversed = false, rng = Math.random }: { reversed?: boolean; rng?: Rng } = {},
): Item[] {
  const choice = (e: Entry) => makeChoice(e, poolOf(e.deckId), rng);
  const fill = (e: Entry) => (canFill(e.card) ? makeFill(e) : choice(e));
  const tf = (e: Entry) => makeTf(e, poolOf(e.deckId), rng);
  switch (mode) {
    case 'flash': return entries.map((entry) => ({ type: 'flash', entry, reversed }));
    case 'exam':
    case 'choice': return entries.map(choice);
    case 'tf': return entries.map(tf);
    case 'fill': return entries.map(fill);
    case 'match': return entries.length < 2 ? entries.map(choice) : matchRounds(entries, rng);
    case 'mix': {
      // Từ 8 thẻ trở lên thì để dành 4 thẻ cho một vòng ghép cặp ở cuối.
      const solo = entries.length >= 8 ? entries.slice(4) : entries;
      const makers = [choice, tf, fill];
      const start = Math.floor(rng() * 3);
      const items = shuffle(solo.map((e, i) => makers[(start + i) % 3](e)), rng);
      return solo === entries ? items : [...items, ...matchRounds(entries.slice(0, 4), rng)];
    }
  }
}
