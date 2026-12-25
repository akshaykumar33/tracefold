import type { ComponentProps } from 'react';

const base =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-semibold whitespace-nowrap transition-[color,background-color,border-color,box-shadow,transform] duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55';

const variants = {
  primary:
    'bg-accent text-on-accent shadow-raised enabled:hover:bg-accent-hover enabled:hover:shadow-float',
  secondary:
    'border border-line-strong bg-surface text-ink enabled:hover:border-ink enabled:hover:bg-sunken',
  danger: 'border border-danger bg-surface text-danger enabled:hover:bg-danger-wash',
};

type Variant = keyof typeof variants;

/** For links that should look like buttons. */
export const buttonClass = (variant: Variant = 'primary') =>
  `${base} ${variants[variant].replaceAll('enabled:', '')}`;

export function Button({
  variant = 'secondary',
  className = '',
  ...props
}: ComponentProps<'button'> & { variant?: Variant }) {
  return (
    <button type="button" className={`${base} ${variants[variant]} ${className}`} {...props} />
  );
}
