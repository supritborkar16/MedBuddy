// MEDBUDDY_OFFLINE=1 builds the offline APK: Android never grants it the internet, so nothing in it can go online.
// Dev builds need the internet for Metro, so only release builds use it.
module.exports = ({ config }) => (process.env.MEDBUDDY_OFFLINE !== '1' ? config : {
  ...config,
  android: { ...config.android, blockedPermissions: [...(config.android.blockedPermissions ?? []), 'android.permission.INTERNET'] },
});
