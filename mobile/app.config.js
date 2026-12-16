const { withAppBuildGradle } = require('expo/config-plugins');

// MEDBUDDY_OFFLINE=1 builds the offline APK: Android never grants it the internet, so nothing in it can go online,
// and it has no updater (extra.offline hides it; it updates through Obtainium or F-Droid).
// Dev builds need the internet for Metro, so only release builds use it.
const OFFLINE_BLOCKED = ['android.permission.INTERNET', 'android.permission.REQUEST_INSTALL_PACKAGES'];

// expo-sqlite links SQLCipher against OpenSSL as compileOnly, so the app must ship libcrypto.so itself. Debug builds
// got it by accident from a dev-only dependency; release builds crashed with "libcrypto.so not found" (v1.0.0).
// The OpenSSL AAR holds it only as a prefab module, which Gradle never packages, so copy it into jniLibs.
const OPENSSL = `
// medbuddy: ship OpenSSL's libcrypto.so for SQLCipher (see app.config.js)
configurations { medbuddyOpenssl }
dependencies { medbuddyOpenssl 'io.github.ronickg:openssl:3.3.2-1@aar' }
def medbuddyOpensslDir = layout.buildDirectory.dir('medbuddy-openssl')
def medbuddyExtractOpenssl = tasks.register('medbuddyExtractOpenssl', Copy) {
  from({ zipTree(configurations.medbuddyOpenssl.singleFile) }) { include 'prefab/modules/crypto/libs/**/libcrypto.so' }
  eachFile { it.path = it.path.replaceFirst('prefab/modules/crypto/libs/android\\\\.', '') }
  includeEmptyDirs = false
  into medbuddyOpensslDir
}
android.sourceSets.main.jniLibs.srcDirs += medbuddyOpensslDir
android.packagingOptions.jniLibs.pickFirsts += '**/libcrypto.so'
preBuild.dependsOn medbuddyExtractOpenssl
`;
const withOpenSSL = (config) => withAppBuildGradle(config, (c) => {
  if (!c.modResults.contents.includes('medbuddyOpenssl')) c.modResults.contents += OPENSSL;
  return c;
});

module.exports = ({ config }) => withOpenSSL(process.env.MEDBUDDY_OFFLINE !== '1' ? config : {
  ...config,
  extra: { ...config.extra, offline: true },
  android: { ...config.android, blockedPermissions: [...(config.android.blockedPermissions ?? []), ...OFFLINE_BLOCKED] },
});
