# Gefera

A D&D 5e companion app for the phone: campaigns, characters, inventory and stashes, spell slots and other
resources, notes, and a printable character sheet. Named after Old English *gefēra*, "companion, fellow
traveller".

## Stack

- **Web app:** Next.js with static export. One codebase for every platform.
- **Android and Windows:** Tauri 2 wraps the static export. The same build runs in a plain browser.
- **Storage:** IndexedDB through Dexie. **Styling:** SCSS modules. **UI text:** i18next. **Tests:** Vitest.
- **Rules:** D&D 5e 2014 first. Every content entry carries an edition so 2024 can be added later.
- **Language:** English only, but all UI text goes through translation keys. UI text uses UK spelling (armour,
  colour); code identifiers don't have to.

## Non-negotiables

1. **Only the SRD ships with the app.** The SRD 5.1 (CC-BY-4.0, attribution shown in the app) is the core rules.
   Other books are packs imported on the device, built outside this repository and never committed here. No book
   text in code, tests, comments or docs: cite an SRD page, or give a book page number without quoting it.
2. **Data and rules are separate from the app.** Content is data (packs), rules logic is pure functions with
   tests. No content-specific code paths for one class or item when the data model can express it.
3. **Platform code stays in `src/platform/`.** Only that folder imports `@tauri-apps/*` or touches
   browser-only storage and file APIs, so the same UI runs in Tauri and in a plain browser.

## Code

- **Build what was asked, and build it properly.** No features, abstractions or error handling beyond the
  request, and no shortcuts that force a rewrite later.
- **Strict TypeScript, no `any`.** `strict`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` stay on.
  If a third-party type forces an `any`, narrow it at the boundary.
- **Minimal comments.** Only a short one-liner where the code would otherwise look wrong, deviates from the
  expected approach, or has a known limitation.
- **Keep code tight:** no unused parameters, try/catch only around the call that can throw, no `eslint-disable`
  (fix the root cause).
- **Pure logic in small pure functions**, separate from I/O and app glue, with tests next to it (`*.test.ts`).
- **All colours, fonts and spacing come from the token file**, light and dark. No hard-coded colours in components.
- **UI text is short and plain**: no em dashes, semicolons, parenthetical asides, jargon or instruction lines.
- **Errors always reach the user** through the app's own error message: no silent failures, no `window.alert`.
- **Never change** the app identifier, `useHttpsScheme` or the other settings listed in `docs/build.md`: they
  move the stored data.

## Dependencies

Check the version exists before pinning it (`pnpm view <pkg> versions`), pin to a minor (`^x.y.z`) and commit the
lockfile. Never update dependencies as a side effect. The exception is `typescript`, pinned `~6.0.x` because
typescript-eslint caps it below 6.1 (see `docs/lessons.md`).

## Gates

Before calling something done, all of these pass:

- `pnpm typecheck`
- `pnpm lint`
- `pnpm build`
- `pnpm test`

Commit messages: a one-line conventional-commit subject (`feat(<scope>): ...`, `fix: ...`, `docs: ...`,
`chore: ...`).

## Testing the Tauri app

- Set `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222` before starting the Windows app to get
  a Chrome DevTools Protocol endpoint (`http://127.0.0.1:9222/json`).
- `window.__TAURI_INTERNALS__.invoke('<command>', {...})` calls a Rust command directly.

## Docs

- `docs/build.md`: build, sign and install commands for browser, Windows and Android.
- `docs/design/layout.md`: the layout guide every screen follows.
- `docs/lessons.md`: generalizable lessons.
- `docs/examples/`: an example pack.
