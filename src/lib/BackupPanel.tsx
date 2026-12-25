import { useState } from 'react';
import { download, parseBackup, toBackup, type Backup } from './io';
import { Btn, Confirm, FileDrop, toast } from './sk';
import { getState, restoreBackup } from './store';

/** Tải toàn bộ dữ liệu về máy, hoặc đưa nó sang trình duyệt khác. */
export function BackupPanel() {
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<Backup | null>(null);
  const [error, setError] = useState('');
  const save = () => {
    const d = new Date(), two = (n: number) => String(n).padStart(2, '0');
    download(`on-thi-sao-luu-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.json`, toBackup(getState()), 'application/json');
  };
  const read = async (f: File) => {
    try { setFound(parseBackup(await f.text())); setError(''); } catch (e) { setError((e as Error).message); }
  };
  return (
    <section className="stack backup">
      <h2>Sao lưu</h2>
      <p>Dữ liệu chỉ nằm trong trình duyệt này. Tệp sao lưu gồm mọi bộ thẻ, tiến độ học và dấu sao.</p>
      <div className="btns">
        <Btn onClick={save}>Tải bản sao lưu</Btn>
        <Btn expanded={open} onClick={() => setOpen(!open)}>Khôi phục từ tệp</Btn>
      </div>
      {open && <FileDrop label="Thả tệp sao lưu" accept=".json" onFile={read} />}
      {error && <p className="hint bad" role="alert">{error}</p>}
      {found && <Confirm title="Khôi phục bản sao lưu?" yes="Khôi phục" no="Thôi"
        body={`Tệp có ${found.decks.length} bộ thẻ và tiến độ của ${Object.keys(found.progress).length} thẻ. Bộ trùng với bộ đang có sẽ được thay bằng bản trong tệp.`}
        onClose={(ok) => { if (ok) { restoreBackup(found); setOpen(false); toast('Đã khôi phục'); } setFound(null); }} />}
    </section>
  );
}
