import { getState } from './store';
import { play } from './sfx';

/* Lớp mỏng quanh window.SakugaFX (tạo ở src/sakuga). Mọi hàm đều là trang trí:
   người học tắt hiệu ứng thì chúng chỉ còn phát tiếng (xem sfx.ts). */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Lib = any;
declare global { interface Window { SakugaFX: Lib } }

const lib = (): Lib | null => (getState().settings.fx === 'off' ? null : window.SakugaFX);
const full = () => getState().settings.fx === 'full';

let behind: Lib;
/** Canvas nằm sau nội dung bài học, để vụ nổ không che chữ. */
export function mountBehind(host: HTMLElement): () => void {
  behind = window.SakugaFX.Base.prototype.backLayer.call({ root: host });
  return () => { behind = undefined; host.replaceChildren(); };
}

/** Giữ chữ hiệu ứng nằm trọn trong màn hình, nhất là trên điện thoại. */
function word(S: Lib, name: string, x: number, y: number, size: number, style = {}) {
  const s = Math.min(size, innerWidth * 0.42);
  const cx = Math.min(scrollX + innerWidth - s * 0.6, Math.max(scrollX + s * 0.6, x));
  const cy = Math.max(scrollY + s * 0.45, y);
  S.sfx(name, cx, cy, { size: s, ...style });
}

export const isMilestone = (combo: number) => combo === 3 || combo === 5 || (combo > 0 && combo % 10 === 0);

export function correct(el: Element, combo: number) {
  play('correct', combo, isMilestone(combo));
  const S = lib(); if (!S) return;
  const c = S.at(el);
  S.ticks(c.x + c.w / 2 - 6, c.y - c.h / 2 - 4, { dir: -0.9, n: 3, r: 6, len: 18, life: 0.5 });
  if (!full()) return;
  const big = isMilestone(combo);
  S.burst(c.x, c.y, { r: Math.min(big ? 190 : 130, innerWidth * 0.42), spikes: 17, life: 0.5, layer: behind });
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]])
    S.puff(c.x + dx * (c.w / 2), c.y + dy * (c.h / 2), { size: S.rnd(10, 15), n: 5, vx: dx * 46, vy: dy * 24 - 6, life: S.rnd(0.7, 1) });
  S.shards(c.x + c.w / 2, c.y, { n: big ? 12 : 6, speed: 240, size: 8, life: 0.9, arc: 6.28, grav: 300 });
  const x = c.x + c.w / 2 - 20, y = c.y - c.h / 2 - 52;
  if (!big) return word(S, 'don', x, y, 130);
  if (combo < 5) return word(S, 'doon', x, y, 170);
  S.yutaponCubes(c.x, c.y, { n: 12, speed: 300 });
  word(S, combo < 10 ? 'dogon' : 'zubaan', x, y, 220);
}

export function wrong(el: Element) {
  play('wrong');
  const S = lib(); if (!S) return;
  const c = S.at(el);
  S.puff(c.x - c.w / 2 + 10, c.y + c.h / 2, { size: 8, n: 3, vy: -12, life: 0.5 });
}

/** dir: -1 sang trái, 1 sang phải */
export function slash(el: Element, dir: 1 | -1, combo: number) {
  play('slash', combo, isMilestone(combo));
  const S = lib(); if (!S) return;
  const c = S.at(el), side = c.x + (dir * c.w) / 2;
  S.slash(side - dir * 20, c.y, { len: full() ? 190 : 100, ang: dir > 0 ? -0.6 : -2.5, thick: full() ? 20 : 12, flip: dir });
  if (!full()) return;
  S.shards(side, c.y, { n: isMilestone(combo) ? 12 : 6, speed: 230, size: 8, arc: 6.28, grav: 300 });
  word(S, isMilestone(combo) ? 'zubaan' : 'shakin', side - dir * 40, c.y - c.h / 2 - 30, isMilestone(combo) ? 200 : 140);
}

