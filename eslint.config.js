import { defineConfig, globalIgnores } from 'eslint/config';

const readonly = (names) => Object.fromEntries(names.map((name) => [name, 'readonly']));
const node = readonly(['Buffer', 'URL', 'console', 'process', 'performance', 'setTimeout', 'clearTimeout',
  'setImmediate', 'structuredClone', 'Blob', 'Event', 'EventTarget', 'AbortController']);
const browser = readonly([
  'AbortController', 'AudioContext', 'Blob', 'MediaRecorder', 'OfflineAudioContext', 'URL', 'Worker', 'console', 'document',
  'navigator', 'performance', 'self', 'setInterval', 'setTimeout', 'clearInterval', 'clearTimeout',
  'requestAnimationFrame', 'cancelAnimationFrame', 'structuredClone', 'window',
  'atob', 'DataTransfer', 'File', 'DOMException', 'getComputedStyle',
]);
// Filled in by scripts/build.mjs.
const injected = readonly(['__COPY__', '__WORKER__', '__ICONS__', '__CLIPS__', '__MP3_WASM__']);

export default defineConfig([
  globalIgnores(['delete/', 'dist/', 'mockups/', 'tools/', 'test-results/', 'playwright-report/']),
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    rules: {
      'constructor-super': 'error',
      eqeqeq: 'error',
      'no-const-assign': 'error',
      'no-constant-condition': 'error',
      'no-dupe-args': 'error',
      'no-dupe-keys': 'error',
      'no-duplicate-case': 'error',
      'no-empty': 'error',
      'no-fallthrough': 'error',
      'no-redeclare': 'error',
      'no-self-assign': 'error',
      'no-undef': 'error',
      'no-unreachable': 'error',
      'no-unused-vars': 'error',
      'no-var': 'error',
      'prefer-const': 'error',
      'use-isnan': 'error',
      'valid-typeof': 'error',
    },
  },
  // src/dsp and src/core get no environment globals: they must stay pure.
  { files: ['src/ui/**/*.js'], languageOptions: { globals: browser } },
  { files: ['src/ui/main.js', 'src/ui/clips.js'], languageOptions: { globals: injected } },
  { files: ['src/core/mp3.js'], languageOptions: { globals: { ...injected, ...readonly(['atob']), setTimeout: 'readonly' } } },
  { files: ['scripts/**', 'tests/**', '*.config.js'], languageOptions: { globals: node } },
  // Playwright callbacks run in the page.
  { files: ['tests/acceptance/**', 'playwright.config.js'], languageOptions: { globals: browser } },
  // Acceptance tests are locked during Dev, so unused imports there cannot be fixed.
  { files: ['tests/acceptance/**'], rules: { 'no-unused-vars': 'off', 'prefer-const': 'off' } },
]);
