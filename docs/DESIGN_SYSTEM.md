# Design system

The product looks like carbon-copy forms: the same code on a white, a canary and a pink sheet, each
holding one kind of evidence. Tokens are in `apps/web/src/app/globals.css`.

- **Colour.** Cobalt is the brand and the only accent. The page is a pale cool grey, or a
  neutral near-black in the dark theme. Each token is a `light-dark()` pair. `accent` is for text
  and lines, `fill` goes behind `on-fill` text.
- **Evidence.** Canary is declared AI, carnation is findings, green is a check that passed, and
  hatching is unknown. Unknown is never a solid colour, because that would look like an answer.
  Always add text. Do not use canary or carnation for anything else.
- **Header, footer and landing page.** `chrome` is cobalt in the light theme and the page colour in the
  dark one, where a large blue area glares.
- **Coloured areas.** `on-cobalt`, `on-canary` and `on-carnation` set the background and every token
  inside it. A native dialog or popover inside one needs `own-paper` to go back to the theme.
- **Type.** Mona Sans, wide and heavy for headings, and Geist Mono for code. Use only the scale's
  sizes.
- **Shape.** Paper is cut square, controls have 8 px corners, and what floats has 14 px. Small marks
  inside a control use 5 to 10 px.
- **Depth.** `shadow-raised` for panels and `shadow-float` for the one thing a screen is about. Both
  are tinted with the page colour. Never add a glow.
- **Icons.** Phosphor, exported from `components/icons.ts` one file at a time so that only the icons
  in use are bundled.
- **Motion.** Movement has to explain something: where a layer came from, what a refactoring removed,
  or that the worker is busy. Use springs from `motion/react` for anything a person can interrupt,
  and CSS scroll timelines for anything tied to scrolling. Animate only transforms and opacity.
- **Reduced motion.** `MotionConfig` in `providers.tsx` stops movement by Motion, and `globals.css`
  stops the rest. The page must make sense without either.

## Components

`Button`, `Field`, `Select`, `Notice`, `Skeleton`, `Monogram`, `Mark`, `ThemeMenu`, `ThemeSwitch`,
`SiteShell`, `CodeEditor` and `DiffViewer` are in `apps/web/src/components`. Use native elements
first: the confirmation is a `<dialog>`, choices are radio buttons. The exceptions are `Select` and
the account menu, which use Base UI for the keyboard and typing ahead. `Select` can give each option
a hint and add a second, titled group.

Everything that floats is a `menu`: frosted, and solid when the system asks for less transparency.
Rows in it are a `menu-item`, filled with the accent when highlighted. `pop` makes a native dialog or
popover arrive the same way. `control` is the border and states of anything typed or chosen in.

The utilities `panel`, `choice`, `skeleton`, `hatched` and `link` are in `globals.css`. A `choice` is a
label around a radio button that needs an explanation. A skeleton keeps the shape of what is coming.

The folding sheets on the landing page are drawn with Three.js in `paper-scene.ts`. It loads after the
page, draws only while something moves, and falls back to `papers.png`, which the screenshots command
makes.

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
