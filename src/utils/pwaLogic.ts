export type AppViewMode = 'menu' | 'promotions' | 'admin';

export const PWA_BANNER_DISMISS_STORAGE_KEY =
  'arcon-admin-pwa-banner-dismissed-until';
export const PWA_BANNER_DISMISS_DAYS = 7;
export const PWA_BANNER_DELAY_MS = 2500;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Resolves initial / hash-changed view mode so /?admin=1, ?view=admin, and #admin
 * open directly on the Admin Login / Panel.
 */
export function resolveAppViewMode(search: string, hash: string): AppViewMode {
  try {
    const normalizedHash = (hash || '').trim().toLowerCase();
    const params = new URLSearchParams(search || '');
    const adminParam = (params.get('admin') || '').trim().toLowerCase();
    const viewParam = (params.get('view') || '').trim().toLowerCase();

    if (
      normalizedHash === '#admin' ||
      adminParam === '1' ||
      adminParam === 'true' ||
      viewParam === 'admin'
    ) {
      return 'admin';
    }
    if (normalizedHash === '#promocoes-todas' || viewParam === 'promocoes') {
      return 'promotions';
    }
  } catch {
    // Fallback safely to menu on malformed URL params
  }
  return 'menu';
}

/**
 * Detects iPhone / iPad / iPod (including iPadOS Safari reporting MacIntel + touch points).
 */
export function isIOSUserAgent(
  userAgent: string,
  platform = '',
  maxTouchPoints = 0
): boolean {
  if (/iPad|iPhone|iPod/.test(userAgent)) {
    return true;
  }
  if (platform === 'MacIntel' && maxTouchPoints > 1) {
    return true;
  }
  return false;
}

/**
 * Detects whether the app is already running as an installed standalone PWA.
 */
export function isStandaloneDisplayMode(
  matchMediaStandalone: boolean,
  navigatorStandalone?: boolean
): boolean {
  return Boolean(matchMediaStandalone || navigatorStandalone === true);
}

/**
 * Computes timestamp for 7-day dismissal stored in localStorage.
 */
export function computePWABannerDismissUntil(
  nowMs: number = Date.now(),
  days: number = PWA_BANNER_DISMISS_DAYS
): number {
  return nowMs + days * MS_PER_DAY;
}

/**
 * Returns true if the stored dismissal timestamp is still in the future.
 */
export function isPWABannerDismissed(
  storedValue: string | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!storedValue) return false;
  const until = Number(storedValue);
  if (!Number.isFinite(until)) return false;
  return nowMs < until;
}
