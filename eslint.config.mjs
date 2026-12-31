// ESLint flat config — wires up the AIUX ESLint plugins.
// See https://eslint.org/docs/latest/use/configure/configuration-files

import js from '@eslint/js';
import globals from 'globals';
import babelParser from '@babel/eslint-parser';
import aiuxStyle from '@servicenow/eslint-plugin-aiux-style';
import aiuxApp from '@servicenow/eslint-plugin-aiux-app';
import aiuxA11y from '@servicenow/eslint-plugin-aiux-a11y';
import aiuxI18n from '@servicenow/eslint-plugin-aiux-i18n';
import {rules as ssrRules} from '@servicenow/eslint-plugin-aiux-ssr';

const ssrPlugin = {rules: ssrRules};

const babelLanguageOptions = {
  ecmaVersion: 'latest',
  sourceType: 'module',
  parser: babelParser,
  parserOptions: {
    requireConfigFile: false,
    babelOptions: {
      plugins: [['@babel/plugin-proposal-decorators', {version: '2023-05'}]]
    }
  },
  globals: {...globals.browser, ...globals.node, ...globals.es2021}
};

export default [
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      'dist-metadata/**',
      '.aiux-runtime/**',
      'src/lux/pages/.widget-sandbox/**',
      'src/lux/pages/.widget-sandbox-bare/**',
      '.aix/**',
      '.now/**',
      'coverage/**',
      'target/**',
      '.types/**',
      '@types/**',
      '.claude/skills/**',
      '.agents/skills/**',
      '.devin/skills/**'
    ]
  },
  js.configs.recommended,
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: babelLanguageOptions,
    rules: {
      'no-unused-vars': [
        'error',
        {argsIgnorePattern: '^_', caughtErrors: 'none'}
      ]
    }
  },
  // Fluent server-side scripts (business rules, flow actions) — Glide globals
  {
    files: [
      'src/fluent/**/*.js',
      'src/lux/components/**/server-script.js',
      'src/lux/widgets/**/server-script.js'
    ],
    languageOptions: {
      globals: {
        Class: 'readonly',
        ConfluencePublisher: 'writable',
        ContentBuilder: 'writable',
        sn_ws: 'readonly',
        x_2356682_conflu_0: 'readonly',
        GlideRecord: 'readonly',
        GlideRecordSecure: 'readonly',
        LuxService: 'writable',
        GlideAggregate: 'readonly',
        GlideDateTime: 'readonly',
        GlideSystem: 'readonly',
        GlideUser: 'readonly',
        gs: 'readonly',
        current: 'readonly',
        previous: 'readonly',
        action: 'readonly',
        inputs: 'readonly',
        outputs: 'readonly'
      }
    }
  },
  // Automated Test Framework steps
  {
    files: ['src/fluent/tests/**/*.js'],
    languageOptions: {
      globals: {steps: 'readonly', params: 'readonly', stepResult: 'readonly', assertEqual: 'readonly'}
    }
  },
  // Classic UI scripts that run in the browser. Their functions are called from onClick attributes.
  {
    files: ['src/fluent/**/*.client.js'],
    languageOptions: {
      globals: {g_form: 'readonly', gsftSubmit: 'readonly', GlideAjax: 'readonly'}
    },
    rules: {'no-unused-vars': 'off'}
  },
  ...aiuxStyle.recommended,
  ...aiuxApp.recommended,
  ...aiuxA11y.recommended,
  ...aiuxI18n.flatConfigs.recommended,
  // SSR-safety rules for Lit components rendered server-side
  {
    files: ['src/lux/pages/**/*.js', 'src/lux/components/**/*.js'],
    ignores: ['**/__tests__/**', '**/*.test.js'],
    plugins: {'@servicenow/aiux-ssr': ssrPlugin},
    rules: {
      '@servicenow/aiux-ssr/no-browser-globals-in-render': 'error',
      '@servicenow/aiux-ssr/no-dom-reads-in-render': 'error',
      '@servicenow/aiux-ssr/no-non-deterministic-apis': 'error',
      '@servicenow/aiux-ssr/no-side-effects-in-render': 'error',
      '@servicenow/aiux-ssr/no-side-effects-in-constructor': 'error',
      '@servicenow/aiux-ssr/no-module-level-browser-access': 'error',
      '@servicenow/aiux-ssr/require-loader-for-data': 'warn',
      '@servicenow/aiux-ssr/prefer-isserver-guard': 'warn',
      '@servicenow/aiux-ssr/prefer-nothing': 'warn',
      '@servicenow/aiux-ssr/prefer-icon-directive': 'warn'
    }
  }
];
