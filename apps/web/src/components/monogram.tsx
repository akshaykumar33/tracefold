/** The first letters of a name, for telling people and workspaces apart at a glance. */
export function Monogram({ name, className = '' }: { name: string; className?: string }) {
  const letters = name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => [...word][0] ?? '')
    .join('')
    .toUpperCase();
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-[28%] bg-(--sheet-accent-wash) font-bold text-(--sheet-ink) ${className}`}
    >
      {letters}
    </span>
  );
}
