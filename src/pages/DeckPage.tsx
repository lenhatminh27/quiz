import { useState } from 'react';
import type { Deck, Mode, Pick } from '../types';
import { canFill, isUsable, MIN_CARDS } from '../lib/engine';
import { deckStats } from '../lib/srs';
import { matches, MODE_NAME, savedSession, topicOf, topicsOf } from '../lib/session';
import { clearSession, setSettings, useStore } from '../lib/store';
import { go } from '../lib/router';
import * as fx from '../lib/fx';
import { ResetProgress } from '../lib/ResetProgress';
import { DeleteDeck } from '../lib/DeleteDeck';
import { BigButton, Btn, Check, Select } from '../lib/sk';
import { MasteryBar } from '../lib/ui';

const MODES: [Mode, string][] = [
  ['mix', 'Mỗi câu một kiểu, kết bằng một vòng ghép cặp'],
  ['flash', 'Lật thẻ, vuốt phải nếu đã thuộc'],
  ['choice', 'Chọn đáp án đúng, có câu nhiều ý đúng'],
  ['tf', 'Phán đoán nhanh từng cặp'],
  ['match', 'Nối hai nửa của từng thẻ'],
  ['fill', 'Tự gõ đáp án'],
  ['exam', 'Trắc nghiệm tính giờ, nộp bài rồi mới biết điểm và đáp án'],
];
const PICKS: [Pick, string][] = [['all', 'Tất cả'], ['again', 'Cần học lại'], ['new', 'Chưa học'], ['star', 'Có dấu sao']];

