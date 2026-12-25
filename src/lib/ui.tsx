import { useEffect, useRef } from 'react';
import { mountBehind } from './fx';
import { Btn } from './sk';
import { preview } from './sfx';
import { isUsable } from './engine';
import { go } from './router';
import { deckStats } from './srs';
import { clearSession, setSettings, toggleStar, useStore } from './store';

/** Đặt phía sau nội dung bài học để hứng các vụ nổ. */
export function FxBehind() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => mountBehind(ref.current!), []);
  return <div className="fx-behind" ref={ref} aria-hidden="true" />;
}

/** Nút đánh dấu sao cho một thẻ, để lọc ra học riêng. */
export function Star({ id }: { id: string }) {
  const on = !!useStore().stars[id];
  return (
    <span className={`star ${on ? 'on' : ''}`}><Btn size="small" onClick={() => toggleStar(id)}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.2 1.2-6.5L2.5 9.5l6.6-.9z" /></svg>
      <span className="sr">{on ? 'Bỏ dấu sao' : 'Đánh dấu sao'}</span>
    </Btn></span>
  );
}

/** Bật tắt âm thanh, có ở đầu trang và trong lúc học. */
export function SoundToggle() {
  const on = useStore().settings.sound;
  return (
    <span className={`sound ${on ? 'on' : ''}`}><Btn size="small" onClick={() => { setSettings({ sound: !on }); if (!on) preview(); }}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path className="cone" d="M3.5 9.2h3.8L12.5 5v14l-5.2-4.2H3.5z" />
        {on ? <path d="M16 9a4.2 4.2 0 0 1 0 6M18.6 6.4a8 8 0 0 1 0 11.2" /> : <path d="M16.2 9.4l5.2 5.2M21.4 9.4l-5.2 5.2" />}
      </svg>
      <span className="sr">{on ? 'Tắt âm thanh' : 'Bật âm thanh'}</span>
    </Btn></span>
  );
}

/** Đổi giữa nền sáng và nền tối. */
export function ThemeToggle() {
  const dark = useStore().settings.theme === 'dark';
  return (
    <span className="sound"><Btn size="small" onClick={() => setSettings({ theme: dark ? 'light' : 'dark' })}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        {dark ? <><circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3L7 7M17 17l1.7 1.7M5.3 18.7L7 17M17 7l1.7-1.7" /></> : <path d="M20 14.2A8.4 8.4 0 0 1 9.8 4a8.4 8.4 0 1 0 10.2 10.2z" />}
      </svg>
      <span className="sr">{dark ? 'Chuyển sang nền sáng' : 'Chuyển sang nền tối'}</span>
    </Btn></span>
  );
}

/** Ôn ngay mọi câu lần gần nhất trả lời sai, gom từ tất cả các bộ. Không có câu sai thì không hiện. */
export function WrongButton() {
  const { decks, progress } = useStore();
  const n = decks.reduce((sum, d) => sum + deckStats(d.cards.filter(isUsable), progress, 0).learning, 0);
  if (!n) return null;
  return <span className="wrong"><Btn size="small" onClick={() => { clearSession('all'); go('/study/all/mix?n=0&f=again'); }}>Câu sai <b className="badge">{n}</b></Btn></span>;
}

export function MasteryBar({ total, learning, known }: { total: number; learning: number; known: number }) {
  const pct = (n: number) => `${total ? (n / total) * 100 : 0}%`;
  return (
    <div className="meter" role="img" aria-label={`${known} đã thuộc, ${learning} cần học lại, ${total - known - learning} chưa học`}>
      <i style={{ width: pct(known) }} /><i className="learning" style={{ width: pct(learning) }} />
    </div>
  );
}
