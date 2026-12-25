import { useEffect, useRef, useState } from 'react';
import * as fx from './fx';
import { setPaused } from './pause';
import { Btn } from './sk';

// Ảnh không nằm trong kho mã. Thiếu tệp này thì web vẫn chạy, chỉ không có ảnh bật lên.
const photo = Object.values(import.meta.glob<string>('../assets/popup.webp', { eager: true, import: 'default', query: '?url' }))[0];

/** Bao lâu hiện một lần, và hiện trong bao lâu rồi tự đóng (mili giây). */
const EVERY = 30_000;
const STAY = 5_000;

/** Ảnh bật lên định kỳ. Không giành tiêu điểm, nên chữ đang gõ dở không bị mất. */
export function PhotoPopup() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!photo) return;
    new Image().src = photo;
    // Bỏ qua lượt này nếu tab đang ẩn hoặc đang hỏi xác nhận xóa.
    const t = setInterval(() => { if (!document.hidden && !document.getElementById('root')!.inert) setOpen(true); }, EVERY);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!open) return;
    setPaused(true); // đồng hồ và phím tắt của bài học nghỉ đến khi ảnh đóng
    // Chờ ảnh đập xuống đúng cỡ rồi mới đo vị trí, để hiệu ứng nằm ở góc chứ không che ảnh.
    const hit = setTimeout(() => fx.slam(box.current!.querySelector('img')!), 200);
    const close = () => setOpen(false);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    const t = setTimeout(close, STAY);
    addEventListener('keydown', onKey);
    return () => { setPaused(false); clearTimeout(hit); clearTimeout(t); removeEventListener('keydown', onKey); };
  }, [open]);

  if (!open) return null;
  return (
    <div className="photo-popup" ref={box} onMouseDown={(e) => e.preventDefault()}>
      <img src={photo} width={900} height={1200} alt="Một người mặc áo khoác đen, tay cầm điện thoại, đang nhìn bạn" onClick={() => setOpen(false)} />
      <Btn size="small" onClick={() => setOpen(false)}>Đóng</Btn>
    </div>
  );
}
