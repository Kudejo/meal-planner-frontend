/** Only paths inside this app are allowed, so a crafted link cannot send people elsewhere. */
export function safeNext(value: string | null | undefined): string {
  if (!value || !value.startsWith('/')) return '/';
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin) return '/';
    if (url.pathname === '/login' || url.pathname === '/register') return '/';
    return url.pathname + url.search + url.hash;
  } catch {
    return '/';
  }
}

export const withNext = (path: '/login' | '/register', next: string): string =>
  next === '/' ? path : `${path}?next=${encodeURIComponent(next)}`;
