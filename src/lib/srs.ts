import type { Card, CardProgress, ProgressMap, Streak } from '../types';

/** Số ngày chờ của từng mức. Mức 1 (vừa trả lời sai) cần ôn lại ngay trong ngày. */
export const INTERVALS = [0, 0, 1, 3, 7, 21];
export const MAX_BOX = 5;

function dayFrom(now: number, days: number): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

export const isDue = (p: CardProgress, now: number) => p.due <= now;

/**
 * Đúng thì lên một mức, nhưng chỉ khi thẻ mới hoặc đã đến hạn: làm đi làm lại
 * trong cùng một ngày không đẩy thẻ lên mức nhớ lâu. Sai thì luôn về mức 1.
 */
export function review(prev: CardProgress | undefined, ok: boolean, now: number): CardProgress {
  const right = (prev?.right ?? 0) + (ok ? 1 : 0);
  const wrong = (prev?.wrong ?? 0) + (ok ? 0 : 1);
  if (!ok) return { box: 1, due: dayFrom(now, 0), right, wrong };
  if (prev && !isDue(prev, now)) return { ...prev, right };
  const box = prev ? Math.min(MAX_BOX, prev.box + 1) : 2;
  return { box, due: dayFrom(now, INTERVALS[box]), right, wrong };
}

export const extend = (s: Streak, ok: boolean): Streak => {
  const now = ok ? s.now + 1 : 0;
  return { now, best: Math.max(s.best, now) };
};

/** Tỷ lệ trả lời đúng của các thẻ này từ trước tới nay, từ 0 đến 1. Chưa trả lời câu nào thì là null. */
export function accuracy(cards: Card[], progress: ProgressMap): number | null {
  let right = 0, all = 0;
  for (const c of cards) { const p = progress[c.id]; if (p) { right += p.right; all += p.right + p.wrong; } }
  return all ? right / all : null;
}

/** known: lần gần nhất trả lời đúng hoặc bấm "Đã thuộc". learning: lần gần nhất sai hoặc bấm "Học lại". */
export interface DeckStats { total: number; fresh: number; learning: number; known: number; due: number }

export function deckStats(cards: Card[], progress: ProgressMap, now: number): DeckStats {
  const s: DeckStats = { total: cards.length, fresh: 0, learning: 0, known: 0, due: 0 };
  for (const c of cards) {
    const p = progress[c.id];
    if (!p) { s.fresh++; continue; }
    if (p.box >= 2) s.known++; else s.learning++;
    if (isDue(p, now)) s.due++;
  }
  return s;
}
