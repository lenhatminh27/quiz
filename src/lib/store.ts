import { useSyncExternalStore } from 'react';
import { getMany, setMany } from 'idb-keyval';
import type { CardProgress, Deck, ProgressMap, Session, Settings, Streak } from '../types';
import { extend, review } from './srs';
import { newCard, uid, type Backup } from './io';
import { addTopics, fixAnswers, reseed, SEED, seedDecks } from '../seed';

interface State {
  ready: boolean;
  /** Trình duyệt không cho lưu (ví dụ chế độ ẩn danh): vẫn học được nhưng dữ liệu sẽ mất. */
  saveFailed: boolean;
  decks: Deck[];
  progress: ProgressMap;
  settings: Settings;
  /** Thẻ được đánh dấu sao. */
  stars: Record<string, true>;
  /** Lượt học đang dở của từng bộ. */
  sessions: Record<string, Session>;
  streak: Streak;
}

const DEFAULTS: Settings = { fx: 'full', sound: true, theme: 'light', looseAccents: false };
let state: State = { ready: false, saveFailed: false, decks: [], progress: {}, settings: DEFAULTS, stars: {}, sessions: {}, streak: { now: 0, best: 0 } };

const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const put = (next: Partial<State>) => { state = { ...state, ...next }; listeners.forEach((f) => f()); };

export const getState = () => state;
export const useStore = () => useSyncExternalStore(subscribe, getState);

type Saved = Partial<Pick<State, 'decks' | 'progress' | 'settings' | 'stars' | 'sessions' | 'streak'>>;
type Stored = [Deck[]?, ProgressMap?, Settings?, number?, State['stars']?, State['sessions']?, Streak?];
const channel = typeof window !== 'undefined' && 'BroadcastChannel' in window ? new BroadcastChannel('hoc-sakuga') : null;

/** Đổi dữ liệu ngay trên màn hình, rồi lưu và báo cho các tab khác. */
function commit(change: Saved, extra: Record<string, unknown> = {}) {
  put(change);
  setMany(Object.entries({ ...change, ...extra })).then(
    () => { channel?.postMessage('changed'); if (state.saveFailed) put({ saveFailed: false }); },
    () => put({ saveFailed: true }),
  );
}

async function load() {
  const [decks = [], progress = {}, settings, seed, stars = {}, sessions = {}, streak = state.streak] = (await getMany(['decks', 'progress', 'settings', 'seed', 'stars', 'sessions', 'streak'])) as Stored;
  put({ stars, sessions, streak });
  if (seed === SEED) put({ decks, progress });
  // Bản 4 thêm chủ đề, bản 5 sửa đáp án; những thẻ người dùng đã sửa hoặc xóa thì giữ nguyên.
  else if (seed === 3 || seed === 4) commit({ decks: fixAnswers(addTopics(decks)), progress }, { seed: SEED });
  else commit(reseed(decks, progress, seed === undefined), { seed: SEED });
  put({ ready: true, settings: { ...DEFAULTS, ...settings } });
}

export function initStore() {
  load().catch(() => put({ ready: true, saveFailed: true, decks: seedDecks() }));
  channel?.addEventListener('message', () => { load().catch(() => {}); });
}

export const setSettings = (s: Partial<Settings>) => commit({ settings: { ...state.settings, ...s } });

export function createDeck(): string {
  const deck: Deck = { id: uid(), name: '', cards: [newCard(), newCard()], updatedAt: Date.now() };
  commit({ decks: [deck, ...state.decks] });
  return deck.id;
}

export function updateDeck(id: string, change: (d: Deck) => Partial<Deck>) {
  keep();
  // Chỉ đổi tên thì nội dung thẻ vẫn vậy, nên lượt đang học dở vẫn dùng được.
  commit({ decks: state.decks.map((d) => { if (d.id !== id) return d; const c = change(d); return { ...d, ...c, updatedAt: c.cards ? Date.now() : d.updatedAt }; }) });
}

export function deleteDeck(id: string) {
  const gone = new Set(state.decks.find((d) => d.id === id)?.cards.map((c) => c.id));
  const left = <T,>(map: Record<string, T>) => Object.fromEntries(Object.entries(map).filter(([k]) => !gone.has(k)));
  const { [id]: _, ...sessions } = state.sessions;
  commit({
    decks: state.decks.filter((d) => d.id !== id),
    progress: left(state.progress),
    stars: left(state.stars),
    sessions,
  });
}

let asked = false;
/** Xin trình duyệt đừng tự dọn dữ liệu khi máy gần đầy bộ nhớ. */
function keep() {
  if (asked) return;
  asked = true;
  navigator.storage?.persist?.().catch(() => {});
}

export const recordAnswer = (cardId: string, ok: boolean) => recordAnswers([[cardId, ok]]);

export function recordAnswers(list: [cardId: string, ok: boolean][]) {
  keep();
  const progress = { ...state.progress }, now = Date.now();
  let { streak } = state;
  for (const [id, ok] of list) { progress[id] = review(progress[id], ok, now); streak = extend(streak, ok); }
  commit({ progress, streak });
}

/** Rút lại câu trả lời vừa rồi: trả thẻ và chuỗi đúng về như trước. */
export function undoAnswer(cardId: string, before: CardProgress | undefined, streak: Streak) {
  const { [cardId]: _, ...rest } = state.progress;
  commit({ progress: before ? { ...rest, [cardId]: before } : rest, streak });
}

/** Đưa mọi thẻ của một bộ về chưa học. Giữ thẻ và dấu sao. */
export function resetProgress(deckId: string) {
  const mine = new Set(state.decks.find((d) => d.id === deckId)?.cards.map((c) => c.id));
  const { [deckId]: _, ...sessions } = state.sessions;
  commit({ progress: Object.fromEntries(Object.entries(state.progress).filter(([id]) => !mine.has(id))), sessions });
}

export function toggleStar(cardId: string) {
  const { [cardId]: on, ...rest } = state.stars;
  commit({ stars: on ? rest : { ...rest, [cardId]: true } });
}

export const saveSession = (deckId: string, s: Session) => commit({ sessions: { ...state.sessions, [deckId]: s } });
export function clearSession(deckId: string) {
  if (!state.sessions[deckId]) return;
  const { [deckId]: _, ...sessions } = state.sessions;
  commit({ sessions });
}

/** Bộ trùng id thì lấy bản trong tệp. Tiến độ trùng thì giữ bên đã trả lời nhiều lần hơn. */
export function mergeBackup(now: Pick<State, 'decks' | 'progress' | 'stars'>, b: Backup): Pick<State, 'decks' | 'progress' | 'stars'> {
  const ids = new Set(b.decks.map((d) => d.id));
  const tries = (id: string, map: ProgressMap) => (map[id] ? map[id].right + map[id].wrong : -1);
  const progress = { ...now.progress };
  for (const id in b.progress) if (tries(id, b.progress) >= tries(id, progress)) progress[id] = b.progress[id];
  return { decks: [...b.decks, ...now.decks.filter((d) => !ids.has(d.id))], progress, stars: { ...now.stars, ...b.stars } };
}
export const restoreBackup = (b: Backup) => { keep(); commit(mergeBackup(state, b)); };
