// Ship catalogue.db as an asset (expo-sqlite copies it out on first launch).
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('db');
module.exports = config;
