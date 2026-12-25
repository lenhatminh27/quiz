import { useEffect, useRef, useState } from 'react';
import type { Answer, CardProgress, Entry, Mode, Run, Streak } from '../types';
import { answersOf, buildItems, isUsable, pickEntries } from '../lib/engine';
import { savedSession, sourceOf, stampOf } from '../lib/session';
import { clearSession, getState, recordAnswer, saveSession, undoAnswer } from '../lib/store';
import * as fx from '../lib/fx';
import { go } from '../lib/router';
import { BigButton, Btn, ScoreBar } from '../lib/sk';
import { FxBehind, SoundToggle, Star } from '../lib/ui';
import { Choice } from '../modes/Choice';
import { Fill } from '../modes/Fill';
import { Flash } from '../modes/Flash';
import { Match } from '../modes/Match';
import { TrueFalse } from '../modes/TrueFalse';

export function NoCards({ home }: { home: string }) {
  return <main className="page"><h1>Không còn thẻ nào ở phần này</h1><p>Các thẻ khớp với lựa chọn của bạn đều đã học xong.</p><div className="btns"><Btn onClick={() => go(home)}>Quay lại</Btn></div></main>;
}

export function Study({ deckId, mode, query, hash }: { deckId: string; mode: Mode; query: URLSearchParams; hash: string }) {
  const count = Math.max(0, Number(query.get('n')) || 0);

  const makeRun = (only?: Entry[]): Run => {
    const { decks, progress } = getState();
    const now = Date.now();
    const pools = new Map(decks.map((d) => [d.id, d.cards.filter(isUsable)]));
    const entries = only ?? pickEntries(sourceOf(deckId, mode, query, now), progress, count, now);
    return { id: now, items: buildItems(mode, entries, (id) => pools.get(id) ?? [], { reversed: query.has('r') }), total: entries.length, startedAt: now };
  };

  // Tải lại trang hoặc bấm "Học tiếp" thì nối vào lượt đang dở.
  const [saved] = useState(() => { const s = savedSession(deckId); return s?.kind === 'study' && s.hash === hash ? s : undefined; });
  const [run, setRun] = useState<Run>(() => (saved ? { ...saved.run, startedAt: Date.now() - saved.elapsed } : makeRun()));
  const [idx, setIdx] = useState(saved?.idx ?? 0);
  const [log, setLog] = useState<Answer[]>(saved?.log ?? []);
  /** Thẻ đã xong trong lượt này. Flashcard bấm "Học lại" thì chưa xong. */
  const [doneIds, setDoneIds] = useState<string[]>(saved?.doneIds ?? []);
  const [answeredAt, setAnsweredAt] = useState(-1);
  const [combo, setCombo] = useState(saved?.combo ?? 0);
  const [best, setBest] = useState(saved?.best ?? 0);
  const [endedAt, setEndedAt] = useState(0);

  /** Trạng thái trước mỗi lần chấm flashcard, để quay lại thẻ trước. Tải lại trang thì mất. */
  const past = useRef<{ run: Run; idx: number; log: Answer[]; doneIds: string[]; combo: number; best: number; card: string; progress?: CardProgress; streak: Streak }[]>([]);

  const restart = (only?: Entry[]) => { past.current = []; setRun(makeRun(only)); setIdx(0); setLog([]); setDoneIds([]); setAnsweredAt(-1); setCombo(0); setBest(0); setEndedAt(0); };
  const home = deckId === 'all' ? '/' : `/deck/${deckId}`;

  const item = run.items[idx];
  const over = !item;
  useEffect(() => { if (over) setEndedAt(Date.now()); }, [over]);

  // Câu đã trả lời mà chưa bấm "Tiếp tục" thì lần sau bắt đầu từ câu kế tiếp.
  const known = doneIds.length;
  const passed = item && (item.type === 'match' ? item.entries.every((e) => doneIds.includes(e.card.id)) : answeredAt === idx);
  const next = passed ? idx + 1 : idx;
  useEffect(() => {
    if (!log.length) return;
    if (next >= run.items.length) return clearSession(deckId);
    saveSession(deckId, { kind: 'study', mode, hash, stamp: stampOf(deckId, getState().decks), done: known, total: run.total, elapsed: Date.now() - run.startedAt, run, idx: next, log, doneIds, combo, best });
  }, [run, next, log, doneIds]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!run.total) return <NoCards home={home} />;
  if (over) return <Results log={log} best={best} ms={(endedAt || Date.now()) - run.startedAt} home={home} solo={mode === 'flash'} onAgain={() => restart()} onRetry={(e) => restart(e)} />;

  const onAnswer = (entry: Entry, ok: boolean) => {
    const card = entry.card.id;
    if (mode === 'flash') past.current.push({ run, idx, log, doneIds, combo, best, card, progress: getState().progress[card], streak: getState().streak });
    recordAnswer(entry.card.id, ok);
    setLog((l) => (l.some((a) => a.entry.card.id === entry.card.id) ? l : [...l, { entry, ok }]));
    setAnsweredAt(idx);
    if (ok || item.type !== 'flash') setDoneIds((ids) => (ids.includes(entry.card.id) ? ids : [...ids, entry.card.id]));
    // Flashcard chưa thuộc quay lại sau vài thẻ.
    else setRun((r) => ({ ...r, items: r.items.toSpliced(Math.min(r.items.length, idx + 4), 0, item) }));
    const c = ok ? combo + 1 : 0;
    setCombo(c);
    setBest((b) => Math.max(b, c));
  };
  const back = () => {
    const p = answeredAt === idx ? undefined : past.current.pop(); // thẻ đang bay đi thì chờ xong đã
    if (!p) return;
    undoAnswer(p.card, p.progress, p.streak);
    setRun(p.run); setIdx(p.idx); setLog(p.log); setDoneIds(p.doneIds); setCombo(p.combo); setBest(p.best); setAnsweredAt(-1);
    if (!p.log.length) clearSession(deckId);
  };
  const props = { combo, onAnswer, onMiss: () => setCombo(0), onNext: () => setIdx((i) => (i === idx ? i + 1 : i)) };
  const key = `${run.id}-${idx}`;

  return (
    <div className="study">
      <header className="study-top">
        <Btn size="small" onClick={() => go(home)}>Thoát</Btn>
        <div className="meter" role="progressbar" aria-label="Tiến độ" aria-valuemin={0} aria-valuemax={run.total} aria-valuenow={known}><i style={{ width: `${(known / run.total) * 100}%` }} /></div>
        <span className="count">{known}/{run.total}</span>
        {item.type !== 'match' && <Star id={item.entry.card.id} />}
        <SoundToggle />
      </header>
      <main className="stage">
        <FxBehind />
        <div className="stage-in" key={key}>
          {item.type === 'choice' ? <Choice item={item} {...props} />
            : item.type === 'tf' ? <TrueFalse item={item} timed={query.has('t')} {...props} />
            : item.type === 'fill' ? <Fill item={item} {...props} />
            : item.type === 'match' ? <Match item={item} {...props} />
            : <Flash item={item} {...props} onBack={past.current.length ? back : undefined} />}
        </div>
      </main>
      {mode !== 'flash' && combo >= 2 && <p className="combo" key={combo} data-big={fx.isMilestone(combo)}><b>{combo}</b> liên tiếp</p>}
    </div>
  );
}

