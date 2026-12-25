'use client';

import type { LanguageId, LineRange } from '@tracefold/contracts';
import { type Ref, useEffect, useImperativeHandle, useRef } from 'react';
import { useIsDark } from '@/lib/browser-state';
import { monaco, monacoLanguage, sharedOptions, themeName } from './monaco';

export interface CodeEditorHandle {
  selectedLines: () => LineRange;
  revealLines: (range: LineRange) => void;
}

const NOTHING_DECLARED: readonly LineRange[] = [];

interface CodeEditorProps {
  ref?: Ref<CodeEditorHandle>;
  label: string;
  value: string;
  language: LanguageId;
  /** Omit to make the editor read-only. */
  onChange?: (value: string) => void;
  onSubmit?: () => void;
  declared?: readonly LineRange[] | undefined;
}

const wholeLines = ({ start_line, end_line }: LineRange) =>
  new monaco.Range(start_line, 1, end_line, 1);

export default function CodeEditor(props: CodeEditorProps) {
  const { ref, label, value, language, onChange, onSubmit, declared = NOTHING_DECLARED } = props;
  const container = useRef<HTMLDivElement>(null);
  const editor = useRef<monaco.editor.IStandaloneCodeEditor>(null);
  const highlights = useRef<monaco.editor.IEditorDecorationsCollection>(null);
  const declaredMarks = useRef<monaco.editor.IEditorDecorationsCollection>(null);
  const callbacks = useRef({ onChange, onSubmit });
  const isDark = useIsDark();
  const isReadOnly = !onChange;

  useEffect(() => {
    callbacks.current = { onChange, onSubmit };
  });

  useEffect(() => {
    if (!container.current) return;
    const instance = monaco.editor.create(container.current, {
      ...sharedOptions,
      ariaLabel: label,
      readOnly: isReadOnly,
      domReadOnly: isReadOnly,
      // Tab moves on through the page, unless there is text to indent.
      tabFocusMode: isReadOnly,
    });
    editor.current = instance;
    highlights.current = instance.createDecorationsCollection();
    declaredMarks.current = instance.createDecorationsCollection();
    instance.onDidChangeModelContent((event) => {
      if (!event.isFlush) callbacks.current.onChange?.(instance.getValue());
    });
    instance.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () =>
      callbacks.current.onSubmit?.(),
    );
    return () => {
      instance.getModel()?.dispose();
      instance.dispose();
    };
  }, [label, isReadOnly]);

  useEffect(() => {
    if (editor.current && editor.current.getValue() !== value) editor.current.setValue(value);
  }, [value, label, isReadOnly]);

  useEffect(() => {
    const model = editor.current?.getModel();
    if (model) monaco.editor.setModelLanguage(model, monacoLanguage(language));
  }, [language, label, isReadOnly]);

  useEffect(() => monaco.editor.setTheme(themeName(isDark)), [isDark]);

  useEffect(() => {
    declaredMarks.current?.set(
      declared.map((range) => ({
        range: wholeLines(range),
        options: {
          isWholeLine: true,
          className: 'declared-line',
          linesDecorationsClassName: 'declared-gutter',
        },
      })),
    );
  }, [declared, value]);

  useImperativeHandle(ref, () => ({
    selectedLines: () => {
      const selection = editor.current?.getSelection();
      const start_line = selection?.startLineNumber ?? 1;
      const end_line = selection?.endLineNumber ?? start_line;
      // Dragging to the start of the next line does not mean including it.
      const endsBefore = selection?.endColumn === 1 && end_line > start_line;
      return { start_line, end_line: endsBefore ? end_line - 1 : end_line };
    },
    revealLines: (range) => {
      highlights.current?.set([
        { range: wholeLines(range), options: { isWholeLine: true, className: 'finding-line' } },
      ]);
      editor.current?.revealLinesInCenter(range.start_line, range.end_line);
    },
  }));

  return <div ref={container} className="h-full" />;
}
