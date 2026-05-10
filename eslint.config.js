import js from '@eslint/js'
import vue from 'eslint-plugin-vue'
import tseslint from 'typescript-eslint'

const browserGlobals = {
  Blob: 'readonly',
  DataTransfer: 'readonly',
  DragEvent: 'readonly',
  Event: 'readonly',
  File: 'readonly',
  HTMLInputElement: 'readonly',
  HTMLElement: 'readonly',
  MouseEvent: 'readonly',
  TextEncoder: 'readonly',
  URL: 'readonly',
  Worker: 'readonly',
  console: 'readonly',
  crypto: 'readonly',
  document: 'readonly',
  localStorage: 'readonly',
  performance: 'readonly',
  self: 'readonly',
  setTimeout: 'readonly',
  clearTimeout: 'readonly',
  window: 'readonly',
}

const nodeGlobals = {
  process: 'readonly',
}

const testGlobals = {
  describe: 'readonly',
  expect: 'readonly',
  it: 'readonly',
}

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      '*.tsbuildinfo',
      'vite.config.js',
      'vite.config.d.ts',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...vue.configs['flat/recommended'],
  {
    files: ['**/*.{ts,vue}'],
    languageOptions: {
      parserOptions: {
        parser: tseslint.parser,
        extraFileExtensions: ['.vue'],
      },
      globals: {
        ...browserGlobals,
        ...nodeGlobals,
        ...testGlobals,
      },
    },
    rules: {
      'vue/multi-word-component-names': 'off',
      'vue/no-v-html': 'off',
    },
  },
  {
    files: ['server/**/*.mjs'],
    languageOptions: {
      globals: {
        console: 'readonly',
        fetch: 'readonly',
        process: 'readonly',
      },
    },
  },
)
