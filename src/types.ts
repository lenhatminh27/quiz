export interface Card {
  id: string;
  term: string;
  def: string;
  /** Các cách viết khác cũng được tính là đúng khi gõ thuật ngữ. */
  alts: string[];
  /** Câu có chỗ trống, ví dụ "Thủ đô của Pháp là {{Paris}}". Để trống nếu không dùng. */
  cloze: string;
  /** Câu hỏi đề thi: các phương án sai của chính câu này. Không có thì lấy từ thẻ khác trong bộ. */
  wrong?: string[];
  /** Câu hỏi đề thi có nhiều ý đúng: các ý đúng còn lại ngoài `def`. Phải chọn đủ mới được tính. */
  also?: string[];
  /** Thứ tự A, B, C, D của các phương án trong đề gốc. */
  order?: string[];
  /** Chủ đề trong bộ, để học và chấm riêng từng phần. */
  topic?: string;
}

export interface Deck {
  id: string;
  name: string;
  cards: Card[];
  updatedAt: number;
}

/** Mức nhớ kiểu Leitner: 1 (vừa sai) đến 5 (nhớ lâu). */
export interface CardProgress {
  box: number;
  due: number;
  right: number;
  wrong: number;
}

export type ProgressMap = Record<string, CardProgress>;
export type FxLevel = 'full' | 'lite' | 'off';

export interface Settings {
  fx: FxLevel;
  sound: boolean;
  theme: 'light' | 'dark';
  /** Bỏ qua dấu khi chấm bài điền từ. */
  looseAccents: boolean;
}

/** Chuỗi trả lời đúng liên tiếp, tính qua mọi lượt học. */
export interface Streak { now: number; best: number }

export type Mode = 'flash' | 'choice' | 'tf' | 'match' | 'fill' | 'mix' | 'exam';
/** Lọc thẻ: tất cả, cần học lại, chưa học, có dấu sao. */
export type Pick = 'all' | 'again' | 'new' | 'star';

export interface Entry {
  card: Card;
  deckId: string;
}

export type Segment = { kind: 'text'; text: string } | { kind: 'blank'; answers: string[] };

export type Item =
  | { type: 'flash'; entry: Entry; reversed: boolean }
  | { type: 'choice'; entry: Entry; prompt: string; options: string[]; answers: number[] }
  | { type: 'tf'; entry: Entry; left: string; right: string; truth: boolean }
  | { type: 'fill'; entry: Entry; hint: string; segments: Segment[] }
  | { type: 'match'; entries: Entry[]; /** Ý đúng được đem ra ghép, theo thứ tự của entries. */ rights: string[]; rightOrder: number[] };

export type ChoiceItem = Extract<Item, { type: 'choice' }>;

export interface Run { id: number; items: Item[]; total: number; startedAt: number }
export interface Answer { entry: Entry; ok: boolean }

/** Lượt học đang dở, mỗi bộ thẻ giữ một lượt. */
export type Session = { hash: string; mode: Mode; stamp: string; done: number; total: number; elapsed: number } & (
  | { kind: 'study'; run: Run; idx: number; log: Answer[]; doneIds: string[]; combo: number; best: number }
  | { kind: 'exam'; items: ChoiceItem[]; picks: number[][]; at: number; /** Mili giây còn lại; null là không giới hạn. */ left: number | null }
);
