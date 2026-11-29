const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Evaluate each module the first time it is used, not all at start-up. The research data files are large JSON,
// so screens that are not opened right away (Move, nutrients, conditions) no longer cost start-up time.
config.transformer = {
  ...config.transformer,
  getTransformOptions: async () => ({
    transform: { experimentalImportSupport: false, inlineRequires: true },
  }),
};

module.exports = config;
