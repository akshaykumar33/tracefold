export interface Command {
  label: string;
  kind: string;
  run: () => unknown;
}

const words = (text: string) => text.toLowerCase().split(/\s+/).filter(Boolean);

/** Every typed word must start a word of the command, in any order. */
export function matchCommands(commands: Command[], query: string): Command[] {
  const typed = words(query);
  return commands.filter(({ label, kind }) => {
    const known = words(`${label} ${kind}`);
    return typed.every((start) => known.some((word) => word.startsWith(start)));
  });
}
