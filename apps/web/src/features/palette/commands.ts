import type { Icon } from '@phosphor-icons/react';

export interface Command {
  icon: Icon;
  label: string;
  kind: string;
  run: () => unknown;
}

const words = (text: string) => text.toLowerCase().split(/\s+/).filter(Boolean);

/** Every typed word must start a word of the command, in any order. */
export function matchCommands<Item extends Pick<Command, 'label' | 'kind'>>(
  commands: Item[],
  query: string,
): Item[] {
  const typed = words(query);
  return commands.filter(({ label, kind }) => {
    const known = words(`${label} ${kind}`);
    return typed.every((start) => known.some((word) => word.startsWith(start)));
  });
}
