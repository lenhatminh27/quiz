import { memo, useMemo, useRef, useState } from 'react';
import type { Card, Deck } from '../types';
import { updateDeck } from '../lib/store';
import { download, newCard, parseImport, sameKey, splitAlts, splitLines, toCsv, toJson, type ParseResult } from '../lib/io';
import { isUsable, parseCloze } from '../lib/engine';
import { go } from '../lib/router';
import { DeleteDeck } from '../lib/DeleteDeck';
import { normalize, stripAccents } from '../lib/text';
import { topicOf } from '../lib/session';
import { Btn, Check, FileDrop, Tabs, TextArea, TextField, toast } from '../lib/sk';

type Patch = (id: string, change: Partial<Card>) => void;

const CardRow = memo(function CardRow({ card, n, onPatch, onRemove, onEnter }: { card: Card; n: number; onPatch: Patch; onRemove: (id: string) => void; onEnter: (id: string) => void }) {
  const [alts, setAlts] = useState(card.alts.join('; '));
  const [wrong, setWrong] = useState((card.wrong ?? []).join('\n'));
  const [also, setAlso] = useState((card.also ?? []).join('\n'));
  const [wide] = useState(Math.max(card.term.length, card.def.length) > 24);
  const [more, setMore] = useState(false);
  // Câu dài thu gọn sẵn, để bộ nhiều câu không thành trang dài vô tận.
  const [open, setOpen] = useState(!wide);
  const badCloze = card.cloze.trim() !== '' && !parseCloze(card.cloze);
  const Field = wide ? TextArea : TextField;
  if (!open) return (
    <li className="card-row shut">
      <span className="num">{n}</span>
      <div className="card-sum"><b>{card.term}</b><p>{card.def}</p></div>
      <div className="card-acts">
        <Btn size="small" expanded={false} onClick={() => setOpen(true)}>Sửa<span className="sr"> thẻ {n}</span></Btn>
        <Btn size="small" onClick={() => onRemove(card.id)}>Xóa<span className="sr"> thẻ {n}</span></Btn>
      </div>
    </li>
  );
  return (
    <li className={wide ? 'card-row wide' : 'card-row'}>
      <span className="num">{n}</span>
      <Field {...(wide && { grow: true })} label="Thuật ngữ" name={card.id} value={card.term} onChange={(term) => onPatch(card.id, { term })} />
      <Field {...(wide && { grow: true })} label="Định nghĩa" value={card.def} onChange={(def) => onPatch(card.id, { def })} onEnter={() => onEnter(card.id)} />
      <div className="card-acts">
        {wide && <Btn size="small" expanded onClick={() => setOpen(false)}>Đóng<span className="sr"> thẻ {n}</span></Btn>}
        <Btn size="small" expanded={more} onClick={() => setMore(!more)}>{more ? 'Thu gọn' : 'Tùy chọn'}<span className="sr"> cho thẻ {n}</span></Btn>
        <Btn size="small" onClick={() => onRemove(card.id)}>Xóa<span className="sr"> thẻ {n}</span></Btn>
      </div>
      {more && <div className="card-more">
        <TextField label="Chủ đề" value={card.topic ?? ''} placeholder="Ví dụ: Gan" onChange={(topic) => onPatch(card.id, { topic })} />
        <TextArea label="Phương án sai của câu này, mỗi dòng một câu" value={wrong} onChange={(v) => { setWrong(v); onPatch(card.id, { wrong: splitLines(v) }); }} placeholder="Để trống thì lấy từ thẻ khác trong bộ" />
        <TextArea label="Các ý đúng khác của câu này, mỗi dòng một câu" value={also} onChange={(v) => { setAlso(v); onPatch(card.id, { also: splitLines(v) }); }} placeholder="" />
        <TextField label="Cách viết khác cũng đúng, cách nhau bằng dấu chấm phẩy" value={alts} placeholder="みず; mizu" onChange={(v) => { setAlts(v); onPatch(card.id, { alts: splitAlts(v) }); }} />
        <TextField label="Câu có chỗ trống" className={badCloze ? 'bad' : ''} value={card.cloze} placeholder="Thủ đô của Pháp là {{Paris}}." onChange={(cloze) => onPatch(card.id, { cloze })} />
        <p className={badCloze ? 'hint bad' : 'hint'}>{badCloze ? 'Chưa có chỗ trống. ' : ''}Đặt phần cần điền trong hai ngoặc nhọn. Nhiều đáp án thì ngăn bằng dấu gạch đứng, như {'{{Tokyo|Tōkyō}}'}.</p>
      </div>}
    </li>
  );
});

