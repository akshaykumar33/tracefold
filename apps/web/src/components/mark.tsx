/** One ribbon, folded into a T. It needs cobalt behind it: pass `bg-cobalt` elsewhere. */
export function Mark({ className = 'size-7' }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 32 32" className={className}>
      <path fill="#fbfcff" d="M3 5h26l-8.5 8.5H3z" />
      <path fill="#ffdc2e" d="M12 13.5h8.5V28H12z" />
      <path fill="#ffa3b8" d="M20.5 13.5 29 5v8.5L20.5 22z" />
    </svg>
  );
}
