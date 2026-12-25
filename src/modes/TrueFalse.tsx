import { useEffect, useRef, useState } from 'react';
import type { Item } from '../types';
import { Btn } from '../lib/sk';
import * as fx from '../lib/fx';
import { usePaused } from '../lib/pause';
import { isExam } from '../lib/engine';
import { Answer, Feedback, Prompt, useKeys, type ModeProps } from './shared';

const LIMIT = 8;

export function TrueFalse({ item, timed, combo, onAnswer, onNext }: ModeProps & { item: Extract<Item, { type: 'tf' }>; timed: boolean }) {
  const [result, setResult] = useState<'ok' | 'no' | 'late' | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const exam = isExam(item.entry.card);

  const answer = (said: boolean | null) => {
    if (result) return;
    const ok = said === item.truth;
    setResult(said === null ? 'late' : ok ? 'ok' : 'no');
    if (ok) fx.slash(card.current!, said ? 1 : -1, combo + 1); else fx.wrong(card.current!);
    onAnswer(item.entry, ok);
  };
  const paused = usePaused();
  const left = useRef(LIMIT * 1000);
  const latest = useRef(answer);
  latest.current = answer;
  useEffect(() => {
    if (!timed || result || paused) return;
    const from = performance.now(), t = setTimeout(() => latest.current(null), left.current);
    return () => { clearTimeout(t); left.current = Math.max(0, left.current - (performance.now() - from)); };
  }, [timed, result, paused]);
  useKeys((e) => { if (e.key === 'ArrowLeft') answer(false); else if (e.key === 'ArrowRight') answer(true); });

  return (
    <>
      <div ref={card} className={`tf-card ${result === null ? '' : result === 'ok' ? 'ok' : 'no'}`}>
        <Prompt>{item.left}</Prompt>
        <p>{exam ? 'Chọn ý này là đúng hay sai?' : 'ứng với'}</p>
        <p className="tf-def">{item.right}</p>
        {timed && <div className="clock" style={{ animationDuration: `${LIMIT}s`, animationPlayState: result || paused ? 'paused' : 'running' }} />}
      </div>
      {result === null
        ? <div className="two"><Btn size="big" onClick={() => answer(false)}>Sai <kbd>←</kbd></Btn><Btn size="big" onClick={() => answer(true)}>Đúng <kbd>→</kbd></Btn></div>
        : <Feedback ok={result === 'ok'} onNext={onNext}>
            {(result !== 'ok' || !item.truth) && (exam
              ? <><p>{result === 'late' && 'Hết giờ. '}{item.truth ? 'Chọn ý này là đúng.' : 'Chọn ý này là sai.'}</p><Answer card={item.entry.card} /></>
              : <p>{result === 'late' && 'Hết giờ. '}<strong>{item.entry.card.term}</strong> ứng với <strong>{item.entry.card.def}</strong>.</p>)}
          </Feedback>}
    </>
  );
}
