# Changelog

All notable changes are listed here, following [Keep a Changelog](https://keepachangelog.com/).
While the version starts with 0, any release may change the API or the database.

## Unreleased

### Added

- An accepted refactoring can be downloaded as a patch.
- A third refactoring mode, `assisted`, adds clearer variable names and missing docstrings suggested by
  a language model from OpenAI or Anthropic. The same checks confirm them, and the rules are used alone if
  they fail. It sends source to that company, so it is off until you set `AI_ASSIST_PROVIDER` and give the
  worker an API key.

## 0.2.0 - 2026-12-26

A new look for the whole product, and a security fix for forms. There are no changes to the API or the
database.

### Added

- Three sheets that fold open on the landing page, one for each kind of evidence.
- Dropping a file onto the analyzer opens it.
- The landing page shows four screens of the product, and what works for each language.
- A menu for the main pages on small screens, and links to the project in the footer.
- The command palette finds recent reports and single settings, understands related words such as
  "billing", and starts with what you used last.
- A picture of each theme in the header, and the theme as a switch in the footer.

### Changed

- A new identity: logo, colours, type and icons.
- Lists, menus, dialogs and the command palette are redesigned. Roles are explained in the list, and
  workspaces are switched from the account menu.
- The dark theme is a neutral near-black with a quiet header and footer, instead of navy and cobalt.
  The light theme's greys are calmer too.

### Fixed

- The landing page could keep showing an old picture of the product after an update.
- A form sent before the page had finished loading could put a password in the address. Forms now
  wait until the page is ready, and never send their fields in the address.

## 0.1.0 - 2026-12-26

The first preview, to run on your own computer. Nothing is hosted. Payments, OAuth sign-in and any
estimate of whether AI wrote the code are not included.

### Added

- Analysis of Python, JavaScript, JSX, TypeScript and TSX: structure metrics and rule findings.
- Authorship evidence that separates declared, recorded, estimated and unknown lines.
- Verified Python refactoring in `minimal` and `idiomatic` modes, with accept and reject.
- Encrypted source storage that expires, and erasure on request.
- Anonymous sessions with their own isolated workspace.
- Accounts with email confirmation, password reset and two-factor sign-in.
- Report history, and work done before signing up is kept.
- Organizations with invitations, six roles and an audit log.
- Plans with monthly allowances and seats, a trial for organizations, usage on the workspace and
  analyzer pages, a pricing page, and a command to set a plan.
- Custom roles, which can never allow more than whoever hands them out has.
- API keys that expire, for reading or for submitting too, and a guide to the API.
- A command palette for pages, workspaces and themes, on Ctrl+K or ⌘K.
- A versioned HTTP API with an OpenAPI document.
- Landing, analyzer, report, language and methodology pages, in light and dark themes.
- Landing page demos built on the bundled example: layers of evidence, declaring lines, and a checked
  refactoring.
