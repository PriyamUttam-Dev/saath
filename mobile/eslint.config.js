// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    // Browsers have these, but the phone's JavaScript engine (Hermes) doesn't, so calling one crashes the app.
    rules: {
      'no-restricted-properties': ['error',
        ...['toSorted', 'toReversed', 'toSpliced'].map((property) => ({ property, message: 'Hermes lacks this. Copy with slice() first.' })),
        { object: 'Object', property: 'groupBy', message: 'Hermes lacks this.' },
      ],
    },
  },
]);
