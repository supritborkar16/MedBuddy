// MEDBUDDY_OFFLINE=1 builds the offline APK: Android never grants it the internet, so nothing in it can go online,
// and it has no updater (extra.offline hides it; it updates through Obtainium or F-Droid).
// Dev builds need the internet for Metro, so only release builds use it.
const OFFLINE_BLOCKED = ['android.permission.INTERNET', 'android.permission.REQUEST_INSTALL_PACKAGES'];
module.exports = ({ config }) => (process.env.MEDBUDDY_OFFLINE !== '1' ? config : {
  ...config,
  extra: { ...config.extra, offline: true },
  android: { ...config.android, blockedPermissions: [...(config.android.blockedPermissions ?? []), ...OFFLINE_BLOCKED] },
});
