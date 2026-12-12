/** A GitHub release the in-app updater can install (updates.ts fetches it; this file never touches the network). */
export type Release = { version: string; apkUrl: string; size: number; notes: string; page: string };

const parts = (v: string) => v.replace(/^v/, '').split('.').map(Number);

/** True when version a is later than b ("1.10.0" > "1.9.3"); anything unparseable is never newer. */
export function isNewer(a: string, b: string): boolean {
  const x = parts(a), y = parts(b);
  if (x.some(Number.isNaN) || y.some(Number.isNaN)) return false;
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d > 0;
  }
  return false;
}

type Asset = { name?: unknown; browser_download_url?: unknown; size?: unknown };

/** The standard APK of a published release (the -offline one cannot update itself), or null. */
export function parseRelease(json: unknown): Release | null {
  const r = json as { tag_name?: unknown; html_url?: unknown; body?: unknown; draft?: unknown; prerelease?: unknown; assets?: Asset[] } | null;
  if (!r || typeof r.tag_name !== 'string' || r.draft || r.prerelease || !Array.isArray(r.assets)) return null;
  const apk = r.assets.find((a) => typeof a.name === 'string' && a.name.endsWith('.apk') && !a.name.includes('offline'));
  if (!apk || typeof apk.browser_download_url !== 'string' || !apk.browser_download_url.startsWith('https://')) return null;
  return {
    version: r.tag_name.replace(/^v/, ''), apkUrl: apk.browser_download_url, size: Number(apk.size) || 0,
    notes: typeof r.body === 'string' ? r.body : '', page: typeof r.html_url === 'string' ? r.html_url : '',
  };
}
