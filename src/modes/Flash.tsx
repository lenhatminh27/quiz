import { useRef, useState } from 'react';
import type { Card, Item } from '../types';
import { Btn } from '../lib/sk';
import * as fx from '../lib/fx';
import { isExam, lettered } from '../lib/engine';
import { longText, Prompt, useKeys, type ModeProps } from './shared';

const THROW_AT = 90;

/** Mặt hỏi: câu đề thi thì hiện kèm mọi phương án. */
function Question({ card, front }: { card: Card; front: boolean }) {
  const title = front ? <Prompt>{card.term}</Prompt> : <p className={`prompt ${longText(card.term)}`}>{card.term}</p>;
  if (!isExam(card)) return title;
  return <div className="quiz">{title}<ul className="quiz-options">{lettered(card).map((o) => <li key={o.letter}><b>{o.letter}.</b> {o.text}</li>)}</ul></div>;
}

/** Mặt đáp án: chỉ các ý đúng, kèm chữ cái của nó. */
function Solution({ card }: { card: Card }) {
  const list = solution(card);
  if (list.length === 1) return <p className={`prompt ${longText(list[0])}`}>{list[0]}</p>;
  return <ul className="lines">{list.map((x) => <li key={x}>{x}</li>)}</ul>;
}

const solution = (card: Card) => (isExam(card) ? lettered(card).filter((o) => o.right).map((o) => `${o.letter}. ${o.text}`) : [card.def]);

export function Flash({ item, onAnswer, onNext, onBack }: ModeProps & { item: Extract<Item, { type: 'flash' }>; onBack?: () => void }) {
  const { card } = item.entry;
  const answer = <Solution card={card} />;
  const [flipped, setFlipped] = useState(false);
  const [dx, setDx] = useState(0);
  const [phase, setPhase] = useState<'rest' | 'drag' | 'gone'>('rest');
  const el = useRef<HTMLDivElement>(null);
  const from = useRef<number | null>(null);
  const moved = useRef(false);

  const flip = () => { if (phase === 'gone') return; setFlipped((f) => !f); fx.flip(el.current!); };
  const toss = (dir: 1 | -1) => {
    if (phase === 'gone') return;
    setPhase('gone');
    fx.toss(el.current!, dir);
    setDx(dir * Math.max(700, innerWidth));
    onAnswer(item.entry, dir > 0);
    setTimeout(onNext, 300);
  };
  useKeys((e) => {
    if (e.key === 'ArrowLeft') toss(-1);
    else if (e.key === 'ArrowRight') toss(1);
    else if (e.key === 'Backspace') { if (phase !== 'gone') onBack?.(); }
    else if (e.key === ' ' && !(e.target as HTMLElement).closest('sakuga-button')) { e.preventDefault(); flip(); }
  });

  const release = () => {
    if (from.current === null) return;
    from.current = null;
    if (Math.abs(dx) > THROW_AT) toss(dx > 0 ? 1 : -1);
    else { setDx(0); setPhase('rest'); }
  };

  return (
    <>
      <div ref={el} className={`flash ${phase} ${isExam(card) ? 'exam' : ''}`} data-side={dx > 40 ? 'right' : dx < -40 ? 'left' : undefined}
        style={{ transform: `translateX(${dx}px) rotate(${dx / 28}deg)` }}
        onPointerDown={(e) => { if (phase === 'gone' || e.button !== 0) return; from.current = e.clientX; moved.current = false; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => {
          if (from.current === null) return;
          const d = e.clientX - from.current;
          if (!moved.current && Math.abs(d) < 6) return;
          moved.current = true; setPhase('drag'); setDx(d);
        }}
        onPointerUp={() => { const tap = from.current !== null && !moved.current; release(); if (tap) flip(); }}
        onPointerCancel={() => { from.current = null; setDx(0); setPhase('rest'); }}>
        <div className={`flash-in ${flipped ? 'flipped' : ''}`}>
          <div className="face" aria-hidden={flipped}>{item.reversed ? answer : <Question card={card} front />}</div>
          <div className="face backside" aria-hidden={!flipped}>{item.reversed ? <Question card={card} front={false} /> : answer}</div>
        </div>
      </div>
      <p className="sr" role="status">{flipped ? (item.reversed ? card.term : solution(card).join('; ')) : ''}</p>
      <div className="three">
        <Btn onClick={() => toss(-1)}>Học lại <kbd>←</kbd></Btn>
        <Btn onClick={flip}>Lật thẻ <kbd>Space</kbd></Btn>
        <Btn tone="pri" onClick={() => toss(1)}>Đã thuộc <kbd>→</kbd></Btn>
      </div>
      {onBack && <div className="two"><Btn size="small" onClick={onBack}>Quay lại thẻ trước <kbd>⌫</kbd></Btn></div>}
    </>
  );
}
