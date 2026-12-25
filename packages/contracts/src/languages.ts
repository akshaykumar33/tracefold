import { z } from 'zod';

/**
 * What Tracefold can actually do per language. The worker's adapters are tested
 * against the JSON generated from this file, so neither side can overclaim.
 */
export const languageIdSchema = z.enum(['python', 'javascript', 'jsx', 'typescript', 'tsx']);
export type LanguageId = z.infer<typeof languageIdSchema>;

export const languageCapabilitySchema = z.object({
  id: languageIdSchema,
  label: z.string(),
  extensions: z.array(z.string()),
  parser: z.string(),
  analysis: z.boolean(),
  refactoring: z.boolean(),
  /** True only once a model for this language has passed its release thresholds. */
  detection: z.boolean(),
});
export type LanguageCapability = z.infer<typeof languageCapabilitySchema>;

const treeSitterLanguage = (
  id: LanguageId,
  label: string,
  extensions: string[],
  grammar: string,
): LanguageCapability => ({
  id,
  label,
  extensions,
  parser: `tree-sitter (${grammar})`,
  analysis: true,
  refactoring: false,
  detection: false,
});

export const languages: readonly LanguageCapability[] = [
  {
    id: 'python',
    label: 'Python',
    extensions: ['.py', '.pyi'],
    parser: 'CPython ast + LibCST',
    analysis: true,
    refactoring: true,
    detection: false,
  },
  treeSitterLanguage('javascript', 'JavaScript', ['.js', '.mjs', '.cjs'], 'javascript'),
  treeSitterLanguage('jsx', 'JavaScript JSX', ['.jsx'], 'javascript'),
  treeSitterLanguage('typescript', 'TypeScript', ['.ts', '.mts', '.cts'], 'typescript'),
  treeSitterLanguage('tsx', 'TypeScript TSX', ['.tsx'], 'tsx'),
];

/** Languages on the roadmap. Submitting them returns `unsupported_language`. */
export const plannedLanguages: readonly string[] = [
  ...['Java', 'C', 'C++', 'C#', 'Go', 'Rust', 'Kotlin', 'Swift', 'PHP', 'Ruby', 'Dart', 'Scala'],
  ...['Clojure', 'ClojureScript', 'R', 'SQL', 'Bash', 'PowerShell', 'Lua', 'Elixir', 'Haskell'],
  ...['Julia', 'MATLAB', 'Solidity', 'HTML', 'CSS', 'SCSS', 'Vue', 'Svelte', 'YAML', 'JSON'],
  ...['Terraform', 'Dockerfile'],
];

export function languageForFilename(filename: string): LanguageCapability | undefined {
  const name = filename.toLowerCase();
  return languages.find(({ extensions }) => extensions.some((suffix) => name.endsWith(suffix)));
}
