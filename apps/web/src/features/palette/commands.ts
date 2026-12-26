import type { Icon } from '@phosphor-icons/react';

export interface Command {
  /** Stable, because the ones used last are remembered by it. */
  id: string;
  icon: Icon;
  label: string;
  kind: string;
  /** Said beside the label. */
  hint?: string | undefined;
  /** Other words people may look for. */
  keywords?: string;
  isCurrent?: boolean;
  /** Only offered once something is typed, to keep the first list short. */
  isDeep?: boolean;
  run: () => unknown;
}

type Findable = Pick<Command, 'id' | 'label' | 'kind' | 'keywords' | 'isDeep'>;

const words = (text: string) => text.toLowerCase().split(/\s+/).filter(Boolean);
const startsAll = (typed: string[], text: string) => {
  const known = words(text);
  return typed.every((start) => known.some((word) => word.startsWith(start)));
};

/**
 * Every typed word must start a word of the command, in any order. Commands
 * that match by name come before those that match by a related word. With
 * nothing typed, the ones used last come first.
 */
export function matchCommands<Item extends Findable>(
  commands: Item[],
  query: string,
  recent: string[] = [],
): Item[] {
  const typed = words(query);
  if (typed.length === 0) {
    const used = recent.flatMap((id) => commands.find((command) => command.id === id) ?? []);
    return [
      ...used.map((command) => ({ ...command, kind: 'Recent' })),
      ...commands.filter((command) => !command.isDeep && !used.includes(command)),
    ];
  }
  const byName = commands.filter(({ label }) => startsAll(typed, label));
  const byWord = commands.filter(
    (command) =>
      !byName.includes(command) &&
      startsAll(typed, `${command.label} ${command.kind} ${command.keywords ?? ''}`),
  );
  return [...byName, ...byWord];
}

/** Splits a label into the parts that were typed and the parts that were not. */
export function markTyped(label: string, query: string): { text: string; isTyped: boolean }[] {
  const typed = words(query);
  return label.split(/(\s+)/).flatMap((word) => {
    const length = Math.max(
      0,
      ...typed.filter((start) => word.toLowerCase().startsWith(start)).map((start) => start.length),
    );
    return [
      { text: word.slice(0, length), isTyped: true },
      { text: word.slice(length), isTyped: false },
    ].filter(({ text }) => text);
  });
}

const RECENT = 'palette-recent';

export function readRecent(): string[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(RECENT) ?? '[]');
    return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function rememberCommand(id: string): void {
  try {
    const others = readRecent().filter((other) => other !== id);
    localStorage.setItem(RECENT, JSON.stringify([id, ...others].slice(0, 3)));
  } catch {
    // Storage can be full or turned off. The palette works without it.
  }
}
