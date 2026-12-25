import { useSyncExternalStore } from 'react';

/* Ảnh bật lên thì bài học tạm dừng: đồng hồ đứng lại và phím tắt không trả lời hộ câu đang bị che. */
let paused = false;
const listeners = new Set<() => void>();

export const isPaused = () => paused;
export const setPaused = (on: boolean) => { if (on !== paused) { paused = on; listeners.forEach((f) => f()); } };
export const usePaused = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, isPaused);

/** Phím tắt cũng nghỉ khi đang có hộp thoại (phần còn lại của trang bị inert). */
export const keysBlocked = () => paused || !!document.getElementById('root')?.inert;
