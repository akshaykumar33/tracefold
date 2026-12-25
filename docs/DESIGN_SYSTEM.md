# Design system

The intended character is exact, tactile and forensic: layers of evidence laid over code. Tokens are in `apps/web/src/app/globals.css`.

- **Colour.** Cool green-grey neutrals with one pine accent. Each token is a `light-dark()` pair.
- **Authorship.** Amber is declared AI, pine is declared human, and hatching is unknown. Unknown is
  never a solid colour, because that would look like an answer. Always add text.
- **Type.** Schibsted Grotesk, and JetBrains Mono for code and numbers. Use only the scale's sizes.
- **Shape.** 9 px for controls and 16 px for the panels that hold them. Small marks inside a control
  use 4 or 6 px.
- **Depth.** `shadow-raised` for panels and `shadow-float` for the one thing a screen is about. Both
  are tinted with the page colour. Never add a glow.
- **Motion.** Movement has to explain something: where a layer came from, what a refactoring removed,
  or that the worker is busy. Use springs from `motion/react` for anything a person can interrupt,
  and CSS scroll timelines for anything tied to scrolling. Animate only transforms and opacity.
- **Reduced motion.** `MotionConfig` in `providers.tsx` stops movement by Motion, and `globals.css`
  stops the rest. The page must make sense without either.

## Components

`Button`, `Field`, `Notice`, `Skeleton`, `Mark`, `SiteShell`, `CodeEditor` and `DiffViewer` are in
`apps/web/src/components`. Use native elements first: the confirmation is a `<dialog>`, choices are
radio buttons.

The utilities `panel`, `choice`, `skeleton`, `hatched` and `link` are in `globals.css`. A `choice` is a
label around a radio button that needs an explanation. A skeleton keeps the shape of what is coming.

The landing page demos are in `features/home`. They show the product's own example and the results it
really returns, listed in `sample.ts`. Change that file when the example or the rules change, and run
`pnpm --filter @tracefold/web screenshots` after changing the report.

An element with a `view()` timeline follows its nearest scroll container, and `overflow: hidden`
makes one. Use `overflow: clip` around it.

Monaco needs literal hex values, so its palette in `monaco.ts` repeats some tokens. Change both.

## Accessibility

- Meet WCAG 2.2 AA. axe runs on every page in both themes.
- Controls are at least 44 px tall, except line links inside findings (36 px).
- Focus is always visible, and moves to the report heading when results replace the waiting screen.
- Small and touch screens get a plain text area instead of Monaco.
- Errors say what happened and what to do, next to the field when there is one.
