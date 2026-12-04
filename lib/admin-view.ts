export const ADMIN_VIEW_COOKIE = 'prodejomat_admin_view';

export function setAdminViewPreference(view: 'seller' | 'admin') {
  if (typeof document === 'undefined') return;
  const maxAge = 60 * 60 * 24 * 365; // 1 rok
  document.cookie = `${ADMIN_VIEW_COOKIE}=${view}; path=/; max-age=${maxAge}; SameSite=Lax`;
  try {
    localStorage.setItem(ADMIN_VIEW_COOKIE, view);
  } catch {}
}

export function getAdminViewPreference(): 'seller' | 'admin' | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${ADMIN_VIEW_COOKIE}=([^;]*)`));
  if (match) {
    const val = decodeURIComponent(match[1]);
    if (val === 'seller' || val === 'admin') return val;
  }
  try {
    const local = localStorage.getItem(ADMIN_VIEW_COOKIE);
    if (local === 'seller' || local === 'admin') return local;
  } catch {}
  return null;
}
