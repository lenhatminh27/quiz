import { useState } from 'react';
import type { Deck } from '../types';
import { go } from './router';
import { Btn, Confirm, toast } from './sk';
import { deleteDeck } from './store';

/** Nút xóa bộ thẻ, luôn hỏi lại trước khi xóa. */
export function DeleteDeck({ deck, label = 'Xóa bộ thẻ', small = false }: { deck: Deck; label?: string; small?: boolean }) {
  const [asking, setAsking] = useState(false);
  const name = deck.name || 'Chưa đặt tên';
  return (
    <>
      <Btn tone={small ? '' : 'acc'} size={small ? 'small' : ''} onClick={() => setAsking(true)}>{label}{small && <span className="sr"> bộ thẻ {name}</span>}</Btn>
      {asking && <Confirm title={`Xóa “${name}”?`} body={`${deck.cards.length} thẻ và tiến độ học của chúng sẽ mất hẳn.`} yes="Xóa bộ thẻ" no="Giữ lại"
        onClose={(ok) => { setAsking(false); if (ok) { deleteDeck(deck.id); go('/'); toast('Đã xóa bộ thẻ'); } }} />}
    </>
  );
}
