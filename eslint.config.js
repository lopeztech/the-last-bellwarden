// Only rules that point at broken or dead code. Layout belongs to Prettier.
import js from '@eslint/js';
import globals from 'globals';

const bugsOnly = {
  ...js.configs.recommended.rules,
  'no-constant-condition': 'off',
  'no-control-regex': 'off',
  'no-empty': 'off',
  'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
  'no-useless-assignment': 'off',
  'preserve-caught-error': 'off',
};

export default [
  { ignores: ['vendor/', 'node_modules/', 'check-results/', 'dist/', 'dist-page/', 'dist-app/'] },
  { files: ['src/**/*.js'], languageOptions: { globals: globals.browser }, rules: bugsOnly },
  // Known and harmless: a shader helper sets `uniforms` twice on purpose.
  { files: ['src/world/overworld/ambient.js'], rules: { 'no-dupe-keys': 'off' } },
  {
    files: ['tools/**/*.mjs'],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser,
        G: 'readonly',
        D: 'readonly',
        THREE: 'readonly',
        watch: 'readonly',
      },
    },
    rules: bugsOnly,
  },
];
