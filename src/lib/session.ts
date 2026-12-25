import type { Card, Deck, Entry, Mode, Pick, ProgressMap, Session } from '../types';
import { canFill, isUsable } from './engine';
import { isDue } from './srs';
import { getState } from './store';

export const MODE_NAME: Record<Mode, string> = {
  mix: 'Trộn lẫn', flash: 'Flashcards', choice: 'Trắc nghiệm', tf: 'Đúng / Sai', match: 'Ghép cặp', fill: 'Điền chỗ trống', exam: 'Thi thử',
};

export const topicOf = (c: Card) => c.topic?.trim() ?? '';
export const topicsOf = (cards: Card[]) => [...new Set(cards.map(topicOf).filter(Boolean))];

export function matches(c: Card, pick: Pick, progress: ProgressMap, stars: Record<string, true>): boolean {
  const p = progress[c.id];
  return pick === 'again' ? p?.box === 1 : pick === 'new' ? !p : pick === 'star' ? !!stars[c.id] : true;
}

/** Các thẻ của một lượt học, theo bộ lọc ghi trong đường dẫn. */
export function sourceOf(deckId: string, mode: Mode, query: URLSearchParams, now: number): Entry[] {
  const { decks, progress, stars } = getState();
  const pick = (query.get('f') ?? 'all') as Pick, topic = query.get('c') ?? '';
  // Học qua mọi bộ: có bộ lọc thì theo bộ lọc (nút "Câu sai"), không thì lấy thẻ đến hạn ôn.
  if (deckId === 'all') {
    const take = (c: Card) => (pick === 'all' ? !!progress[c.id] && isDue(progress[c.id], now) : matches(c, pick, progress, stars));
    return decks.flatMap((d) => d.cards.filter((c) => isUsable(c) && take(c)).map((card) => ({ card, deckId: d.id })));
  }
  return (decks.find((d) => d.id === deckId)?.cards ?? [])
    .filter((c) => isUsable(c) && (mode !== 'fill' || canFill(c)) && (!topic || topicOf(c) === topic) && matches(c, pick, progress, stars))
    .map((card) => ({ card, deckId }));
}

/** Dấu của nội dung bộ thẻ. Thẻ bị sửa sau khi lưu thì lượt học dở không còn dùng được. */
export const stampOf = (deckId: string, decks: Deck[]) =>
  decks.filter((d) => deckId === 'all' || d.id === deckId).map((d) => `${d.id}@${d.updatedAt}`).join();

export function savedSession(deckId: string): Session | undefined {
  const { sessions, decks } = getState(), s = sessions[deckId];
  return s && s.stamp === stampOf(deckId, decks) ? s : undefined;
}
