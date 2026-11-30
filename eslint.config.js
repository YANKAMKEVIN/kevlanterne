import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'e2e/out', 'art', 'android', 'ios', 'mobile', 'e2e/android*.mjs', 'e2e/ios.mjs', 'capacitor.config.json'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts'],
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-constant-condition': ['error', { checkLoops: false }],
      'max-lines': ['error', { max: 400, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    files: ['e2e/**/*.mjs'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly', window: 'readonly', document: 'readonly', setTimeout: 'readonly', fetch: 'readonly', getComputedStyle: 'readonly', Image: 'readonly', URL: 'readonly', localStorage: 'readonly', sessionStorage: 'readonly', DOMException: 'readonly', Event: 'readonly', performance: 'readonly', requestAnimationFrame: 'readonly' } },
  },
);
