import { useState } from 'react';
import type { Deck } from '../types';
import { Btn, Confirm, toast } from './sk';
import { resetProgress } from './store';

/** Nút đưa một bộ thẻ về trạng thái chưa học, luôn hỏi lại trước. */
export function ResetProgress({ deck }: { deck: Deck }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Btn size="small" onClick={() => setAsking(true)}>Đặt lại tiến độ</Btn>
      {asking && <Confirm title="Học lại từ đầu?" body="Mọi thẻ trong bộ trở về chưa học, và lượt đang học dở bị bỏ. Thẻ và dấu sao vẫn giữ nguyên." yes="Đặt lại" no="Giữ lại"
        onClose={(ok) => { setAsking(false); if (ok) { resetProgress(deck.id); toast('Đã đặt lại tiến độ'); } }} />}
    </>
  );
}
