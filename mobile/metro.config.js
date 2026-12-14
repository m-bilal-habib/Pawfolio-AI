// Metro settings for the owner app (web and Expo Go).
//
// tslib: on web, Metro picked tslib's ESM wrapper (modules/index.js), which reads tslib's CommonJS file as a default
// import and got undefined, so any screen that loads pdf-lib (the visit report PDF) crashed with
// "Cannot destructure property '__extends'". Every `tslib` import now uses tslib's plain ES module build instead.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const TSLIB_ESM = path.join(__dirname, 'node_modules', 'tslib', 'tslib.es6.js');
const upstream = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'tslib') return { type: 'sourceFile', filePath: TSLIB_ESM };
  return (upstream ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
