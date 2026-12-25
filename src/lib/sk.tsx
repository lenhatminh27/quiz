import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { useStore } from './store';

/* Bọc các component Sakuga VFX cho React. Mã gốc giữ nguyên; chỗ nào cần khác
   (phông chữ, menu nổi, chữ demo viết cứng) thì chỉnh từ ngoài qua shadow root. */

type SkProps = React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & Record<string, unknown>;
declare module 'react' {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      'sakuga-button': SkProps; 'sakuga-input': SkProps; 'sakuga-select': SkProps; 'sakuga-checkbox': SkProps; 'sakuga-tabs': SkProps;
      'sakuga-dropzone': SkProps; 'sakuga-dialog': SkProps; 'sakuga-progress': SkProps; 'sakuga-toast': SkProps; 'hoc-textarea': SkProps;
    }
  }
}

const COMMON = `
  * { font-family: var(--sk-font, var(--body)) !important; }
  :focus-visible, input:focus-visible + .box { outline-color: var(--focus) !important; }
  canvas.back { display: var(--fx-canvas, block); }`;
const EXTRA: Record<string, string> = {
  'SAKUGA-SELECT': `
    :host { min-width: 0; }
    .trig { padding: 10px 16px; }
    .menu { position: absolute; z-index: 1; top: 100%; left: var(--menu-left, auto); right: var(--menu-right, 0); min-width: 100%; width: max-content; }
    .opt { gap: 14px; min-height: 44px; }
    .opt:hover, .opt:focus-visible { background: var(--hover); }`,
  'SAKUGA-DROPZONE': `.demo-pill { display: none; } .sub { font-size: 14px; text-align: center; } .reset { font-size: 14px; }`,
  'SAKUGA-DIALOG': `
    .trig { display: none; }
    .modal { width: min(330px, 86vw); padding: 24px 22px 22px; }
    h3 { font-size: 20px; line-height: 1.3; overflow-wrap: anywhere; } p { font-size: 15px; line-height: 1.5; }
    .acts button { min-height: 44px; font-size: 15px; }`,
};

const sheets = new Map<string, CSSStyleSheet>();
function sheet(css: string) {
  let s = sheets.get(css);
  if (!s) { s = new CSSStyleSheet(); s.replaceSync(css); sheets.set(css, s); }
  return s;
}

/** Gắn phần chỉnh kiểu vào shadow root khi component xuất hiện. */
export function dress(el: HTMLElement | null) {
  if (!el?.shadowRoot || el.shadowRoot.adoptedStyleSheets.length) return;
  el.shadowRoot.adoptedStyleSheets = [COMMON, EXTRA[el.tagName]].filter(Boolean).map(sheet);
}

function useDressed<T extends HTMLElement>(outer?: Ref<T>) {
  const own = useRef<T | null>(null);
  const attach = useCallback((el: HTMLElement | null) => {
    own.current = el as T | null;
    dress(el);
    if (typeof outer === 'function') outer(own.current); else if (outer) outer.current = own.current;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return [own, attach] as const;
}

function useEvent(ref: { current: HTMLElement | null }, type: string, fn: (e: Event) => void) {
  const cb = useRef(fn);
  cb.current = fn;
  useEffect(() => {
    const el = ref.current!, f = (e: Event) => cb.current(e);
    el.addEventListener(type, f);
    return () => el.removeEventListener(type, f);
  }, [ref, type]);
}

export function Btn({ children, onClick, disabled, tone = '', size = '', expanded }: {
  children: ReactNode; onClick: () => void; disabled?: boolean; tone?: '' | 'pri' | 'acc'; size?: '' | 'small' | 'big'; expanded?: boolean;
}) {
  const [ref, attach] = useDressed();
  useEffect(() => { if (expanded !== undefined) ref.current!.shadowRoot!.querySelector('button')!.ariaExpanded = String(expanded); }, [ref, expanded]);
  return <sakuga-button ref={attach} variant="secondary" className={`btn ${tone} ${size}`} disabled={disabled} onClick={disabled ? undefined : onClick}>{children}</sakuga-button>;
}

/** Nút chính của mỗi trang. Chờ khung hình va chạm hiện ra rồi mới chuyển trang. */
export function BigButton({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  const [, attach] = useDressed();
  const full = useStore().settings.fx === 'full';
  const busy = useRef(false);
  const go = () => {
    if (busy.current || disabled) return;
    if (!full) return onClick();
    busy.current = true;
    setTimeout(() => { busy.current = false; onClick(); }, 280);
  };
  return <sakuga-button key={String(full)} ref={attach} variant={full ? 'primary' : 'secondary'} className="btn main" onClick={go} disabled={disabled}>{children}</sakuga-button>;
}

export type FieldEl = HTMLElement & { value: string };

/** Ô điền từ. Không điều khiển bằng state để không cản trở bộ gõ tiếng Việt và tiếng Nhật. */
export function FillField({ ref, label, width, locked, tone, autoFocus }: { ref: Ref<FieldEl>; label: string; width: string; locked: boolean; tone: string; autoFocus?: boolean }) {
  const [own, attach] = useDressed<FieldEl>(ref);
  useEffect(() => { if (autoFocus) own.current?.focus({ preventScroll: true }); }, [own, autoFocus]);
  return <sakuga-input ref={attach} label={label} className={`field ${tone}`} style={{ '--sk-input-width': width } as React.CSSProperties} disabled={locked} />;
}

/** Ô nhập có nhãn. Chỉ ghi giá trị từ ngoài vào khi nó thật sự khác, để con trỏ không nhảy. */
export function TextField({ label, value, onChange, placeholder = '', onEnter, className = '', name }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; onEnter?: () => void; className?: string; name?: string;
}) {
  const [ref, attach] = useDressed<FieldEl>();
  useLayoutEffect(() => { const el = ref.current!; if (el.value !== value) el.value = value; }, [ref, value]);
  return (
    <label className={`text-field ${className}`}>{label}
      <sakuga-input ref={attach} label={label} placeholder={placeholder} data-field={name}
        onInput={(e: React.FormEvent<HTMLElement>) => onChange((e.currentTarget as FieldEl).value)}
        onKeyDown={(e: React.KeyboardEvent) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) onEnter?.(); }} />
    </label>
  );
}

