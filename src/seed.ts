import type { Card, Deck, ProgressMap } from './types';
import tieuHoa from './data/tieu-hoa.json';

/** Tăng số này khi sửa tệp trong src/data để trình duyệt đã mở web nhận bản mới. */
export const SEED = 5;

const RETIRED = ['Thủ đô các nước', 'Tiếng Nhật: 10 chữ đầu tiên'];

export const seedDecks = (): Deck[] => [{ ...tieuHoa, updatedAt: Date.now() }];

/** Ghi thêm chủ đề cho các thẻ có sẵn mà không đụng tới phần còn lại. */
export function addTopics(decks: Deck[]): Deck[] {
  const topics = new Map(tieuHoa.cards.map((c) => [c.id, c.topic]));
  return decks.map((d) => (d.id !== tieuHoa.id ? d : { ...d, cards: d.cards.map((c) => (c.topic || !topics.has(c.id) ? c : { ...c, topic: topics.get(c.id) })) }));
}

const optionsOf = (c: Card) => [c.def, ...(c.also ?? []), ...(c.wrong ?? [])].sort().join('\n');

/** Cập nhật đáp án của bộ có sẵn. Thẻ có phương án do người dùng sửa, thẻ thêm hoặc đã xóa thì để nguyên. */
export function fixAnswers(decks: Deck[], now = Date.now()): Deck[] {
  const latest = new Map((tieuHoa.cards as Card[]).map((c) => [c.id, c]));
  return decks.map((d) => (d.id !== tieuHoa.id ? d : { ...d, updatedAt: now, cards: d.cards.map((c) => {
    const n = latest.get(c.id);
    if (!n || optionsOf(n) !== optionsOf(c)) return c;
    const { also: _, ...rest } = c;
    return { ...rest, def: n.def, wrong: n.wrong, cloze: n.cloze, ...(n.also && { also: n.also }) };
  }) }));
}

/** Thay bộ có sẵn bằng bản mới và bỏ hai bộ mẫu cũ. Bộ thẻ người dùng tự tạo thì giữ nguyên. */
export function reseed(old: Deck[], progress: ProgressMap, first = true): { decks: Deck[]; progress: ProgressMap } {
  // Bộ có sẵn mà người dùng đã xóa thì không tự hiện lại ở lần cập nhật sau.
  const fresh = seedDecks().filter((d) => first || old.some((o) => o.id === d.id)), ids = new Set(fresh.map((d) => d.id));
  const decks = [...fresh, ...old.filter((d) => !ids.has(d.id) && !RETIRED.includes(d.name))];
  const alive = new Set(decks.flatMap((d) => d.cards.map((c) => c.id)));
  return { decks, progress: Object.fromEntries(Object.entries(progress).filter(([id]) => alive.has(id))) };
}
