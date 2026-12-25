import { useEffect, useLayoutEffect } from 'react';
import type { FxLevel, Mode } from './types';
import { setSettings, useStore } from './lib/store';
import { go, parseHash, useHash } from './lib/router';
import { Btn, Select, Toaster } from './lib/sk';
import { SoundToggle, ThemeToggle, WrongButton } from './lib/ui';
import { MIN_CARDS } from './lib/engine';
import { Home } from './pages/Home';
import { DeckPage } from './pages/DeckPage';
import { Editor } from './pages/Editor';
import { Study } from './pages/Study';
import { Exam } from './pages/Exam';

export function App() {
  const { ready, saveFailed, decks, settings } = useStore();
  const hash = useHash();
  const { parts, query } = parseHash(hash);
  const [page, id, sub] = parts;

  useEffect(() => { document.documentElement.dataset.fx = settings.fx; }, [settings.fx]);
  // Chép sang localStorage để index.html tô đúng nền ngay từ đầu, không chớp trắng.
  useLayoutEffect(() => {
    if (!ready) return;
    document.documentElement.dataset.theme = settings.theme;
    document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!.content = settings.theme === 'dark' ? '#12102b' : '#1d1a4a';
    try { localStorage.setItem('theme', settings.theme); } catch { /* trình duyệt chặn thì thôi */ }
  }, [ready, settings.theme]);
  useEffect(() => { scrollTo(0, 0); }, [hash]);

  if (!ready) return null;
  const deck = decks.find((d) => d.id === id);
  const studying = page === 'study' && (id === 'all' || deck) && sub in MIN_CARDS && (sub !== 'exam' || deck);

  return (
    <>
      {!studying && (
        <header className="top">
          <a className="brand" href="#/">Ôn thi Y Di Bi Teo</a>
          <WrongButton />
          <div className="tools">
          <SoundToggle />
          <ThemeToggle />
          <Select label="Hiệu ứng" value={settings.fx} onChange={(v) => setSettings({ fx: v as FxLevel })}
            options={[['full', 'Đầy đủ'], ['lite', 'Nhẹ'], ['off', 'Tắt']]} />
          </div>
        </header>
      )}
      {saveFailed && <p className="banner" role="alert">Trình duyệt không cho lưu dữ liệu. Bạn vẫn học được, nhưng thay đổi sẽ mất khi đóng trang.</p>}
      {studying ? (sub === 'exam' ? <Exam key={hash} deckId={id} query={query} hash={hash} /> : <Study key={hash} deckId={id} mode={sub as Mode} query={query} hash={hash} />)
        : page === 'deck' && deck ? (sub === 'edit' ? <Editor key={id} deck={deck} /> : <DeckPage key={id} deck={deck} />)
        : !page ? <Home />
        : <main className="page"><h1>Không tìm thấy bộ thẻ này</h1><p>Có thể bộ thẻ đã bị xóa.</p><div className="btns"><Btn onClick={() => go('/')}>Về trang chủ</Btn></div></main>}
      <Toaster />
    </>
  );
}
