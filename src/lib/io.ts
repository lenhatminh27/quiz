import type { Card, CardProgress, Deck, ProgressMap } from '../types';
import { normalize } from './text';

export const uid = () => crypto.randomUUID();

export const newCard = (p: Partial<Card> = {}): Card => ({ id: uid(), term: '', def: '', alts: [], cloze: '', ...p });

export const splitAlts = (s: string) => s.split(';').map((x) => x.trim()).filter(Boolean);

export function parseCsv(src: string, delim: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  const endCell = () => { row.push(cell.trim()); cell = ''; };
  const endRow = () => { endCell(); if (row.some(Boolean)) rows.push(row); row = []; };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"' && cell.trim() === '') { cell = ''; quoted = true; }
    else if (ch === delim) endCell();
    else if (ch === '\n') endRow();
    else if (ch !== '\r') cell += ch;
  }
  endRow();
  return rows;
}

export const splitLines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

/** Chỉ thêm trường khi có nội dung, để thẻ thường vẫn gọn. */
const exam = (wrong: string[], also: string[]): Partial<Card> => ({ ...(wrong.length && { wrong }), ...(also.length && { also }) });

const HEADER = ['term', 'definition', 'alternatives', 'cloze', 'wrong', 'also', 'topic', 'order'];
const isHeader = (r: string[]) => /^(term|thuật ngữ|thuat ngu)$/i.test(r[0] ?? '');

export interface ParseResult { name?: string; cards: Card[]; skipped: number }

const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');
const list = (v: unknown) => (Array.isArray(v) ? v.map(str).filter(Boolean) : splitLines(str(v)));

function cardFrom(raw: Record<string, unknown> | null): Card | null {
  const term = str(raw?.term), def = str(raw?.def ?? raw?.definition);
  if (!raw || !term || !def) return null;
  const alts = Array.isArray(raw.alts) ? list(raw.alts) : splitAlts(str(raw.alts));
  const order = list(raw.order), topic = str(raw.topic);
  return newCard({ term, def, alts, cloze: str(raw.cloze), ...exam(list(raw.wrong), list(raw.also)), ...(order.length && { order }), ...(topic && { topic }) });
}

function fromJson(src: string): ParseResult {
  const data: unknown = JSON.parse(src);
  const obj = data as { name?: unknown; cards?: unknown };
  const rows = Array.isArray(data) ? data : obj?.cards;
  if (Array.isArray((data as { decks?: unknown })?.decks)) throw new Error('Đây là tệp sao lưu cả trang, không nhập vào một bộ thẻ được.');
  if (!Array.isArray(rows)) throw new Error('Tệp JSON cần có danh sách "cards".');
  const cards = rows.map(cardFrom).filter((c) => c !== null);
  return { name: Array.isArray(data) ? undefined : str(obj.name) || undefined, cards, skipped: rows.length - cards.length };
}

/** Đọc JSON, CSV, bảng dán từ Excel (tab), hoặc các dòng "thuật ngữ - định nghĩa". */
export function parseImport(input: string): ParseResult {
  const src = input.replace(/^\uFEFF/, '').trim();
  if (!src) return { cards: [], skipped: 0 };
  if (/^[[{]/.test(src) && !src.startsWith('{{')) {
    try { return fromJson(src); }
    catch (e) { throw e instanceof SyntaxError ? new Error('Tệp JSON bị lỗi cú pháp.') : e; }
  }
  const lines = src.split('\n').filter((l) => l.trim());
  const share = (re: RegExp) => lines.filter((l) => re.test(l)).length / lines.length;
  let rows: string[][];
  if (share(/\t/) > 0.5) rows = parseCsv(src, '\t');
  else if (isHeader(parseCsv(lines[0], ',')[0] ?? [])) rows = parseCsv(src, ',');
  else if (share(/\s[-–—]\s/) > 0.5) {
    rows = lines.map((l) => { const m = l.match(/^(.*?)\s[-–—]\s(.*)$/); return m ? [m[1].trim(), m[2].trim()] : [l.trim()]; });
  } else rows = parseCsv(src, share(/,/) >= share(/;/) ? ',' : ';');
  if (rows.length && isHeader(rows[0])) rows = rows.slice(1);

  const cards: Card[] = [];
  let skipped = 0;
  for (const [term = '', def = '', alts = '', cloze = '', wrong = '', also = '', topic = '', order = ''] of rows) {
    const card = cardFrom({ term, def, alts, cloze, wrong, also, topic, order });
    if (card) cards.push(card); else skipped++;
  }
  return { cards, skipped };
}

export function toCsv(deck: Deck): string {
  const q = (s: string) => (/[",\n\r]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const rows = deck.cards.map((c) => [c.term, c.def, c.alts.join('; '), c.cloze, (c.wrong ?? []).join('\n'), (c.also ?? []).join('\n'), c.topic ?? '', (c.order ?? []).join('\n')]);
  return '\uFEFF' + [HEADER, ...rows].map((r) => r.map(q).join(',')).join('\r\n');
}

export function toJson(deck: Deck): string {
  const cards = deck.cards.map(({ id: _, ...card }) => card);
  return JSON.stringify({ name: deck.name, cards }, null, 2);
}

export interface Backup { decks: Deck[]; progress: ProgressMap; stars: Record<string, true> }

export const toBackup = ({ decks, progress, stars }: Backup) => JSON.stringify({ kind: 'sao-luu', version: 1, decks, progress, stars });

/** Đọc tệp sao lưu. Kiểm từng trường, vì tệp có thể bị sửa tay hoặc là tệp khác. */
export function parseBackup(src: string): Backup {
  let data: { kind?: unknown; decks?: unknown; progress?: unknown; stars?: unknown };
  try { data = JSON.parse(src.replace(/^\uFEFF/, '')); } catch { throw new Error('Tệp này không phải bản sao lưu.'); }
  if (data?.kind !== 'sao-luu' || !Array.isArray(data.decks)) throw new Error('Tệp này không phải bản sao lưu.');
  const decks = (data.decks as Record<string, unknown>[]).filter((d) => str(d?.id) && Array.isArray(d.cards)).map((d): Deck => ({
    id: str(d.id), name: str(d.name), updatedAt: Date.now(),
    cards: (d.cards as Record<string, unknown>[]).flatMap((raw) => { const c = cardFrom(raw); return c ? [{ ...c, id: str(raw.id) || c.id }] : []; }),
  }));
  const progress: ProgressMap = {};
  for (const [id, p] of Object.entries((data.progress ?? {}) as Record<string, CardProgress>)) {
    if (p && [p.box, p.due, p.right, p.wrong].every(Number.isFinite) && p.box >= 1 && p.box <= 5) progress[id] = { box: p.box, due: p.due, right: p.right, wrong: p.wrong };
  }
  return { decks, progress, stars: Object.fromEntries(Object.keys(data.stars ?? {}).map((id) => [id, true as const])) };
}

/** Thẻ giống hệt cả hai mặt thì coi là trùng. */
export const sameKey = (c: Card) => `${normalize(c.term)}\n${normalize(c.def)}`;

export function download(filename: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  Object.assign(document.createElement('a'), { href: url, download: filename }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
