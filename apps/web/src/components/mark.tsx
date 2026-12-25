/** Two offset sheets: the folded page the name refers to. */
export function Mark({ className = 'size-5' }: { className?: string }) {
  return (
    <span aria-hidden className={`relative block ${className}`}>
      <span className="absolute top-0 left-0 h-4/5 w-3/5 rounded-[12%] bg-declared" />
      <span className="absolute right-0 bottom-0 h-4/5 w-3/5 rounded-[12%] bg-accent" />
    </span>
  );
}
