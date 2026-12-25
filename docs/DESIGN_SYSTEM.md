# Design system

The intended character is exact, quiet and forensic. Tokens are in `apps/web/src/app/globals.css`.

- **Colour.** Cool green-grey neutrals with one pine accent. Each token is a `light-dark()` pair.
- **Authorship.** Amber is declared AI, pine is declared human, and hatching is unknown. Unknown is
  never a solid colour, because that would look like an answer. Always add text.
- **Type.** Schibsted Grotesk, and JetBrains Mono for code and numbers. Use only the scale's sizes.
- **Shape.** One radius, 6 px. Borders separate areas. There are no shadows.
- **Motion.** Colour transitions of 150 ms. Nothing moves for decoration.

## Components

`Button`, `Notice`, `SiteShell`, `CodeEditor` and `DiffViewer` are in `apps/web/src/components`. Use
native elements first: the confirmation is a `<dialog>`, choices are radio buttons.

Monaco needs literal hex values, so its palette in `monaco.ts` repeats some tokens. Change both.

## Accessibility

- Meet WCAG 2.2 AA. axe runs on every page in both themes.
- Controls are at least 44 px tall, except line links inside findings (36 px).
- Focus is always visible, and moves to the report heading when results replace the waiting screen.
- Small and touch screens get a plain text area instead of Monaco.
- Errors say what happened and what to do, next to the field when there is one.
