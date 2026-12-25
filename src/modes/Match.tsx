import { useEffect, useRef, useState } from 'react';
import type { Item } from '../types';
import { isPair } from '../lib/engine';
import * as fx from '../lib/fx';
import { isPaused } from '../lib/pause';
import { Prompt, type ModeProps } from './shared';

type Tile = { side: 'l' | 'r'; i: number };
const same = (a: Tile | null, b: Tile) => a?.side === b.side && a.i === b.i;

export function Match({ item, combo, onAnswer, onMiss, onNext }: ModeProps & { item: Extract<Item, { type: 'match' }> }) {
  const { entries, rights, rightOrder } = item;
  // Thẻ đang giữ từng ô bên phải. Ghép chéo hợp lệ thì hai thẻ đổi ô cho nhau.
  const own = useRef([...rightOrder]);
  const [sel, setSel] = useState<Tile | null>(null);
  const [bad, setBad] = useState<Tile[]>([]);
  const [doneL, setDoneL] = useState<Set<number>>(new Set());
  const [doneR, setDoneR] = useState<Set<number>>(new Set());
  const [drag, setDrag] = useState<{ tile: Tile; x: number; y: number } | null>(null);
  const [secs, setSecs] = useState(0);
  const missed = useRef(new Set<number>());
  const start = useRef<{ x: number; y: number; tile: Tile; moved: boolean } | null>(null);
  const skipClick = useRef(false);
  const els = useRef(new Map<string, HTMLButtonElement>());
  const finished = doneL.size === entries.length;

  useEffect(() => {
    if (finished) { const t = setTimeout(onNext, 1000); return () => clearTimeout(t); }
    const t = setInterval(() => { if (!isPaused()) setSecs((s) => s + 1); }, 1000);
    return () => clearInterval(t);
  }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!bad.length) return; const t = setTimeout(() => setBad([]), 450); return () => clearTimeout(t); }, [bad]);

  const isDone = (t: Tile) => (t.side === 'l' ? doneL : doneR).has(t.i);
  const elOf = (t: Tile) => els.current.get(t.side + t.i)!;

  const join = (a: Tile, b: Tile) => {
    const [l, r] = a.side === 'l' ? [a, b] : [b, a];
    setSel(null);
    const mine = own.current.indexOf(l.i), other = own.current[r.i];
    if (isPair(entries[l.i].card, entries[other].card, rights[rightOrder[mine]], rights[rightOrder[r.i]])) {
      own.current[mine] = other;
      own.current[r.i] = l.i;
      fx.link(elOf(l), elOf(r), missed.current.has(l.i) ? 0 : combo + 1);
      setDoneL((s) => new Set(s).add(l.i));
      setDoneR((s) => new Set(s).add(r.i));
      onAnswer(entries[l.i], !missed.current.has(l.i));
    } else {
      missed.current.add(l.i);
      fx.wrong(elOf(b));
      setBad([l, r]);
      onMiss();
    }
  };
  const tap = (t: Tile) => {
    if (isDone(t)) return;
    if (!sel || sel.side === t.side) setSel(same(sel, t) ? null : t); else join(sel, t);
  };

  const tile = (side: 'l' | 'r', i: number, text: string) => {
    const t: Tile = { side, i }, k = side + i;
    const dragging = drag && same(drag.tile, t);
    return (
      <button key={k} data-tile={k} ref={(el) => { if (el) els.current.set(k, el); else els.current.delete(k); }}
        className={`tile ${text.length > 48 ? 'long' : ''} ${isDone(t) ? 'done' : ''} ${bad.some((b) => same(b, t)) ? 'bad' : ''} ${dragging ? 'dragging' : ''}`}
        aria-pressed={same(sel, t)} disabled={isDone(t)}
        style={dragging ? { transform: `translate(${drag.x}px, ${drag.y}px) scale(1.04)` } : undefined}
        onClick={() => { if (skipClick.current) { skipClick.current = false; return; } tap(t); }}
        onPointerDown={(e) => { if (e.button !== 0) return; skipClick.current = false; start.current = { x: e.clientX, y: e.clientY, tile: t, moved: false }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => {
          const s = start.current; if (!s) return;
          const x = e.clientX - s.x, y = e.clientY - s.y;
          if (!s.moved && Math.hypot(x, y) < 8) return;
          s.moved = true; setSel(null); setDrag({ tile: t, x, y });
        }}
        onPointerUp={(e) => {
          const s = start.current; start.current = null; setDrag(null);
          if (!s?.moved) return;
          skipClick.current = true;
          const hit = document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest<HTMLElement>('[data-tile]')?.dataset.tile).find((x) => x && x[0] !== side);
          if (!hit) return;
          const target: Tile = { side: hit[0] as 'l' | 'r', i: +hit.slice(1) };
          if (!isDone(target)) join(t, target);
        }}
        onPointerCancel={() => { start.current = null; setDrag(null); }}>
        {text}
      </button>
    );
  };

  return (
    <>
      <Prompt className="small">Nối từng cặp <span className="secs">{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</span></Prompt>
      <div className="match">
        <div role="group" aria-label="Thuật ngữ">{entries.map((e, i) => tile('l', i, e.card.term))}</div>
        <div role="group" aria-label="Định nghĩa">{rightOrder.map((src, i) => tile('r', i, rights[src]))}</div>
      </div>
      <p className="sr" role="status">{bad.length ? 'Chưa khớp' : doneL.size ? `Đã nối ${doneL.size} trên ${entries.length} cặp` : ''}</p>
    </>
  );
}
