import { clearSession, createDeck, useStore } from '../lib/store';
import { isUsable } from '../lib/engine';
import { accuracy, deckStats } from '../lib/srs';
import { go } from '../lib/router';
import { DeleteDeck } from '../lib/DeleteDeck';
import { savedSession } from '../lib/session';
import { BigButton, Btn } from '../lib/sk';
import { MasteryBar } from '../lib/ui';

export function Home() {
  const { decks, progress, streak } = useStore();
  const now = Date.now();
  const rows = decks.map((deck) => ({ deck, stats: deckStats(deck.cards.filter(isUsable), progress, now) }));
  const due = rows.reduce((n, r) => n + r.stats.due, 0);
  const known = rows.reduce((n, r) => n + r.stats.known, 0), total = rows.reduce((n, r) => n + r.stats.total, 0);
  const rate = accuracy(decks.flatMap((d) => d.cards), progress);
  const started = rate !== null;

  return (
    <main className="page">
      <section className="today">
        <div>
          <h1>{due ? <><b>{due}</b> thẻ cần ôn hôm nay</> : started ? 'Hôm nay ôn xong rồi' : 'Chọn một bộ thẻ để bắt đầu'}</h1>
          <p>{due ? 'Ôn đúng lúc sắp quên thì nhớ lâu nhất.' : started ? 'Học thêm thẻ mới, hoặc quay lại vào ngày mai.' : 'Thẻ bạn học xong sẽ tự hẹn ngày ôn lại ở đây.'}</p>
        </div>
        {due > 0 && <BigButton onClick={() => { clearSession('all'); go('/study/all/mix?n=20'); }}>Ôn {Math.min(due, 20)} thẻ</BigButton>}
      </section>

      {rate !== null && (
        <dl className="stats">
          <div><dt>Đã thuộc</dt><dd>{known}<small>/{total} thẻ</small></dd></div>
          <div><dt>Trả lời đúng</dt><dd>{Math.round(rate * 100)}%</dd></div>
          <div><dt>Chuỗi đúng dài nhất</dt><dd>{streak.best}<small> câu</small></dd></div>
        </dl>
      )}

      <div className="row-head">
        <h2>Bộ thẻ</h2>
        <Btn onClick={() => go(`/deck/${createDeck()}/edit`)}>Tạo bộ thẻ</Btn>
      </div>

      {rows.length === 0 && <p className="empty">Chưa có bộ thẻ nào. Tạo bộ đầu tiên, rồi dán danh sách từ của bạn vào.</p>}
      <ul className="decks">
        {rows.map(({ deck, stats }) => (
          <li key={deck.id}>
            <a className="deck" href={`#/deck/${deck.id}`}>
              <h3>{deck.name || 'Chưa đặt tên'}</h3>
              <MasteryBar {...stats} />
              <p>{stats.total} thẻ, {stats.known} đã thuộc{savedSession(deck.id) && ', đang học dở'}{stats.due > 0 && <span className="due">{stats.due} cần ôn</span>}</p>
            </a>
            <DeleteDeck deck={deck} label="Xóa" small />
          </li>
        ))}
      </ul>
    </main>
  );
}