function Results({ log, best, ms, home, solo, onAgain, onRetry }: {
  log: Answer[]; best: number; ms: number; home: string; solo: boolean; onAgain: () => void; onRetry: (e: Entry[]) => void;
}) {
  const right = log.filter((a) => a.ok).length;
  const wrong = log.filter((a) => !a.ok).map((a) => a.entry);
  const score = log.length ? right / log.length : 0;
  const title = useRef<HTMLHeadingElement>(null);
  const [secs] = useState(() => Math.max(1, Math.round(ms / 1000)));
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    const t = setTimeout(() => title.current && fx.finale(title.current, score), 250);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <main className="page results">
      <h1 ref={title} tabIndex={-1}><b>{right}/{log.length}</b> {solo ? 'thuộc ngay lần đầu' : 'câu đúng'}</h1>
      <p>{secs >= 60 ? `${Math.floor(secs / 60)} phút ${secs % 60} giây` : `${secs} giây`}{!solo && best > 1 && `, dài nhất ${best} câu đúng liên tiếp`}</p>
      <ScoreBar value={score} />
      <div className="btns">
        {wrong.length > 0 ? <BigButton onClick={() => onRetry(wrong)}>Học lại {wrong.length} thẻ</BigButton> : <BigButton onClick={onAgain}>Học lượt nữa</BigButton>}
        {wrong.length > 0 && <Btn onClick={onAgain}>Học lượt nữa</Btn>}
        <Btn onClick={() => go(home)}>Xong</Btn>
      </div>
      {wrong.length > 0 && (
        <section>
          <h2>Cần xem lại</h2>
          <ul className="preview">{wrong.map((e) => <li key={e.card.id}><b>{e.card.term}</b><span>{answersOf(e.card).join('; ')}</span></li>)}</ul>
        </section>
      )}
    </main>
  );
}
