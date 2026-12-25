import { useRef, useState } from 'react';
import type { Item } from '../types';
import { gradeText, type Grade } from '../lib/text';
import { useStore } from '../lib/store';
import * as fx from '../lib/fx';
import { isPaused } from '../lib/pause';
import { Btn, FillField, type FieldEl } from '../lib/sk';
import { Feedback, type ModeProps } from './shared';

export function Fill({ item, combo, onAnswer, onNext }: ModeProps & { item: Extract<Item, { type: 'fill' }> }) {
  const { looseAccents } = useStore().settings;
  const [grades, setGrades] = useState<Grade[] | null>(null);
  const fields = useRef<(FieldEl | null)[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const blanks = item.segments.filter((s) => s.kind === 'blank');
  const passes = (g: Grade) => g === 'exact' || (g === 'near' && looseAccents);
  const ok = grades?.every(passes) ?? false;

  const submit = (giveUp = false) => {
    if (grades) return;
    const got = blanks.map((b, i) => gradeText(giveUp ? '' : fields.current[i]?.value ?? '', b.answers));
    setGrades(got);
    const good = got.every(passes);
    if (good) fx.correct(box.current!, combo + 1); else fx.wrong(box.current!);
    onAnswer(item.entry, good);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.keyCode === 229) return;
    if ((e.target as HTMLElement).closest('sakuga-button')) return;
    e.preventDefault();
    if (isPaused()) return;
    const empty = fields.current.slice(0, blanks.length).find((f) => !f?.value.trim());
    if (empty) empty.focus(); else submit();
  };

  let n = -1;
  return (
    <div onKeyDown={onKeyDown}>
      <p className="ask">{item.hint ? 'Gõ thuật ngữ ứng với' : 'Điền vào chỗ trống'}</p>
      {item.hint && <h1 className="prompt">{item.hint}</h1>}
      <div className={item.hint ? 'fill' : 'fill cloze'} ref={box}>
        {item.segments.map((s, i) => {
          if (s.kind === 'text') return <span key={i}>{s.text}</span>;
          const k = ++n;
          const chars = Math.min(26, Math.max(6, ...s.answers.map((a) => a.length)));
          return <FillField key={i} ref={(el) => { fields.current[k] = el; }} autoFocus={k === 0} locked={grades !== null}
            label={blanks.length > 1 ? `Chỗ trống ${k + 1}` : 'Đáp án'} width={item.hint ? 'min(100%, 340px)' : `calc(${chars}ch + 52px)`}
            tone={!grades ? '' : passes(grades[k]) ? 'ok' : 'no'} />;
        })}
      </div>
      {!grades
        ? <div className="two"><Btn onClick={() => submit(true)}>Không nhớ</Btn><Btn tone="pri" onClick={() => submit()}>Kiểm tra</Btn></div>
        : <Feedback ok={ok} onNext={onNext}>
            {!grades.every((g) => g === 'exact') && (
              <p>{grades.includes('near') && !grades.includes('wrong') && (ok ? 'Viết đủ dấu là ' : 'Chỉ sai dấu. ')}
                {!(ok) && 'Đáp án là '}<strong>{blanks.map((b) => b.answers[0]).join(', ')}</strong>.</p>
            )}
          </Feedback>}
    </div>
  );
}
