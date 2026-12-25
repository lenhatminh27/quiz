import { useRef, useState } from 'react';
import type { Item } from '../types';
import { Btn } from '../lib/sk';
import * as fx from '../lib/fx';
import { isExam } from '../lib/engine';
import { Feedback, Prompt, useKeys, type ModeProps } from './shared';

/** Thẻ thường: bấm là chấm ngay. Câu đề thi: có thể nhiều ý đúng, chọn xong mới chấm. */
export function Choice({ item, combo, onAnswer, onNext }: ModeProps & { item: Extract<Item, { type: 'choice' }> }) {
  const many = isExam(item.entry.card);
  const [picked, setPicked] = useState<number[]>([]);
  const [done, setDone] = useState(false);
  const opts = useRef<(HTMLButtonElement | null)[]>([]);
  const right = (i: number) => item.answers.includes(i);
  const missed = item.answers.filter((i) => !picked.includes(i)).length;
  const extra = picked.filter((i) => !right(i)).length;
  const ok = !missed && !extra;

  const grade = (chosen: number[]) => {
    if (done || !chosen.length) return;
    setPicked(chosen);
    setDone(true);
    const good = chosen.length === item.answers.length && chosen.every(right);
    const el = opts.current[chosen.find((i) => !right(i)) ?? chosen[0]]!;
    if (good) fx.correct(el, combo + 1); else fx.wrong(el);
    onAnswer(item.entry, good);
  };
  const pick = (i: number) => {
    if (done || i >= item.options.length) return;
    if (!many) return grade([i]);
    if (!picked.includes(i)) fx.choose(opts.current[i]!);
    setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]));
  };
  useKeys((e) => {
    if (/^[1-9]$/.test(e.key)) pick(+e.key - 1);
    else if (many && !done && e.key === 'Enter') { e.preventDefault(); grade(picked); }
  });

  const tone = (i: number) => {
    const on = picked.includes(i);
    if (!done) return on ? 'on' : '';
    return right(i) ? (on || !many ? 'ok' : 'missed') : on ? 'no' : 'rest';
  };
  return (
    <>
      <Prompt>{item.prompt}</Prompt>
      {many && <p className="ask below">Chọn tất cả đáp án đúng</p>}
      <div className={many ? 'options many' : 'options'}>
        {item.options.map((text, i) => (
          <button key={i} ref={(el) => { opts.current[i] = el; }} aria-disabled={done} aria-pressed={many ? picked.includes(i) : undefined}
            onClick={() => pick(i)} className={`option ${tone(i)} ${text.length > 60 ? 'long' : ''}`}>
            <kbd>{i + 1}</kbd><span>{text}</span>
            {done && right(i) && <em>{tone(i) === 'missed' ? 'Bỏ sót' : many ? 'Đúng' : 'Đáp án'}</em>}
          </button>
        ))}
      </div>
      {many && !done && <div className="two"><Btn tone="pri" size="big" disabled={!picked.length} onClick={() => grade(picked)}>Kiểm tra <kbd>Enter</kbd></Btn></div>}
      {done && <Feedback ok={ok} onNext={onNext}>
        {!ok && (many
          ? <p>{[missed && `Bỏ sót ${missed} ý đúng`, extra && `chọn thừa ${extra} ý sai`].filter(Boolean).join(', ').replace(/^c/, 'C')}.</p>
          : <p>Đáp án là <strong>{item.options[item.answers[0]]}</strong>.</p>)}
      </Feedback>}
    </>
  );
}
