import { defineConfig, globalIgnores } from 'eslint/config';
import js from '@eslint/js';
import globals from 'globals';
import ts from 'typescript-eslint';
import imports, { createNodeResolver } from 'eslint-plugin-import-x';
import react from '@eslint-react/eslint-plugin';
import a11y from 'eslint-plugin-jsx-a11y-x';

export default defineConfig([
  globalIgnores(['build/', 'tests/playwright-report/', 'tests/test-results/']),
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: { sourceType: 'commonjs', globals: globals.node },
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      ts.configs.recommended,
      imports.flatConfigs.recommended,
      imports.flatConfigs.typescript,
    ],
    settings: {
      'import-x/resolver-next': [
        createNodeResolver({ extensions: ['.ts', '.tsx', '.js', '.json'] }),
      ],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [
      react.configs['recommended-typescript'],
      a11y.configs.recommended,
    ],
    rules: {
      '@eslint-react/dom-no-unknown-property': 'error',
      '@eslint-react/dom-no-unsafe-target-blank': 'error',
    },
  },
]);
