// Lets the website build serve this app under /owner without editing app.json:
// scripts/build-owner-app.mjs sets EXPO_BASE_URL=/owner for the web export. Everywhere else this returns app.json unchanged.
module.exports = ({ config }) =>
  process.env.EXPO_BASE_URL
    ? { ...config, experiments: { ...config.experiments, baseUrl: process.env.EXPO_BASE_URL } }
    : config;
