import { useEffect, useRef, useState } from 'react';
import type { ChoiceItem } from '../types';
import { buildItems, isExam, isUsable, pickEntries } from '../lib/engine';
import * as fx from '../lib/fx';
import { isPaused } from '../lib/pause';
import { go } from '../lib/router';
import { savedSession, sourceOf, stampOf, topicOf } from '../lib/session';
import { clearSession, getState, recordAnswers, saveSession } from '../lib/store';
import { BigButton, Btn, Confirm, ScoreBar } from '../lib/sk';
import { SoundToggle, Star } from '../lib/ui';
import { Prompt, useKeys } from '../modes/shared';
import { NoCards } from './Study';

const clock = (ms: number) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const isRight = (item: ChoiceItem, picks: number[]) => picks.length === item.answers.length && picks.every((i) => item.answers.includes(i));

/** Thi thử: làm hết rồi nộp, chỉ biết đúng sai sau khi nộp. */
export function Exam({ deckId, query, hash }: { deckId: string; query: URLSearchParams; hash: string }) {
  const [start] = useState(() => {
    const s = savedSession(deckId);
    if (s?.kind === 'exam' && s.hash === hash) return s;
    const now = Date.now(), { decks, progress } = getState();
    const entries = pickEntries(sourceOf(deckId, 'exam', query, now), progress, Math.max(0, Number(query.get('n')) || 0), now);
    const pool = decks.find((d) => d.id === deckId)!.cards.filter(isUsable);
    const items = buildItems('exam', entries, () => pool).filter((x) => x.type === 'choice');
    const secs = Math.max(0, Number(query.get('s')) || 0);
    return { items, picks: items.map((): number[] => []), at: 0, left: secs ? secs * 1000 * items.length : null, elapsed: 0 };
  });
  const { items } = start;
  const [picks, setPicks] = useState(start.picks);
  const [at, setAt] = useState(start.at);
  const [time, setTime] = useState({ left: start.left, elapsed: start.elapsed });
  const [asking, setAsking] = useState(false);
  const [over, setOver] = useState(items.length === 0);
  const opts = useRef<(HTMLButtonElement | null)[]>([]);

  const item = items[at];
  const many = !!item && isExam(item.entry.card);
  const answered = picks.filter((p) => p.length).length;

  const submit = () => {
    setAsking(false);
    setOver(true);
    // Câu bỏ trống tính là sai khi chấm điểm, nhưng không ghi vào tiến độ vì có thể chưa kịp đọc.
    recordAnswers(items.flatMap((x, i) => (picks[i].length ? [[x.entry.card.id, isRight(x, picks[i])] as [string, boolean]] : [])));
    clearSession(deckId);
    scrollTo(0, 0);
  };

  // Đồng hồ đo bằng giờ thật, vì tab ẩn làm setInterval chạy chậm lại.
  useEffect(() => {
    if (over) return;
    let last = Date.now();
    const t = setInterval(() => {
      const now = Date.now(), gone = isPaused() ? 0 : now - last;
      last = now;
      setTime((v) => ({ left: v.left === null ? null : Math.max(0, v.left - gone), elapsed: v.elapsed + gone }));
    }, 500);
    return () => clearInterval(t);
  }, [over]);
  useEffect(() => { if (!over && time.left === 0) submit(); }); // hết giờ thì tự nộp

  // Lưu bài sau mỗi lần chọn và cứ 5 giây một lần, để tải lại trang không mất bài.
  const beat = Math.floor(time.elapsed / 5000);
  useEffect(() => {
    if (over || (!answered && !beat)) return;
    saveSession(deckId, { kind: 'exam', mode: 'exam', hash, stamp: stampOf(deckId, getState().decks), done: answered, total: items.length, items, picks, at, ...time });
  }, [picks, at, beat, over]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (i: number) => {
    if (over || !item || i >= item.options.length) return;
    if (!picks[at].includes(i)) fx.choose(opts.current[i]!);
    setPicks((all) => all.with(at, all[at].includes(i) ? all[at].filter((x) => x !== i) : many ? [...all[at], i] : [i]));
  };
  const move = (to: number) => { if (to >= 0 && to < items.length) { setAt(to); scrollTo(0, 0); } };
  useKeys((e) => {
    if (over) return;
    if (/^[1-9]$/.test(e.key)) pick(+e.key - 1);
    else if (e.key === 'ArrowLeft') move(at - 1);
    else if (e.key === 'ArrowRight') move(at + 1);
  });

  if (!items.length) return <NoCards home={`/deck/${deckId}`} />;
  if (over) return <ExamResults items={items} picks={picks} ms={time.elapsed} timeUp={time.left === 0} deckId={deckId} />;

  const blank = items.length - answered;
  return (
    <div className="study">
      <header className="study-top">
        <Btn size="small" onClick={() => go(`/deck/${deckId}`)}>Thoát</Btn>
        <div className="meter" role="progressbar" aria-label="Số câu đã làm" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={answered}><i style={{ width: `${(answered / items.length) * 100}%` }} /></div>
        <span className={`count ${time.left !== null && time.left < 60_000 ? 'low' : ''}`} role="timer" aria-label={time.left === null ? 'Thời gian đã làm' : 'Thời gian còn lại'}>{clock(time.left ?? time.elapsed)}</span>
        <Star id={item.entry.card.id} />
        <SoundToggle />
      </header>
      <main className="stage exam-stage">
        <div className="stage-in" key={at}>
          <p className="ask">Câu {at + 1} trên {items.length}{many && '. Chọn tất cả đáp án đúng'}</p>
          <Prompt>{item.prompt}</Prompt>
          <div className="options many">
            {item.options.map((text, i) => (
              <button key={i} ref={(el) => { opts.current[i] = el; }} aria-pressed={picks[at].includes(i)} onClick={() => pick(i)}
                className={`option ${picks[at].includes(i) ? 'on' : ''} ${text.length > 60 ? 'long' : ''}`}><kbd>{i + 1}</kbd><span>{text}</span></button>
            ))}
          </div>
        </div>
        <div className="exam-nav">
          <Btn disabled={at === 0} onClick={() => move(at - 1)}>Câu trước</Btn>
          {at < items.length - 1 ? <Btn tone="pri" onClick={() => move(at + 1)}>Câu sau</Btn> : <Btn tone="pri" onClick={() => setAsking(true)}>Nộp bài</Btn>}
        </div>
        <nav className="sheet" aria-label="Phiếu trả lời">
          {items.map((x, i) => (
            <button key={x.entry.card.id} className={picks[i].length ? 'filled' : ''} aria-current={i === at ? 'step' : undefined}
              aria-label={`Câu ${i + 1}, ${picks[i].length ? 'đã làm' : 'chưa làm'}`} onClick={() => move(i)}>{i + 1}</button>
          ))}
        </nav>
        {at < items.length - 1 && <div className="exam-nav"><Btn onClick={() => setAsking(true)}>Nộp bài</Btn></div>}
      </main>
      {asking && <Confirm title="Nộp bài?" body={blank ? `Còn ${blank} câu chưa làm. Câu bỏ trống tính là sai.` : `Bạn đã làm đủ ${items.length} câu.`} yes="Nộp bài" no="Làm tiếp"
        onClose={(ok) => { if (ok) submit(); else setAsking(false); }} />}
    </div>
  );
}

function ExamResults({ items, picks, ms, timeUp, deckId }: { items: ChoiceItem[]; picks: number[][]; ms: number; timeUp: boolean; deckId: string }) {
  const marks = items.map((x, i) => isRight(x, picks[i]));
  const right = marks.filter(Boolean).length, score = right / items.length;
  const wrong = items.map((item, i) => ({ item, i })).filter(({ i }) => !marks[i]);
  const topics = [...new Set(items.map((x) => topicOf(x.entry.card)).filter(Boolean))].map((name) => {
    const own = marks.filter((_, i) => topicOf(items[i].entry.card) === name);
    return { name, right: own.filter(Boolean).length, total: own.length };
  }).sort((a, b) => a.right / a.total - b.right / b.total);
  const again = wrong.some(({ i }) => picks[i].length);
  const title = useRef<HTMLHeadingElement>(null);
  const secs = Math.max(1, Math.round(ms / 1000));
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    const t = setTimeout(() => title.current && fx.finale(title.current, score), 250);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <main className="page results">
      <h1 ref={title} tabIndex={-1}><b>{(score * 10).toLocaleString('vi', { maximumFractionDigits: 1 })}</b> điểm</h1>
      <p>{timeUp && 'Hết giờ, bài đã tự nộp. '}Đúng {right} trên {items.length} câu, trong {secs >= 60 ? `${Math.floor(secs / 60)} phút ${secs % 60} giây` : `${secs} giây`}</p>
      <ScoreBar value={score} />
      <div className="btns">
        {again ? <BigButton onClick={() => { clearSession(deckId); go(`/study/${deckId}/choice?n=0&f=again`); }}>Học thẻ cần học lại</BigButton> : null}
        <Btn onClick={() => go(`/deck/${deckId}`)}>Xong</Btn>
      </div>
      {topics.length > 1 && (
        <section>
          <h2>Theo chủ đề</h2>
          <ul className="topics">{topics.map((t) => (
            <li key={t.name}><b>{t.name}</b><span className="meter" aria-hidden="true"><i style={{ width: `${(t.right / t.total) * 100}%` }} /></span><span>{t.right}/{t.total}</span></li>
          ))}</ul>
        </section>
      )}
      {wrong.length > 0 && (
        <section>
          <h2>{wrong.length} câu chưa đúng</h2>
          <ol className="review">
            {wrong.map(({ item, i }) => (
              <li key={item.entry.card.id}>
                <div className="review-head"><b>{i + 1}. {item.prompt}</b><Star id={item.entry.card.id} /></div>
                {!picks[i].length && <p className="hint">Bỏ trống</p>}
                <ul>{item.options.map((o, k) => {
                  const good = item.answers.includes(k), mine = picks[i].includes(k);
                  return <li key={k} className={good ? 'good' : mine ? 'bad' : ''}>{o}{(good || mine) && <em>{good ? (mine ? 'Đúng, bạn đã chọn' : 'Đáp án đúng') : 'Bạn chọn sai'}</em>}</li>;
                })}</ul>
              </li>
            ))}
          </ol>
        </section>
      )}
    </main>
  );
}