const flat = (s: string) => stripAccents(normalize(s));
const textOf = (c: Card) => flat([c.term, c.def, ...c.alts, ...(c.also ?? []), ...(c.wrong ?? []), topicOf(c)].join(' '));

function CardsTab({ deck }: { deck: Deck }) {
  const [find, setFind] = useState('');
  const [removed, setRemoved] = useState<{ card: Card; at: number } | null>(null);
  const latest = useRef(deck);
  latest.current = deck;

  const fns = useMemo(() => {
    const id = deck.id;
    const focus = (cid: string) => requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-field="${cid}"]`)?.focus());
    const add = () => { setFind(''); const c = newCard(); updateDeck(id, (d) => ({ cards: [...d.cards, c] })); focus(c.id); };
    return {
      add,
      patch: ((cid, change) => updateDeck(id, (d) => ({ cards: d.cards.map((c) => (c.id === cid ? { ...c, ...change } : c)) }))) as Patch,
      remove: (cid: string) => {
        const at = latest.current.cards.findIndex((c) => c.id === cid);
        setRemoved({ card: latest.current.cards[at], at });
        updateDeck(id, (d) => ({ cards: d.cards.filter((c) => c.id !== cid) }));
      },
      enter: (cid: string) => {
        const list = latest.current.cards, i = list.findIndex((c) => c.id === cid);
        if (i === list.length - 1) add(); else focus(list[i + 1].id);
      },
    };
  }, [deck.id]);

  const undo = () => {
    if (!removed) return;
    updateDeck(deck.id, (d) => ({ cards: d.cards.toSpliced(removed.at, 0, removed.card) }));
    setRemoved(null);
  };

  const want = flat(find);
  const shown = deck.cards.map((c, i) => ({ c, i })).filter(({ c }) => !want || textOf(c).includes(want));
  return (
    <>
      {deck.cards.length > 8 && <TextField className="find" label="Tìm thẻ" value={find} onChange={setFind} placeholder="Gõ không dấu cũng được" />}
      {want && <p className="hint" role="status">{shown.length ? `${shown.length} thẻ khớp` : 'Không có thẻ nào khớp'}</p>}
      <ol className="card-list">
        {shown.map(({ c, i }) => <CardRow key={c.id} card={c} n={i + 1} onPatch={fns.patch} onRemove={fns.remove} onEnter={fns.enter} />)}
      </ol>
      {removed && <p className="undo" role="status">Đã xóa thẻ “{removed.card.term || 'trống'}”. <Btn size="small" onClick={undo}>Hoàn tác</Btn></p>}
      <Btn onClick={fns.add}>Thêm thẻ</Btn>
    </>
  );
}

function ImportTab({ deck, onDone }: { deck: Deck; onDone: () => void }) {
  const [text, setText] = useState('');
  const { result, error } = useMemo((): { result: ParseResult; error: string } => {
    try { return { result: parseImport(text), error: '' }; }
    catch (e) { return { result: { cards: [], skipped: 0 }, error: (e as Error).message }; }
  }, [text]);

  const [skipSame, setSkipSame] = useState(true);
  const have = useMemo(() => new Set(deck.cards.map(sameKey)), [deck.cards]);
  const fresh = result.cards.filter((c) => !have.has(sameKey(c)));
  const same = result.cards.length - fresh.length;
  const adding = skipSame ? fresh : result.cards;

  const commit = () => {
    updateDeck(deck.id, (d) => ({ name: d.name || result.name || '', cards: [...d.cards.filter((c) => c.term || c.def), ...adding] }));
    toast(`Đã thêm ${adding.length} thẻ`);
    onDone();
  };

  return (
    <div className="stack">
      <div className="import">
        <TextArea label="Dán danh sách, mỗi dòng một thẻ" value={text} onChange={setText} placeholder={'sea - biển\nmountain - núi'} />
        <FileDrop label="Thả tệp CSV, TXT, JSON" accept=".csv,.txt,.tsv,.json" onFile={async (f) => setText(await f.text())} />
      </div>
      <p className="hint">Dán thẳng hai cột từ Excel hoặc Google Sheets cũng được. Cột 3 là cách viết khác, cột 4 là câu có chỗ trống, cột 5 là các phương án sai, cột 6 là các ý đúng khác, cột 7 là chủ đề.</p>
      {error && <p className="hint bad" role="alert">{error}</p>}
      {result.cards.length > 0 && (
        <ul className="preview" aria-label="Xem trước">
          {result.cards.slice(0, 4).map((c) => <li key={c.id}><b>{c.term}</b><span>{c.def}</span></li>)}
        </ul>
      )}
      {result.skipped > 0 && <p className="hint bad">{result.skipped} dòng thiếu thuật ngữ hoặc định nghĩa nên sẽ bị bỏ qua.</p>}
      {same > 0 && <Check checked={skipSame} onChange={setSkipSame}>Bỏ qua {same} thẻ đã có trong bộ</Check>}
      <Btn tone="pri" disabled={!adding.length} onClick={commit}>{adding.length ? `Thêm ${adding.length} thẻ` : 'Thêm thẻ'}</Btn>
    </div>
  );
}

function ExportTab({ deck }: { deck: Deck }) {
  const file = (deck.name || 'bo-the').replace(/[\\/:*?"<>|]/g, '-');
  return (
    <div className="stack">
      <p>Tải bộ thẻ về để sao lưu hoặc gửi cho bạn bè. Người nhận nhập lại ở thẻ Nhập. Tiến độ học không nằm trong tệp này.</p>
      <div className="btns">
        <Btn onClick={() => download(`${file}.csv`, toCsv(deck), 'text/csv')}>Tải CSV, mở được bằng Excel</Btn>
        <Btn onClick={() => download(`${file}.json`, toJson(deck), 'application/json')}>Tải JSON</Btn>
      </div>
    </div>
  );
}

export function Editor({ deck }: { deck: Deck }) {
  const [tab, setTab] = useState('cards');
  const ready = deck.cards.filter(isUsable).length;
  return (
    <main className="page">
      <a className="back" href={`#/deck/${deck.id}`}>Về trang học</a>
      <TextField className="deck-name" label="Tên bộ thẻ" value={deck.name} placeholder="Ví dụ: Từ vựng bài 3" onChange={(name) => updateDeck(deck.id, () => ({ name }))} />
      <div className="row-head">
        <Tabs label="Phần chỉnh sửa" value={tab} onChange={setTab} options={[['cards', 'Thẻ'], ['import', 'Nhập'], ['export', 'Xuất']]} />
        <p className="hint">{ready} thẻ dùng được. Mọi thay đổi tự lưu.</p>
      </div>
      {tab === 'cards' ? <CardsTab deck={deck} /> : tab === 'import' ? <ImportTab deck={deck} onDone={() => setTab('cards')} /> : <ExportTab deck={deck} />}

      <footer className="editor-foot">
        <Btn tone="pri" onClick={() => go(`/deck/${deck.id}`)}>Xong</Btn>
        <DeleteDeck deck={deck} label="Xóa cả bộ thẻ" />
      </footer>
    </main>
  );
}
