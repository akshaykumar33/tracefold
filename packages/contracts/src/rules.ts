import type { Transformation } from './report';

/** Wording for the rule ids that reports carry. */
export const findingRules: Record<string, { title: string; advice: string }> = {
  'high-complexity': {
    title: 'Many paths through one function',
    advice: 'Each path needs its own test. Splitting the function by responsibility reduces them.',
  },
  'deep-nesting': {
    title: 'Deeply nested control flow',
    advice: 'Returning early for the exceptional cases keeps the main path at one level.',
  },
  'long-function': {
    title: 'Long function',
    advice: 'Look for a block that could be named and extracted.',
  },
  'many-parameters': {
    title: 'Many parameters',
    advice: 'Parameters that always travel together often belong in one type.',
  },
  'duplicate-block': {
    title: 'Repeated block',
    advice: 'The same tokens appear earlier in the file. Consider sharing one implementation.',
  },
  'unreachable-code': {
    title: 'Code that can never run',
    advice:
      'It follows a statement that always leaves the block. Remove it, or fix the exit above.',
  },
  'swallowed-exception': {
    title: 'Error silently ignored',
    advice: 'Handle the error, record it, or let it propagate so failures stay visible.',
  },
  'bare-except': {
    title: 'Catches every exception',
    advice: 'This also catches KeyboardInterrupt and SystemExit. Name the exceptions you expect.',
  },
  'mutable-default': {
    title: 'Mutable default argument',
    advice: 'The default is created once and shared by every call. Default to None instead.',
  },
  'none-equality': {
    title: 'None compared with ==',
    advice: 'A class can override ==. Use "is None" to test for None itself.',
  },
  'unused-import': {
    title: 'Import that is never used',
    advice: 'Remove it, unless it is re-exported or imported for its side effects.',
  },
  'loose-equality': {
    title: 'Comparison that converts types',
    advice: 'Use === or !== so values of different types are never treated as equal.',
  },
  'var-declaration': {
    title: 'Function-scoped variable',
    advice: 'Use const or let, which are scoped to the block they appear in.',
  },
  'debugger-statement': {
    title: 'Debugger statement',
    advice: 'Remove it before this code ships; it pauses execution when dev tools are open.',
  },
  'nested-ternary': {
    title: 'Nested conditional expression',
    advice: 'An if statement or a lookup is usually easier to read.',
  },
};

export const transformationRules: Record<
  string,
  { title: string; reason: string; safety: Transformation['safety'] }
> = {
  'return-condition': {
    title: 'Return the condition directly',
    reason: 'Returning True or False from an if repeats what the condition already says.',
    safety: 'equivalent',
  },
  'unnest-else': {
    title: 'Remove the else after an exit',
    reason: 'Every earlier branch leaves the block, so the else body can sit one level up.',
    safety: 'equivalent',
  },
  'merge-nested-if': {
    title: 'Combine nested conditions',
    reason: 'The inner if is the only thing inside the outer one, so "and" means the same.',
    safety: 'equivalent',
  },
  'remove-unreachable': {
    title: 'Remove code that cannot run',
    reason: 'It follows a return, raise, break or continue in the same block.',
    safety: 'equivalent',
  },
  'remove-pass': {
    title: 'Remove a redundant pass',
    reason: 'pass is only needed when a block would otherwise be empty.',
    safety: 'equivalent',
  },
  'negated-operator': {
    title: 'Use "not in" or "is not"',
    reason: 'The dedicated operator reads in the order it is evaluated.',
    safety: 'equivalent',
  },
  'plain-string': {
    title: 'Drop the f prefix',
    reason: 'The string has no placeholders.',
    safety: 'equivalent',
  },
  'rename-local': {
    title: 'Give a variable a clearer name',
    reason: 'Only this function can see it, and every use was renamed.',
    safety: 'equivalent',
  },
  'add-docstring': {
    title: 'Describe the function',
    reason: 'A language model wrote this sentence. Check that it is true.',
    safety: 'needs_review',
  },
  'none-identity': {
    title: 'Compare None by identity',
    reason: 'Differs from == only when a class overrides equality, as NumPy arrays do.',
    safety: 'needs_review',
  },
  'remove-unused-import': {
    title: 'Remove an unused import',
    reason:
      'Check that nothing imports this name from here and that importing has no side effects.',
    safety: 'needs_review',
  },
};
