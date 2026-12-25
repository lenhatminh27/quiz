// Ô nhập nhiều dòng theo kiểu sakuga-input: thư viện gốc chỉ có ô một dòng.
// Viết trên lớp Base của Sakuga VFX nên dùng chung canvas, đồng hồ và biến màu --sk-*.
const { Base, Spring, at, define, esc, puff, rnd, shards, ticks } = window.SakugaFX;

class HocTextarea extends Base {
  static delegates = true;
  static formAssociated = true;
  static css = `
    :host { display: block; }
    textarea, .mirror { display: block; width: 100%; padding: 14px 16px; border: var(--sk-bw) solid var(--sk-ink); font-size: 16px; font-weight: 500; line-height: 1.55; white-space: pre-wrap; overflow-wrap: break-word; }
    textarea { height: 250px; border-radius: var(--sk-r); background: var(--sk-card); color: var(--sk-ink); box-shadow: var(--sk-sh); outline: none; resize: none; caret-color: var(--sk-ink); will-change: transform; }
    :host([grow]) textarea { height: auto; min-height: 54px; padding: 12px 16px; overflow: hidden; }
    textarea::placeholder { color: var(--sk-dim); }
    textarea::-webkit-scrollbar { width: 16px; }
    textarea::-webkit-scrollbar-thumb { border: 5px solid var(--sk-card); border-radius: 9px; background: var(--sk-ink); }
    .mirror { position: absolute; inset: 0 0 auto; visibility: hidden; pointer-events: none; }`;
  get value() { return this.area ? this.area.value : ''; }
  set value(v) { if (this.area) { this.area.value = v; this.internals.setFormValue(v); this.fit(); } }
  /** Ô có thuộc tính grow thì cao vừa đủ nội dung. */
  fit() {
    if (!this.hasAttribute('grow')) return;
    this.area.style.height = 'auto';
    this.area.style.height = `${this.area.scrollHeight + this.area.offsetHeight - this.area.clientHeight}px`;
  }
  render() {
    const a = (n) => esc(this.getAttribute(n));
    return `<textarea part="textarea" aria-label="${a('label')}" placeholder="${a('placeholder')}" spellcheck="false"></textarea><div class="mirror" aria-hidden="true"></div>`;
  }
  setup() {
    const area = this.area = this.$('textarea'), mirror = this.$('.mirror');
    this.s = new Spring(1, 700, 16);
    // Bề ngang đổi (xoay điện thoại, phông chữ tải xong) thì tính lại chiều cao.
    let width = 0;
    new ResizeObserver(() => { if (area.clientWidth !== width) { width = area.clientWidth; this.fit(); } }).observe(area);
    area.addEventListener('focus', () => { const c = at(area, 1, 0); this.s.x = 1.015; ticks(c.x - 6, c.y - 4, { dir: -1.05, n: 3, r: 5, len: 17, fan: 0.36, life: 0.5 }); });
    area.addEventListener('input', () => {
      this.fit();
      this.internals.setFormValue(area.value);
      // Dựng lại phần chữ trước con trỏ để biết con trỏ đang ở đâu mà tung bụi.
      const dot = document.createElement('span'); dot.textContent = '\u200b';
      mirror.replaceChildren(area.value.slice(Math.max(0, area.selectionStart - 4000), area.selectionStart), dot);
      const box = at(area, 0, 0), y = Math.min(box.h - 16, Math.max(16, dot.offsetTop - area.scrollTop + 16));
      const x = box.x + dot.offsetLeft;
      mirror.replaceChildren();
      this.s.x = 0.994;
      puff(x, box.y + y + 6, { size: rnd(4, 6), n: 2, vy: -22, vx: rnd(-10, 10), life: 0.4 });
      if (Math.random() < 0.35) shards(x, box.y + y, { n: 2, speed: 110, size: 3, life: 0.5 });
    });
  }
  frame(dt) { const y = this.s.step(dt); this.area.style.transform = Math.abs(y - 1) < 0.0006 ? '' : `scale(${y})`; }
}
define('hoc-textarea', HocTextarea);