export function DeckPage({ deck }: { deck: Deck }) {
  const { progress, settings, stars } = useStore();
  const [mode, setMode] = useState<Mode>('mix');
  const [count, setCount] = useState(0); // 0 = tất cả
  const [pick, setPick] = useState<Pick>('all');
  const [topic, setTopic] = useState('');
  const [secs, setSecs] = useState(60); // mỗi câu thi thử; 0 = không giới hạn
  const [timer, setTimer] = useState(false);
  const [reversed, setReversed] = useState(false);
  const cards = deck.cards.filter(isUsable);
  const stats = deckStats(cards, progress, Date.now());
  const topics = topicsOf(cards);
  const inMode = mode === 'fill' ? cards.filter(canFill) : cards;
  const inTopic = topics.includes(topic) ? inMode.filter((c) => topicOf(c) === topic) : inMode;
  const usable = inTopic.filter((c) => matches(c, pick, progress, stars)).length;
  const enough = inMode.length >= MIN_CARDS[mode];
  const saved = savedSession(deck.id);
  const picked = count ? Math.min(count, usable) : usable;

  /** Có only thì học hết chủ đề đó, bỏ qua các bộ lọc bên dưới. */
  const start = (only?: string) => {
    const q = new URLSearchParams({ n: only ? '0' : String(count) });
    if (!only && pick !== 'all') q.set('f', pick);
    if (only || topics.includes(topic)) q.set('c', only || topic);
    if (mode === 'exam' && secs) q.set('s', String(secs));
    if (mode === 'tf' && timer) q.set('t', '1');
    if (mode === 'flash' && reversed) q.set('r', '1');
    clearSession(deck.id);
    go(`/study/${deck.id}/${mode}?${q}`);
  };

  return (
    <main className="page">
      <a className="back" href="#/">Tất cả bộ thẻ</a>
      <div className="row-head">
        <h1>{deck.name || 'Chưa đặt tên'}</h1>
        <div className="btns"><Btn onClick={() => go(`/deck/${deck.id}/edit`)}>Sửa bộ thẻ</Btn><DeleteDeck deck={deck} /></div>
      </div>
      <MasteryBar {...stats} />
      <div className="row-head">
        <p className="legend"><span className="k">{stats.known} đã thuộc</span><span className="l">{stats.learning} cần học lại</span><span className="f">{stats.fresh} chưa học</span></p>
        {stats.fresh < stats.total && <ResetProgress deck={deck} />}
      </div>

      {saved && (
        <section className="resume" aria-label="Lượt đang học dở">
          <div><b>Đang học dở</b><p>{MODE_NAME[saved.mode]}, xong {saved.done} trên {saved.total} {saved.mode === 'exam' ? 'câu' : 'thẻ'}. Bắt đầu lượt mới thì lượt này bị bỏ.</p></div>
          <Btn tone="pri" onClick={() => go(saved.hash.slice(1))}>Học tiếp</Btn>
        </section>
      )}

      <fieldset className="modes">
        <legend>Học kiểu nào?</legend>
        {MODES.map(([m, desc]) => (
          <label key={m} className={m === 'exam' ? 'mode whole' : 'mode'}>
            <input type="radio" name="mode" checked={mode === m} onChange={(e) => { setMode(m); fx.choose(e.currentTarget.parentElement!); }} />
            <b>{MODE_NAME[m]}</b><span>{desc}</span>
          </label>
        ))}
      </fieldset>

      {topics.length > 1 && (
        <section className="by-topic">
          <h2>Tiến độ theo chủ đề</h2>
          <p className="hint">Bấm “Học” để học hết một chủ đề bằng kiểu đang chọn: {MODE_NAME[mode]}.</p>
          <ul>{topics.map((t) => {
            const own = cards.filter((c) => topicOf(c) === t), s = deckStats(own, progress, 0);
            return (
              <li key={t}>
                <b>{t}</b><MasteryBar {...s} /><span>{Math.round((s.known / s.total) * 100)}%</span>
                <Btn size="small" disabled={!enough || !inMode.some((c) => topicOf(c) === t)} onClick={() => start(t)}>Học<span className="sr"> chủ đề {t}</span></Btn>
              </li>
            );
          })}</ul>
        </section>
      )}

      <div className="opts">
        {topics.length > 0 && <Select key={`c${mode}${topics.join()}${inMode.length}`} label="Chủ đề" value={topic} onChange={setTopic}
          options={[['', `Tất cả (${inMode.length})`], ...topics.map((t): [string, string] => [t, `${t} (${inMode.filter((c) => topicOf(c) === t).length})`])]} />}
        <Select key={`f${PICKS.map(([p]) => inTopic.filter((c) => matches(c, p, progress, stars)).length)}`} label="Loại thẻ" value={pick} onChange={(v) => setPick(v as Pick)}
          options={PICKS.map(([p, name]) => [p, `${name} (${inTopic.filter((c) => matches(c, p, progress, stars)).length})`])} />
        <Select key={usable} label="Số thẻ" value={String(count)} onChange={(v) => setCount(+v)}
          options={[['10', '10'], ['20', '20'], ['0', `Tất cả (${usable})`]]} />
        {mode === 'exam' && <Select label="Thời gian" value={String(secs)} onChange={(v) => setSecs(+v)}
          options={[['30', '30 giây mỗi câu'], ['60', '1 phút mỗi câu'], ['90', '1 phút rưỡi mỗi câu'], ['0', 'Không giới hạn']]} />}
        {mode === 'tf' && <Check checked={timer} onChange={setTimer}>Giới hạn 8 giây mỗi câu</Check>}
        {mode === 'flash' && <Check checked={reversed} onChange={setReversed}>Hiện định nghĩa trước</Check>}
        {(mode === 'fill' || mode === 'mix') && <Check checked={settings.looseAccents} onChange={(looseAccents) => setSettings({ looseAccents })}>Gõ thiếu dấu vẫn tính đúng</Check>}
      </div>

      <div className="start">
        <BigButton onClick={() => start()} disabled={!enough || !usable}>{mode === 'exam' ? 'Bắt đầu thi' : 'Bắt đầu học'}</BigButton>
        {enough && !usable && <p>Không có thẻ nào khớp với lựa chọn ở trên.</p>}
        {mode === 'exam' && enough && usable > 0 && <p>{picked} câu{secs > 0 && `, làm trong ${(picked * secs / 60).toLocaleString('vi', { maximumFractionDigits: 1 })} phút`}</p>}
        {!enough && <p>Kiểu học này cần ít nhất {MIN_CARDS[mode]} thẻ có đủ hai mặt. <a href={`#/deck/${deck.id}/edit`}>Thêm thẻ</a></p>}
      </div>
    </main>
  );
}
