'use client';

import { useEffect, useRef } from 'react';
import { useIsDark } from '@/lib/browser-state';
import { monaco, sharedOptions, themeName } from './monaco';

/** Refactoring is Python-only today, so the language is fixed. */
export default function DiffViewer({ original, modified }: { original: string; modified: string }) {
  const container = useRef<HTMLDivElement>(null);
  const isDark = useIsDark();

  useEffect(() => {
    if (!container.current) return;
    const viewer = monaco.editor.createDiffEditor(container.current, {
      ...sharedOptions,
      readOnly: true,
      renderOverviewRuler: false,
      originalEditable: false,
      renderSideBySide: true,
      // Falls back to one column when two would be too narrow to read.
      useInlineViewWhenSpaceIsLimited: true,
      renderSideBySideInlineBreakpoint: 760,
      hideUnchangedRegions: { enabled: true },
    });
    const models = [original, modified].map((text) => monaco.editor.createModel(text, 'python'));
    const [before, after] = models;
    if (before && after) viewer.setModel({ original: before, modified: after });
    // The diff editor does not pass its own label options on to its panes.
    viewer.getOriginalEditor().updateOptions({ tabFocusMode: true, ariaLabel: 'Submitted code' });
    viewer.getModifiedEditor().updateOptions({ tabFocusMode: true, ariaLabel: 'Proposed code' });
    return () => {
      viewer.dispose();
      for (const model of models) model.dispose();
    };
  }, [original, modified]);

  useEffect(() => monaco.editor.setTheme(themeName(isDark)), [isDark]);

  return <div ref={container} className="h-full" />;
}