/** grow: ô tự cao theo nội dung, dùng cho một câu dài. Khi đó Enter chuyển ô chứ không xuống dòng. */
export function TextArea({ label, value, onChange, placeholder = '', grow, onEnter, name }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; grow?: boolean; onEnter?: () => void; name?: string }) {
  const [ref, attach] = useDressed<FieldEl>();
  useLayoutEffect(() => { const el = ref.current!; if (el.value !== value) el.value = value; }, [ref, value]);
  return (
    <label className="text-field">{label}
      <hoc-textarea ref={attach} label={label} placeholder={placeholder} grow={grow ? '' : undefined} data-field={name}
        onInput={(e: React.FormEvent<HTMLElement>) => onChange((e.currentTarget as FieldEl).value)}
        onKeyDown={(e: React.KeyboardEvent) => { if (grow && e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); onEnter?.(); } }} />
    </label>
  );
}

export function Check({ children, checked, onChange }: { children: ReactNode; checked: boolean; onChange: (on: boolean) => void }) {
  const [ref, attach] = useDressed<HTMLElement & { checked: boolean }>();
  useEvent(ref, 'change', () => onChange(ref.current!.checked));
  return <sakuga-checkbox ref={attach} checked={checked}>{children}</sakuga-checkbox>;
}

type SelectEl = FieldEl & { open: boolean; close(fx: boolean): void };

/** Bản gốc coi giá trị rỗng là chưa chọn gì và hiện chữ demo, nên lựa chọn rỗng ("Tất cả") mang một mã riêng. */
const BLANK = '__rong__';