/** Chọn một thẻ kiểu học. */
export function choose(el: Element) {
  play('choose');
  const S = lib(); if (!S) return;
  const c = S.at(el, 1, 0);
  S.ticks(c.x - 4, c.y - 4, { dir: -0.9, n: 3, r: 6, len: 18, life: 0.5 });
  if (!full()) return;
  S.puff(c.x - 4, c.y + c.h, { size: 9, n: 4, vx: 18, vy: -8, life: 0.6 });
  S.puff(c.x - c.w, c.y + c.h, { size: 9, n: 4, vx: -18, vy: -8, life: 0.6 });
  word(S, 'pon', c.x - 26, c.y - 22, 84, S.hollow());
}

export function flip(el: Element) {
  play('flip');
  const S = lib(); if (!S) return;
  const c = S.at(el);
  S.ticks(c.x + c.w / 2 - 8, c.y - c.h / 2 - 4, { dir: -0.9, n: 3, r: 6, len: 18, life: 0.45 });
}

export function toss(el: Element, dir: 1 | -1) {
  play(dir > 0 ? 'known' : 'again');
  const S = lib(); if (!S) return;
  const c = S.at(el);
  if (!full()) return S.lines(c.x, c.y, { n: 6, dir: dir > 0 ? Math.PI : 0, len: 60, spread: c.h / 3 });
  S.dryBrushFangs(c.x, c.y, Math.min(c.h, 190), { dir, len: 170 });
  S.windRibbon(c.x, c.y - c.h * 0.28, { len: 150, ang: dir > 0 ? 0 : Math.PI, curl: 1 });
  S.windRibbon(c.x, c.y + c.h * 0.28, { len: 120, ang: dir > 0 ? 0 : Math.PI, curl: -1 });
  word(S, 'hyun', c.x + dir * c.w * 0.25, c.y - c.h / 2 - 10, 130, S.hollow());
}

export function link(a: Element, b: Element, combo: number) {
  play('link', combo, isMilestone(combo));
  const S = lib(); if (!S) return;
  const p = S.at(a), q = S.at(b);
  const [l, r] = p.x < q.x ? [p, q] : [q, p];
  const x1 = l.x + l.w / 2 - 6, x2 = r.x - r.w / 2 + 6;
  S.kutsunaBolt(x1, l.y, x2, r.y, { width: full() ? 10 : 6 });
  if (!full()) return;
  for (const c of [l, r]) S.shards(c.x, c.y, { n: 5, speed: 200, size: 7, arc: 6.28, grav: 320 });
  word(S, isMilestone(combo) ? 'zubaan' : 'bachi', (x1 + x2) / 2, Math.min(l.y, r.y) - 34, isMilestone(combo) ? 190 : 110);
}

/** Ảnh bật lên giữa màn hình. */
export function slam(el: Element) {
  play('slam');
  const S = lib(); if (!S) return;
  const c = S.at(el);
  S.ticks(c.x + c.w / 2 - 6, c.y - c.h / 2 - 4, { dir: -0.9, n: 3, r: 6, len: 22, life: 0.5 });
  if (!full()) return;
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]])
    S.puff(c.x + dx * (c.w / 2), c.y + dy * (c.h / 2), { size: S.rnd(13, 18), n: 6, vx: dx * 60, vy: dy * 30, life: S.rnd(0.8, 1.1) });
  word(S, 'dogon', c.x + c.w / 2 - 20, c.y - c.h / 2, 200);
}

export function finale(el: Element, score: number) {
  play('finale', score);
  const S = lib(); if (!S || !full()) return;
  const c = S.at(el);
  if (score < 0.5) return S.puff(c.x, c.y + c.h / 2, { size: 12, n: 5 });
  S.groundSlamSmoke(c.x, c.y + c.h / 2, { halfW: Math.min(150, innerWidth * 0.36), height: 90 });
  if (score === 1) {
    S.later(180, () => { S.starNova(c.x + c.w / 2, c.y - c.h / 3, { r: 84 }); S.yutaponCubes(c.x, c.y, { n: 16, speed: 320 }); });
    return word(S, 'kiraan', c.x + c.w / 2, c.y - c.h / 2, 210);
  }
  word(S, 'zudon', c.x + c.w / 2, c.y - c.h / 2, 170);
}
