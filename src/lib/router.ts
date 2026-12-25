import { useSyncExternalStore } from 'react';

const subscribe = (f: () => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); };
export const useHash = () => useSyncExternalStore(subscribe, () => location.hash);
export const go = (to: string) => { location.hash = to; };

export function parseHash(hash: string) {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?');
  const decode = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };
  return { parts: path.split('/').filter(Boolean).map(decode), query: new URLSearchParams(query) };
}
