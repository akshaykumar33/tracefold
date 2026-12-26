'use client';

import { Select as Base } from '@base-ui/react/select';
import type { ReactNode } from 'react';
import { CaretUpDownIcon, CheckIcon } from './icons';

export interface Option<Value extends string> {
  value: Value;
  label: string;
  /** A second line in the list. It is not repeated in the closed control. */
  hint?: ReactNode;
}

interface SelectProps<Value extends string> {
  label: string;
  /** For a control whose surroundings already show what it is for. */
  hideLabel?: boolean;
  value: Value;
  onChange: (value: Value) => void;
  options: readonly Option<Value>[];
  /** Options with a heading of their own, below the rest. */
  more?: { label: string; options: readonly Option<Value>[] } | undefined;
  disabled?: boolean;
  describedBy?: string;
  className?: string;
}

function Item({ value, label, hint }: Option<string>) {
  return (
    <Base.Item value={value} className="menu-item grid grid-cols-[1rem_1fr] gap-x-2.5 py-2">
      <Base.ItemIndicator className="col-start-1 row-start-1 self-center">
        <CheckIcon weight="bold" aria-hidden className="size-4" />
      </Base.ItemIndicator>
      <Base.ItemText className="col-start-2 row-start-1">{label}</Base.ItemText>
      {hint && <span className="menu-hint col-start-2 max-w-72 text-xs text-pretty">{hint}</span>}
    </Base.Item>
  );
}

/**
 * A pop-up list that opens over its own value, with the current choice under
 * the pointer. Arrow keys, typing ahead and Escape come from Base UI.
 */
export function Select<Value extends string>(props: SelectProps<Value>) {
  const { label, hideLabel, value, onChange, options, more, disabled, describedBy } = props;
  return (
    <Base.Root
      items={[...options, ...(more?.options ?? [])]}
      value={value}
      onValueChange={(next) => next !== null && onChange(next)}
      {...(disabled !== undefined && { disabled })}
      modal={false}
    >
      {!hideLabel && <Base.Label className="mb-1.5 block text-sm font-medium">{label}</Base.Label>}
      <Base.Trigger
        aria-label={hideLabel ? label : undefined}
        aria-describedby={describedBy}
        className={`control flex min-h-11 items-center justify-between gap-3 pr-2.5 pl-3.5 text-left text-sm font-medium select-none ${props.className ?? 'w-full'}`}
      >
        <Base.Value className="truncate" />
        <Base.Icon className="grid size-5 shrink-0 place-items-center rounded-[5px] bg-accent text-on-accent">
          <CaretUpDownIcon weight="bold" aria-hidden className="size-3.5" />
        </Base.Icon>
      </Base.Trigger>
      <Base.Portal>
        <Base.Positioner sideOffset={6} className="z-20 outline-none select-none">
          <Base.Popup className="menu min-w-(--anchor-width) data-[side=none]:min-w-[calc(var(--anchor-width)+1.75rem)]">
            <Base.List className="max-h-(--available-height) overflow-y-auto p-1.5">
              {options.map((option) => (
                <Item key={option.value} {...option} />
              ))}
              {more && more.options.length > 0 && (
                <Base.Group>
                  <Base.Separator className="mx-2.5 my-1.5 h-px bg-line" />
                  <Base.GroupLabel className="menu-heading">{more.label}</Base.GroupLabel>
                  {more.options.map((option) => (
                    <Item key={option.value} {...option} />
                  ))}
                </Base.Group>
              )}
            </Base.List>
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
