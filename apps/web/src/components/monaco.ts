'use client';

import type { LanguageId } from '@tracefold/contracts';
import * as monaco from 'monaco-editor/editor';
// Only what the product uses; the default entry point loads every language.
import 'monaco-editor/features/bracketMatching/register';
import 'monaco-editor/features/clipboard/register';
import 'monaco-editor/features/codicon/register';
import 'monaco-editor/features/diffEditor/register';
import 'monaco-editor/features/find/register';
import 'monaco-editor/features/folding/register';
import 'monaco-editor/features/multicursor/register';
import 'monaco-editor/features/toggleTabFocusMode/register';
import 'monaco-editor/languages/definitions/javascript/register';
import 'monaco-editor/languages/definitions/python/register';
import 'monaco-editor/languages/definitions/typescript/register';

window.MonacoEnvironment = {
  getWorker: () =>
    new Worker(new URL('monaco-editor/editor/editor.worker.js', import.meta.url), {
      type: 'module',
    }),
};

// Monaco needs literal hex values. The first four match tokens in globals.css.
// Syntax colours are our own: the defaults are too faint on changed lines.
const palettes = {
  light: {
    background: '#fbfdfd',
    foreground: '#0f2126',
    gutter: '#5c6c70',
    edge: '#d3dadb',
    keyword: '#0b5160',
    string: '#744500',
    number: '#8a2a1a',
    comment: '#4b5b5f',
    type: '#56358a',
    added: '#1f8f6a',
    removed: '#c0392b',
  },
  dark: {
    background: '#131c1f',
    foreground: '#e3ebeb',
    gutter: '#93a1a4',
    edge: '#2a3639',
    keyword: '#7fd3d8',
    string: '#ecc67e',
    number: '#f3a996',
    comment: '#a9b8ba',
    type: '#cdb9f2',
    added: '#2f9a78',
    removed: '#c4574a',
  },
};
for (const [name, color] of Object.entries(palettes)) {
  const rule = (token: string, value: string) => ({ token, foreground: value.slice(1) });
  monaco.editor.defineTheme(`tracefold-${name}`, {
    base: name === 'dark' ? 'vs-dark' : 'vs',
    inherit: false,
    rules: [
      rule('', color.foreground),
      rule('keyword', color.keyword),
      rule('string', color.string),
      rule('regexp', color.string),
      rule('number', color.number),
      rule('comment', color.comment),
      rule('type', color.type),
      rule('tag', color.type),
    ],
    colors: {
      'editor.background': color.background,
      'editor.foreground': color.foreground,
      'editorLineNumber.foreground': color.gutter,
      'editorLineNumber.activeForeground': color.foreground,
      'editorGutter.background': color.background,
      'diffEditor.border': color.edge,
      // Bracket pairs are coloured by default, which competes with the syntax.
      'editorBracketHighlight.foreground1': color.foreground,
      'editorBracketHighlight.foreground2': color.foreground,
      'editorBracketHighlight.foreground3': color.foreground,
      'diffEditor.insertedLineBackground': `${color.added}1f`,
      'diffEditor.insertedTextBackground': `${color.added}2b`,
      'diffEditor.removedLineBackground': `${color.removed}17`,
      'diffEditor.removedTextBackground': `${color.removed}26`,
    },
  });
}

export const themeName = (isDark: boolean) => `tracefold-${isDark ? 'dark' : 'light'}`;

export const monacoLanguage = (language: LanguageId): string =>
  ({ jsx: 'javascript', tsx: 'typescript' })[language as string] ?? language;

export const sharedOptions = {
  automaticLayout: true,
  fontFamily: "'JetBrains Mono Variable', monospace",
  fontSize: 14,
  lineHeight: 22,
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  padding: { top: 12, bottom: 12 },
  renderLineHighlight: 'none',
  // Let the page scroll once the editor reaches its own end.
  scrollbar: {
    alwaysConsumeMouseWheel: false,
    vertical: 'auto',
    verticalScrollbarSize: 10,
    horizontalScrollbarSize: 10,
  },
  overviewRulerLanes: 0,
  overviewRulerBorder: false,
  hideCursorInOverviewRuler: true,
} satisfies monaco.editor.IEditorOptions;

export { monaco };
