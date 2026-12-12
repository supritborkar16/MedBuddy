import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isNewer, parseRelease } from '../src/lib/core/release.ts';

test('isNewer compares versions number by number', () => {
  assert.equal(isNewer('1.0.1', '1.0.0'), true);
  assert.equal(isNewer('v1.10.0', '1.9.3'), true);
  assert.equal(isNewer('1.0.0', '1.0.0'), false);
  assert.equal(isNewer('1.0', '1.0.0'), false);
  assert.equal(isNewer('0.9.9', '1.0.0'), false);
  assert.equal(isNewer('nonsense', '1.0.0'), false);
});

const gh = (over: object = {}) => ({
  tag_name: 'v1.1.0', html_url: 'https://github.com/x/releases/v1.1.0', body: 'Fixes', draft: false, prerelease: false,
  assets: [
    { name: 'medbuddy-1.1.0-offline.apk', browser_download_url: 'https://x/off.apk', size: 9 },
    { name: 'SHA256SUMS', browser_download_url: 'https://x/sums', size: 1 },
    { name: 'medbuddy-1.1.0.apk', browser_download_url: 'https://x/std.apk', size: 80_000_000 },
  ],
  ...over,
});

test('parseRelease picks the standard APK, never the offline one', () => {
  assert.deepEqual(parseRelease(gh()), {
    version: '1.1.0', apkUrl: 'https://x/std.apk', size: 80_000_000, notes: 'Fixes', page: 'https://github.com/x/releases/v1.1.0',
  });
});

test('parseRelease ignores drafts, pre-releases, releases without an APK and junk', () => {
  assert.equal(parseRelease(gh({ prerelease: true })), null);
  assert.equal(parseRelease(gh({ draft: true })), null);
  assert.equal(parseRelease(gh({ assets: [] })), null);
  assert.equal(parseRelease({ message: 'API rate limit exceeded' }), null);
  assert.equal(parseRelease(null), null);
});

test('parseRelease takes only https download links', () => {
  assert.equal(parseRelease(gh({ assets: [{ name: 'medbuddy-1.1.0.apk', browser_download_url: 'http://x/std.apk', size: 1 }] })), null);
});
