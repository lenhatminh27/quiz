import { useEffect, useRef, type ReactNode } from 'react';
import type { Card, Entry } from '../types';
import { answersOf } from '../lib/engine';
import { keysBlocked } from '../lib/pause';
import { Btn } from '../lib/sk';

export interface ModeProps {
  /** Số câu đúng liên tiếp trước câu này. */
  combo: number;
  onAnswer: (entry: Entry, ok: boolean) => void;
  onMiss: () => void;
  onNext: () => void;
}

/** Câu đề thi dài thì dùng phông chữ thường và cỡ nhỏ hơn cho dễ đọc. */
export const longText = (s: string) => (s.length > 48 ? 'long' : '');

export function Answer({ card }: { card: Card }) {
  const all = answersOf(card);
  if (all.length === 1) return <p>Đáp án là <strong>{all[0]}</strong>.</p>;
  return <><p>Có {all.length} ý đúng:</p><ul className="answers">{all.map((a) => <li key={a}>{a}</li>)}</ul></>;
}

/** Đưa tiêu điểm vào câu hỏi mới để trình đọc màn hình đọc nó và phím tắt không bấm nhầm nút cũ. */
export function Prompt({ children, className = '' }: { children: ReactNode; className?: string }) {
  const long = typeof children === 'string' ? longText(children) : '';
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);
  return <h1 className={`prompt ${className} ${long}`} tabIndex={-1} ref={ref}>{children}</h1>;
}

export function useKeys(handler: (e: KeyboardEvent) => void) {
  const cb = useRef(handler);
  cb.current = handler;
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (!keysBlocked() && !e.repeat && !e.isComposing && !e.ctrlKey && !e.metaKey && !e.altKey) cb.current(e); };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, []);
}

/** Đúng thì tự sang câu sau; sai thì chờ, để người học kịp đọc đáp án. */
export function Feedback({ ok, children, onNext }: { ok: boolean; children?: ReactNode; onNext: () => void }) {
  const since = useRef(performance.now());
  const next = useRef(onNext);
  next.current = onNext;
  const linger = children ? 2200 : 1100;
  useEffect(() => {
    if (!ok) return;
    const t = setTimeout(() => next.current(), linger);
    return () => clearTimeout(t);
  }, [ok, linger]);
  // Phím Enter vừa nộp bài không được tính luôn là "Tiếp tục".
  useKeys((e) => { if (e.key === 'Enter' && e.timeStamp - since.current > 200) { e.preventDefault(); next.current(); } });
  return (
    <div className={`feedback ${ok ? 'ok' : 'no'}`} role="status">
      <div><b>{ok ? 'Đúng rồi' : 'Chưa đúng'}</b>{children}</div>
      <Btn onClick={onNext}>Tiếp tục</Btn>
    </div>
  );
}