/** Bản gốc chỉ đọc danh sách một lần: khi danh sách đổi, hãy đổi key để tạo lại. */
export function Select({ label, options, value, onChange }: { label: string; options: [string, string][]; value: string; onChange: (v: string) => void }) {
  const [ref, attach] = useDressed<SelectEl>();
  useEvent(ref, 'change', (e) => { const v = (e as CustomEvent).detail.value; onChange(v === BLANK ? '' : v); });
  useLayoutEffect(() => { ref.current!.value = value || BLANK; }, [ref, value]);
  useEffect(() => {
    const el = ref.current!, root = el.shadowRoot!;
    root.querySelector('.menu')!.ariaLabel = label;
    const trigger = root.querySelector<HTMLElement>('.trig')!;
    // Tên của nút gồm cả nhãn lẫn giá trị đang chọn.
    const name = () => { trigger.ariaLabel = `${label}: ${root.querySelector('.lbl')!.textContent}`; };
    const watch = new MutationObserver(name);
    watch.observe(root.querySelector('.lbl')!, { childList: true, characterData: true, subtree: true });
    name();
    // Safari trên iPhone không cho nút nhận tiêu điểm khi chạm, nên không dựa vào :focus-within để đưa danh sách lên trên.
    const raise = new MutationObserver(() => el.toggleAttribute('data-open', el.open));
    raise.observe(trigger, { attributeFilter: ['aria-expanded'] });
    // Bản gốc chỉ đóng khi chọn hoặc bấm lại nút: thêm bấm ra ngoài, Esc trên nút, và Tab đi chỗ khác.
    const shut = () => { if (el.open) el.close(false); };
    const outside = (e: PointerEvent) => { if (!e.composedPath().includes(el)) shut(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') shut(); };
    const blur = (e: FocusEvent) => { if (e.relatedTarget && e.relatedTarget !== el) shut(); };
    document.addEventListener('pointerdown', outside);
    trigger.addEventListener('keydown', esc);
    el.addEventListener('focusout', blur);
    return () => { watch.disconnect(); raise.disconnect(); document.removeEventListener('pointerdown', outside); trigger.removeEventListener('keydown', esc); el.removeEventListener('focusout', blur); };
  }, [ref, label]);
  return (
    <div className="select"><span aria-hidden="true">{label}</span>
      <sakuga-select ref={attach} placeholder={label}>{options.map(([v, t]) => <option key={v} value={v || BLANK}>{t}</option>)}</sakuga-select>
    </div>
  );
}

export function Tabs({ label, options, value, onChange }: { label: string; options: [string, string][]; value: string; onChange: (v: string) => void }) {
  const [ref, attach] = useDressed();
  useEvent(ref, 'change', (e) => onChange((e as CustomEvent).detail.value));
  return <sakuga-tabs ref={attach} label={label} selected={options.findIndex(([v]) => v === value)}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</sakuga-tabs>;
}

export function FileDrop({ label, accept, onFile }: { label: string; accept: string; onFile: (f: File) => void }) {
  const [ref, attach] = useDressed();
  const cb = useRef(onFile);
  cb.current = onFile;
  useEffect(() => {
    const root = ref.current!.shadowRoot!;
    root.querySelector('.sub')!.textContent = 'hoặc bấm để chọn';
    root.querySelector('.reset')!.textContent = 'Chọn tệp khác';
    // Sự kiện của bản gốc chỉ mang tên tệp, nên lấy tệp thật ở pha capture, trước khi nó xóa ô chọn.
    const picked = (e: Event) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) cb.current(f); };
    const dropped = (e: Event) => {
      const f = (e as DragEvent).dataTransfer?.files[0];
      if (f) cb.current(f); else { e.preventDefault(); e.stopPropagation(); }
    };
    root.addEventListener('change', picked, true);
    root.addEventListener('drop', dropped, true);
    return () => { root.removeEventListener('change', picked, true); root.removeEventListener('drop', dropped, true); };
  }, [ref]);
  return <sakuga-dropzone ref={attach} label={label} accept={accept} />;
}

/** Hộp thoại xác nhận. sakuga-dialog tự nó không chặn phần còn lại của trang, nên phần đó làm ở đây. */
export function Confirm({ title, body, yes, no, onClose }: { title: string; body: string; yes: string; no: string; onClose: (ok: boolean) => void }) {
  const [ref, attach] = useDressed<HTMLElement & { open(): void; close(reason: string): void }>();
  const cb = useRef(onClose);
  cb.current = onClose;
  useEffect(() => {
    const el = ref.current!, root = el.shadowRoot!, app = document.getElementById('root')!;
    const before = document.activeElement as HTMLElement | null;
    const modal = root.querySelector('.modal')!, cancel = root.querySelector<HTMLElement>('.cancel')!;
    root.querySelector('p')!.textContent = body;
    cancel.textContent = no;
    root.querySelector('.confirm')!.textContent = yes;
    modal.setAttribute('role', 'alertdialog');
    modal.setAttribute('aria-modal', 'true');
    app.inert = true;
    el.open();
    cancel.focus();
    let timer = 0;
    const closed = (e: Event) => {
      app.inert = false;
      const ok = (e as CustomEvent).detail.reason === 'confirm';
      if (!ok) before?.focus();
      timer = window.setTimeout(() => cb.current(ok), 320); // để lưỡi kiếm kịp bay lên
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') el.close('cancel'); };
    el.addEventListener('close', closed);
    addEventListener('keydown', esc);
    return () => { clearTimeout(timer); app.inert = false; el.removeEventListener('close', closed); removeEventListener('keydown', esc); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(<div className="overlay"><sakuga-dialog ref={attach} heading={title} /></div>, document.body);
}

export function ScoreBar({ value }: { value: number }) {
  const [ref, attach] = useDressed<HTMLElement & { set(v: number): void }>();
  useEffect(() => { ref.current!.set(value); }, [ref, value]);
  return <sakuga-progress ref={attach} label="Điểm" done-label="Trọn điểm ✓" />;
}

let show: (msg: string) => void = () => {};
export const toast = (msg: string) => show(msg);

export function Toaster() {
  const [ref, attach] = useDressed<HTMLElement & { show(m: string): void }>();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let timer = 0;
    show = (m) => {
      ref.current!.show(m);
      box.current!.dataset.open = 'true';
      clearTimeout(timer);
      timer = window.setTimeout(() => { if (box.current) box.current.dataset.open = 'false'; }, 3000);
    };
    return () => { clearTimeout(timer); show = () => {}; };
  }, [ref]);
  return <div className="toaster" ref={box}><sakuga-toast ref={attach} /></div>;
}
