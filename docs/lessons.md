# Lessons

Generalizable lessons. Feature-specific notes go with the feature's plan, not here.
Lessons that must always be loaded are promoted to `CLAUDE.md`, with the promotion noted here.

- **2026-12-03: Next.js 16 `next dev` writes `AGENTS.md`.** Set `agentRules: false` and
  `experimental.agentUpgrade: false` in `next.config` for a project that doesn't want it
  (`node_modules/next/dist/docs/app/api-reference/config/next-config-js/agentRules.md`). The generated text tells
  agents to commit it; it's tool output, not an instruction.
- **2026-12-03: pnpm 12 has a minimum release age on by default** and silently adds `minimumReleaseAgeExclude`
  entries to `pnpm-workspace.yaml` when you install a release that's too new. Check that file after installing
  a fresh version; `minimumReleaseAgeStrict: true` makes it ask instead.
- **2026-12-03: TypeScript 7 vs typescript-eslint.** Next 16.4+ builds with TS 7, but typescript-eslint 8.x caps
  TypeScript at `<6.1`, so type-aware linting pins TS to 6.0 until it catches up.
- **2026-12-03: Next 16 error boundaries get `retry`** (refreshes the router, then resets) besides `reset`;
  the bundled docs recommend `retry`. Read `node_modules/next/dist/docs/` rather than relying on memory.
- **2026-12-03: Tauri Android apps targeting SDK 35+ are always edge-to-edge** (opt-out disabled from API 36),
  and Tauri 2.13 / wry 0.58 don't handle insets. Web-side fix: `viewport-fit=cover` plus
  `env(safe-area-inset-*)` padding, and a fixed strip behind the transparent status bar so scrolled content
  doesn't run under the icons. Android WebView reports these insets to normal WebViews only from M144
  (developer.android.com, "understand window insets" for WebView).
- **2026-12-03: Next 16 blocks dev requests from other hosts.** Phone dev through `tauri android dev --host`
  needs the PC's address in `allowedDevOrigins` (dev only), or HMR and `/_next/*` get 403s.
- **2026-12-03: `tauri android init` installs all four Android Rust targets** via rustup without asking, even
  if only `aarch64` is used.
- **2026-12-03: Dexie `liveQuery` swallows `DatabaseClosedError`.** A failed database open then looks like an
  endless loading state. Call `await db.open()` at the start of the querier so the real open error reaches
  `observer.error`, and guard a missing `indexedDB` yourself (liveQuery silently skips the querier then).
- **2026-12-03: Android Back in a Tauri 2 app is history-driven.** Tauri's `AppPlugin` calls `webView.goBack()`
  when the WebView can go back, otherwise Android leaves the app; WebView never sends HTML close requests to a
  `<dialog>`. Push a same-URL history entry when a dialog opens (inside the click, for user activation) and
  close it on `popstate`.
- **2026-12-03: Phone dev over Wi-Fi is not a secure context.** `http://<PC-IP>:3000` lacks
  `crypto.randomUUID` and `navigator.storage`; the packaged app on `http://tauri.localhost` has both.
- **2026-12-03: Next 16.x static export on Windows misplaces segment payloads** (vercel/next.js#85374): nested
  routes get `out/<route>/__next.<route>/__PAGE__.txt` instead of `__next.<route>.__PAGE__.txt`, and Tauri serves
  `index.html` for the missing file, so `<Link>` navigation silently hangs. Dev mode and unit tests can't show it:
  always run the production Tauri build before calling navigation done. Gefera works around it with
  `scripts/fix-export-segment-paths.ts`; delete that once the issue is fixed.
- **2026-12-03: Tauri answers missing asset paths with `index.html` and status 200**, not a 404 (observed in
  2.13), so a missing file looks like a successful response to client code.
- **2026-12-03: Saving every valid keystroke stores the values in between.** Typing "31" over 14 saves 3 first,
  so an invalid result must restore the value from when the field was focused, not the last saved one. React
  ignores the blur fired while it removes a focused input, so also restore in an effect cleanup.
- **2026-12-03: A `role="alert"` inserted already filled usually isn't announced** (MDN). Keep a live region in
  the DOM and fill it; for field validation use a polite `role="status"` so typing isn't interrupted.
- **2026-12-03: Tauri's dialog plugin on Android turns extension filters into MIME filters** (plugin-dialog 2.9,
  `DialogPlugin.kt`), which can grey out files another app labelled generically; open without a filter there.
  Picked `content://` files need no fs scope entry: plugin-fs passes URL paths straight to Android.
- **2026-12-03: Driving Windows file dialogs in a test:** UI Automation finds the dialog (`#32770`) but its
  file name box and buttons may not expose Value or Invoke patterns. Find them in the raw view (Edit with id
  `1001` for Save or `1148` for Open, Button `1` or `2`), then send `WM_SETTEXT` and `BM_CLICK` to their window
  handles.
- **2026-12-03: tauri-build doesn't watch the Windows icon.** tauri-build 2.8.0 compiles `icons/icon.ico` (or
  the first `.ico` in `bundle.icon`) into the exe, which is also the default window icon, but emits no
  `cargo:rerun-if-changed` for it. Because it emits other rerun lines, cargo then skips the build script when only
  the icon changed, and the new build keeps the old icon. Add `println!("cargo:rerun-if-changed=icons/icon.ico");`
  to `build.rs`, and check a changed icon by extracting it from the built exe, not by looking at the desktop.
- **2026-12-03: The Windows taskbar shows a cached exe icon for Tauri windows.** A Tauri window only sets a
  small icon (`WM_GETICON ICON_BIG` returns 0), so the taskbar takes the exe's icon from Explorer's icon cache.
  `ie4uinit.exe -show` and a reboot didn't refresh it; stopping Explorer, deleting
  `%LOCALAPPDATA%\IconCache.db` and `%LOCALAPPDATA%\Microsoft\Windows\Explorer\iconcache_*.db`, and starting
  Explorer did.
- **2026-12-03: Sass rewrites 8-digit hex whenever it evaluates the value.** A colour like `#1d1a1680` comes out
  as `rgba(...)` from a variable, a map, `#{}` interpolation or an ordinary property value (sass 1.108). Only a
  hex written literally inside a custom property's value is kept as written, so write the colour sets in
  `tokens.scss` that way.
- **2026-12-03: `next/font/google` downloads every subset.** The loader fetches every `@font-face` file in
  Google's CSS response; `subsets` only picks which files get a preload tag (`findFontFilesInCss` in
  `next/dist/compiled/@next/font/dist/google/find-font-files-in-css.js`, called from `loader.js`). With
  `preload: false` it can be left out.
- **2026-12-04: `data-tauri-drag-region` only drags on the element itself.** A bare attribute (or `"true"`) starts
  a drag only when the mousedown target is that element, so clicks on its text or icons do nothing. `"deep"` makes
  the whole subtree drag; buttons, links and other clickable elements inside still block it unless they carry the
  attribute themselves (`tauri-2.13.0/src/window/scripts/drag.js`, `isDragRegion`).
- **2026-12-04: `@use 'tokens'` in a Sass module copies all token CSS into it.** Sass emits a used module's CSS
  wherever it is used, so every component module would carry the whole token file (about 12 KB with sass
  1.108), and CSS modules in pure mode reject its plain `:root` rules
  (`next/dist/build/webpack/config/blocks/css/loaders/modules.js`). Values that media queries need live in a
  variables-only partial (`_breakpoints.scss`).
- **2026-12-04: Next 16 Back lands at the top of the previous page.** On a history traversal Next renders the
  route's loading state first, so the browser's own scroll restore is applied to a short page and clamps to 0;
  Next itself does no scroll handling on traversals (`restore-reducer.js`, `scrollRef: null`). Restoring needs our
  own per-entry positions (Navigation API `currentEntry.key`), applied after the page swaps in, with
  `history.scrollRestoration = 'manual'`.
- **2026-12-04: Resizing an undecorated Tauri window on Windows** happens from the 1 px border and ~7 px of
  invisible frame outside it on the sides and bottom, not from inside the page; the top is only a 5 px strip
  inside the page (tao#1170). Probe it with `WindowFromPoint` plus `WM_NCHITTEST` from a per-monitor-DPI-aware
  process; never drive the mouse or move windows on a machine someone is using.
- **2026-12-04: `hyphens: auto` doesn't help made-up names.** It only hyphenates at the language dictionary's
  break points, so fantasy names get a hyphen at some breaks and none at others, and headless Edge added none at
  all. To bound a long name, clamp it to a line count with an ellipsis instead (`-webkit-line-clamp` on an inner
  span, so the focus ring on the button around it isn't clipped).
- **2026-12-04: Focus into an element taller than the viewport scrolls it to the very top.** A sticky bar then
  covers its top edge and focus ring; give the focusable element itself a `scroll-margin-block-start` (bar height
  plus ring plus about 1 px for fractional layout). If its top is already scrolled past while its bottom is below
  the viewport, the browser doesn't scroll at all (the "nearest" rule), which CSS can't change.
- **2026-12-04: React 19 clears every attribute on `<html>` when it mounts it instead of hydrating it.**
  `acquireSingletonInstance` removes all attributes of the `html`, `head` and `body` singletons before setting its
  own props (Next 16.5's `compiled/react-dom/cjs/react-dom-client.development.js`), which happens when
  `global-error` replaces the root layout; hydration keeps them. Anything a pre-paint `<head>` script sets on the
  root must be set again in a layout effect (Gefera: `LooksSync`, `TitleBar`).
- **2026-12-04: A Tauri plugin command without a Rust handler goes to the plugin's Kotlin class on Android.**
  `plugin:<name>|<command>` first tries the plugin's Rust invoke handler; when nothing handles it, mobile calls the
  registered Android plugin with the command in lowerCamelCase (`set_theme` becomes `setTheme`) and desktop rejects
  it as not found (`tauri-2.13.0/src/webview/mod.rs`, `on_message`). So an app's own Android bridge needs only a Rust
  `Builder` whose `setup` calls `register_android_plugin`, an `InlinedPlugin` in `build.rs` for the permission, and
  a capability with `"platforms": ["android"]`. The Kotlin class must be public with `@TauriPlugin` (and its argument
  class `@InvokeArg`), or release R8 drops it (tauri-android `consumer-rules.pro`). Plugin `load()` and commands run
  on the main thread: wry dispatches them through a pipe on the main looper (wry 0.58.2
  `src/android/binding.rs`, `onFirstActivityCreateWry`).
- **2026-12-04: A Tauri Android plugin outlives the activity it was built with.** Plugins sit in the process-wide
  `object PluginManager` (`tauri-2.13.0/mobile/android/.../plugin/PluginManager.kt`) and are built once with the
  first activity, while the lifecycle hooks (`onResume(activity)`, `onPause(activity)`) pass the current one. When
  Android recreates the activity in the same process, a plugin holding its constructor's `activity` styles or
  leaks the old window. Keep a `WeakReference` to the activity and replace it in `onResume(activity)`.
- **2026-12-05: Digit height differs a lot between display fonts; measure, then let the eye decide.** Two fonts at
  the same `font-size` can draw digits 20% apart in height, and old-style figures (0, 1, 2 at x-height, others
  dropping below the line) look smaller still. `font-variant-numeric: lining-nums` only helps when the font has an
  `lnum` feature. Measured ink height didn't match what looked right (it suggested only one of three fonts needed
  scaling), so a slider page with the real fonts and the eye set the per-font scale. Compensate `line-height` by
  the same factor so the scaled text doesn't grow its field.
- **2026-12-05: Restoring scroll across a loading state: hold the target, and only a scrollable page's scroll is
  the user's.** When the tall old page is replaced by a short loading state, the browser clamps `scrollTop` and
  fires a scroll event nobody asked for; treating it as the user's position saves 0. A page that can't scroll
  (`scrollHeight <= clientHeight`) can't be scrolled by the user, so that event never counts. Watch both child
  swaps (MutationObserver) and size changes (ResizeObserver) to know when the target becomes reachable, start the
  ResizeObserver only at the swap (its first report would move the old page), and connect it before applying, so a
  restore that finishes at once also disconnects it. In headless tests, Dexie keeps a live query cached for 3 s
  after its last subscriber, which can hide a slow load.
- **2026-12-05: The React Compiler's `react-hooks/refs` lint rule is conservative about render paths**
  (eslint-plugin-react-hooks 7.1.1). It flagged a ref callback built by a helper function called during render,
  closures created inside a render helper that call a function touching a ref, and every `props.x` read in a
  component whose `props` object holds a ref (`props.inputRef`). What passed: ref objects passed straight to
  `ref`, ref-touching handlers passed as props to small child components, and destructured props.
- **2026-12-05: Don't save in `pagehide` or `visibilitychange`; save before the page goes.** Headless Brave fires
  `pagehide` then `visibilitychange` (hidden) on reload and on tab close, but a Dexie update started there was lost
  both times, and on reload so was a raw IndexedDB `put` without `commit()` or after a `get`. Only one `put`
  followed by `transaction.commit()` survived, as the Page Lifecycle guide says
  (developer.chrome.com/docs/web-platform/page-lifecycle-api). Write the value to keep while the page is still
  running instead.
- **2026-12-05: Parallel feature work with git worktrees on Windows.** A worktree per branch lets several agents
  build and run the gates at once; `pnpm install --frozen-lockfile --offline` in a fresh worktree takes seconds from
  the store. `git worktree remove` fails on `node_modules` with "Filename too long", but the entry is gone after
  `git worktree prune`; leave the folder in the scratchpad. A branch checked out in a worktree can't be checked out in
  the main repo, and anything that switches the main checkout's branch moves where later commits land: check
  `git branch --show-current` before committing plan docs.
- **2026-12-05: Tauri adds to the CSP's script-src; keep an explicit `script-src` and no `script-src-elem`.** Tauri
  2.13 hashes every inline `<script>` per HTML file and every `.js` file at compile time, and when it serves a page it
  adds `'self'` and those hashes to `script-src` (and a nonce per `<style>` to `style-src`), in production builds only
  (tauri-codegen 2.8.0 `embedded_assets.rs`, `context.rs`; tauri 2.13.0 `manager/mod.rs`, `set_csp`). On Android
  without document-start scripts, wry 0.58.2 adds the hashes of its own injected scripts by string-replacing
  `"script-src"`, which also rewrites `script-src-elem` and `script-src-attr`; with no `script-src` at all it appends
  ` script-src ...` without a `;`, gluing the hashes onto the last directive (`inject_initialization_scripts.rs`).
  Check a policy headless by serving `out/` with the same header (inline script hashes per HTML file) instead of
  running a production build on real app data.
- **2026-12-05: A caught `new Function` still reports a CSP violation, so set zod to `jitless`.** Zod 4 probes
  `new Function("")` the first time it builds an object parser (`allowsEval` in `zod/v4/core/util.js`, 4.6.7) and
  catches the error, but under a CSP without `'unsafe-eval'` the browser still fires `securitypolicyviolation`
  (headless Brave). `z.config({ jitless: true })` skips the probe; it must run before the first parse, so Gefera
  imports `z` only from `src/domain/zodConfig.ts` (a test checks that). CDP `Runtime.evaluate` ignores the page's CSP
  unless it is called with `allowUnsafeEvalBlockedByCSP: false`.
- **2026-12-05: Write limit tests against the limit constant, not a number.** In a stack of branches a lower
  branch raised `PACK_LIMITS.shortTextMaxLength` from 100 to 200, and a test on the branch above that used
  `'d'.repeat(101)` and `max: 100` failed only after the merge. `repeat(LIMIT + 1)` and `max: LIMIT` survive such
  changes and say what they test.
- **2026-12-06: A nested `<dialog>` leaks into the dialogs and forms around it.** React dispatches `cancel` and
  `close` (non-bubbling DOM events) to every matching handler up the component tree, portals included (react-dom
  19.3: they are `nonDelegatedEvents`, and `accumulateTargetOnly` holds only for `scroll` and `scrollend`), so one
  Escape in a picker opened inside another dialog ran both dialogs' `onCancel`. And a dialog nested in a `<form>` in
  the DOM still belongs to that form, so Enter in its search field submits the outer form. Render a picker through
  `createPortal` to `document.body` (fixes Enter) and have each dialog act only on its own events
  (`event.target === event.currentTarget`) and stop them (fixes Escape; the portal alone doesn't). When testing this
  headless, open the inner dialog with a real input event: close watchers created without user activation share a
  group (HTML Standard, close requests and close watchers; seen in headless Brave), so one Escape then closes both
  dialogs natively whatever the handlers do.
- **2026-12-06: A "still mounted" ref must be set in the effect's setup, not only cleared in its cleanup.** React 19
  Strict Mode (on by default in development for Next 16's app router when `reactStrictMode` isn't set) runs every
  effect as setup, cleanup, setup on mount, so `const open = useRef(true)` with only `open.current = false` in the
  cleanup is `false` from the first render: the Print sheet dialog made the PDF and then never saved it, in `pnpm dev`
  and `tauri dev` only. Set `open.current = true` in the setup.
- **2026-12-06: pdfkit can't embed a static WOFF2 font.** fontkit 3.0 subsets a TrueType font by copying raw glyphs
  from its `glyf` table, which WOFF2 stores transformed, so a static WOFF2 gives blank glyphs or throws
  (`TTFSubset._addGlyph`); a variable WOFF2 works because the subset re-encodes each outline for the instance. Fonts
  from `next/font/google` are WOFF2 only, so a font meant for PDFs needs a TTF, OTF or WOFF copy. Trial-embed a font
  file in a throwaway document with the characters it will draw before the real document depends on it.
- **2026-12-08: Read a data source's file at the pinned commit, not its live API.** The spell-damage plan read `damage` as one
  object (`damage.damage_type`) from the 5e-bits API page for fire bolt (`dnd5eapi.co`); the database file at
  `SOURCE_COMMIT` holds a list of damage parts (ice storm has two), and some parts have no damage type at all (sleep's
  hit points). Scan every record of the pinned file for the fields a mapper will read, and their odd values ("1d8 +
  MOD", "4d6 OR 5d6"), before fixing the format.
- **2026-12-08: A pick a dialog lets the player skip needs a way back outside that dialog.** The level-up's Spells step
  never blocks Next, but class cantrips and known spells were written only by creation and the level-up, so a skipped
  cantrip stayed missing until the class's next cantrip level, with only a muted count on the sheet. When a flow lets
  something stay open, check that the sheet raises it as an open choice with its own Pick.
- **2026-12-11: Stacking: give each area one layer and its own stacking context.** A z-index only competes with the
  others in the same stacking context, and equal values paint in DOM order. The sheet's row actions (`z-index: 1`,
  to sit above the row link's overlay) shared the root context with the sticky tabs (`--layer-sticky: 1`), so a
  Cast button scrolling under the tabs was drawn over them. Fix: spaced `--layer-*` tokens (0, 10, 20 ...), each
  area takes one and so becomes a stacking context (the tab panels at `--layer-content`), and inside an area only
  0 to 9. A wrapper that holds another area (`main` holding the sticky tabs) must not be a stacking context, or it
  traps that area inside its own layer. `src/styles/layers.test.ts` checks the values.
- **2026-12-11: One line too wide for the phone widens the whole layout.** An action that spends two resources
  printed "Harness Divine Power 1 of 2 left · Channel Divinity 1 of 2 left" in a `white-space: nowrap;
  flex-shrink: 0` span. On a 360px screen it ran off the edge and stretched the page, and the fixed undo and
  nav bars, anchored with `left`/`right`, followed the wider layout and ended partly off screen. A text that
  joins a variable number of parts (costs, "Active · Archer · 10 minutes") must be able to wrap: render each part
  as its own `inline-block` so the line breaks between parts first. `nowrap` is only safe on short texts of a
  fixed shape such as "1 of 2 left". Don't hide the overflow with `overflow-x` on the page; fix the line.
- **2026-12-11: Two rows for the same thing need their rules written down first.** `prepare-from-list` let a spell
  live as a list copy (`list:<slug>`) or as a spellbook row, and in a multiclass either could count for either class.
  Each review round fixed one move between the two (copy into the book, remove from it, a set naming the old id, an
  unprepare clearing the class) and the next round found the move next to it: six extra rounds. What ended it was
  one stated rule (changes to the spellbook never move or drop a preparation) checked against every path at once:
  copy, remove, tick, dialog save, set, feature grant, level change. When a feature adds a second representation of
  the same item, write the invariant and list the transitions between the two before implementing, and give the
  reviewer that list.
- **2026-12-11: Rehearse many parallel merges on a throwaway branch, then reuse its trees.** Thirteen night branches
  each passed review on their own, but together they collided in ways no single review saw: two branches added the
  same `Library.ruleOn`, two bumped the SRD pack and two the Dexie version to the same number, and one branch's new
  `useMemo` missed another branch's library change. Merging them all on a `trial/` branch off dev, with the gates
  after each merge, found and fixed every collision before approval. The real merges then took each trial merge's
  tree (`git merge --no-ff --no-commit`, `git checkout <trial merge> -- .`, check the tree matches, commit), so dev got
  exactly the tested result. Version numbers that two branches bump need renumbering by hand: git sees identical
  changes as no conflict.
- **2026-12-12: pollyroll throws dice that land on our own Web Crypto values; build its `RollEvent` yourself.**
  pollyroll 0.6.2 (MIT) turns each settled die so its top face shows the value in the event, so skip `createRoll` and
  its RNG: map the `RollOutcome` to `{ v: 1, id, notation, dice: [{ type, value, group, wave: 0 }], modifier, seed,
  createdAt }`, one term per run of same-sided dice, `2d20kh1`/`2d20kl1` for advantage, a d100 as one die valued 1 to
  100. Check the mapping with pollyroll's own `isRollEvent` and `evaluate` (its keep and drop rules send ties to the
  lower index, as ours do); the seed only shapes the motion. No CSP change (no eval, workers or WASM; pass your own
  `<canvas>` so it writes no inline styles). Lazy chunk 25.5 KB gzip; first throw about 200 ms cold, under 20 ms warm.
  Needs WebGL2 and resolves at once without it; at most 30 dice (a d100 counts as two); with reduced motion it
  resolves at once and fades the dice in. Gotchas: a top-down camera at random angles makes an unmarked 6 read as 9;
  labels need a large `dieScale` at phone size; it puts an English `aria-label` on the canvas; anything that shows the
  total at once (a history list) gives the result away before the dice land; headless Chromium frame rates (about
  144 fps uncapped, 90 on SwiftShader) show headroom only, a phone has to settle mobile GPUs. Spike: `spike/pollyroll`.
- **2026-12-12: A `vi.fn` that returns a rejected promise handles the rejection itself.** `@vitest/spy` 5.1.2 attaches
  `then(onFulfilled, onRejected)` to every promise a mock returns, to fill `mock.settledResults` (`dist/index.js`), so a
  test meant to catch an unhandled rejection passes even when the code under test never catches it. Return the
  rejection from a plain function, and check that a rejection handler was attached (wrap the promise's `then`;
  `catch` calls it).
- **2026-12-12: Let the app own the AudioContext a library plays on.** pollyroll 0.6.2 makes its own context inside
  `playRoll`, which runs after a lazy load, outside the tap that browsers want sound to start in, and resumes it with
  `void ctx.resume()`: a refused resume is then an unhandled rejection (shown as an error in Gefera) and a throwing
  constructor fails the whole throw. Gefera's patch adds an `audio` option, so `src/platform/feedback/audio.ts` makes
  and resumes one context inside the Roll tap, catches both, and hands it over only once it runs.
- **2026-12-13: `navigator.vibrate` in Android WebView does nothing while the phone is on Mute, and still returns
  true.** Chromium's `VibrationManagerAndroid.java` only calls the vibrator when the ringer mode isn't silent and the
  app has `android.permission.VIBRATE`. Media audio still plays in Mute, so sound working while the buzz doesn't
  points here, not at the app. `adb shell dumpsys vibrator_manager` lists every vibration that reached Android and
  `dumpsys audio` shows the ringer mode. A buzz that must work in Mute has to go through Android's vibrator directly
  (a Tauri plugin); Android still drops short touch-type buzzes when Touch feedback is off or Battery Saver is on.
- **2026-12-15: The SRD generator runs in plain Node, so a value import from `@/` breaks it while every gate stays
  green.** Vitest and tsc resolve `@/` and extensionless paths; `node scripts/srd/convert.ts` resolves neither, and
  only type imports are erased. Item `creature-format` imported `PACK_FORMAT_VERSION` from `@/domain/pack` into
  `build.ts`, and nothing noticed until the pack was regenerated. Scripts import values from `src/` by relative path
  with `.ts`, and only from files whose own imports are type-only (`src/domain/creature.ts` imports `CONDITIONS`, so
  the creature mapper can't load its lists). `scripts/srd/plainNode.test.ts` now loads `build.ts` in plain Node, so
  the mistake fails `pnpm test`. When a script runs outside the bundler, give a gate a way to run it the same way.
- **2026-12-15: An effect's position is part of its identity, so add effects at the end.** Derive keys granted
  spells as `<entry id>#<effect index>:<slug>`, and spell sets store those ids, so inserting an effect before others
  (the subclass rows' first version put new row effects first) silently renames every later grant and drops it from
  saved spell sets. Editors append new effects and replace edited ones in place; deleting one still shifts the rest,
  which is accepted while nobody has real data.
- **2026-12-15: Parallel agents on one registry file merge cleanly only when each adds its own cases.** Four effect
  form items ran two at a time against the same `effectForm.ts`, `EffectFields.tsx` and `en.json`. Briefs that said
  "add your kinds' cases, change nothing shared" gave small mechanical conflicts; where both sides grew the same
  shared part (a free-casts sub-form, a value prefix) the merge needed a design choice, made best by the agent that
  wrote one side with the reviewer's view of the other. Name the shared parts in both briefs and say which side owns
  them.
- **2026-12-16: Stacked Back-closable dialogs need ordered history markers.** Each open dialog listens to
  `popstate` and closed itself on any entry that wasn't its own marker. With two dialogs that is fine; with three, the
  top one's close steps back onto the middle marker and the bottom dialog reads that as its own Back, taking unsaved
  work with it. Markers now carry an opening order and a dialog only closes on an entry older than its own. Unit tests
  of the pure outcome missed it because they never put a newer marker under an open one; test the stack, not one
  dialog.
- **2026-12-18: A stored current value under a derived maximum needs the maximum it was written against.** A
  companion stored only its current HP while its maximum came from the owner, so a level-up showed 20/40: with no
  record of the old maximum there was no way to tell a rise from damage. Storing the maximum at each write lets the
  view add the gain once and only clamp on a drop. Any "current of a derived max" pair (resources, slots, HP) needs
  the same, or a hook on every change that moves the maximum.
- **2026-12-21: A resize band in a child overlay: forward the press, set the cursor, test without a message pump.**
  A child window that answers `HTTOP` or a corner code doesn't resize anything by itself: the press arrives as
  `WM_NCLBUTTONDOWN` with the code in `wParam` and the screen point already packed in `lParam`, and posting that
  same message to the top-level window lets its `DefWindowProc` start the sizing (Microsoft Learn,
  `WM_NCLBUTTONDOWN`). Post, don't send, so the modal sizing loop runs from the event loop. Tauri's and tao's own
  forwarding put a pointer to a stack `POINTS` in `lParam`, which is not the documented format. `DefWindowProc` is
  only documented to show an arrow outside the client area (`WM_SETCURSOR`), so the child sets the sizing cursors
  itself from the hit code in the low word of `lParam` and returns TRUE. The frame metrics don't scale linearly:
  `SM_CYSIZEFRAME` is 4, 4, 5, 5 and `SM_CXPADDEDBORDER` 4, 5, 6, 8 at 96, 120, 144 and 192 DPI (measured with
  `GetSystemMetricsForDpi` on Windows 11 26300), so ask the system, never scale 8 px. In `cargo test`: a posted
  message stays in the thread's queue and `PeekMessageW` with the window and message filter reads it back, a
  window created hidden with `WS_MAXIMIZE` already answers `IsZoomed`, and `SetThreadDpiAwarenessContext` before
  creating the window gives it the monitor's real DPI.
- **2026-12-15: Snap layouts for a custom title bar: a same-thread child window over the button.** Windows 11 shows the
  flyout when the window under the cursor answers `WM_NCHITTEST` with `HTMAXBUTTON` (Microsoft Learn, "Support snap
  layouts for desktop apps on Windows 11"), and the message goes to the window beneath the cursor, which in a Tauri
  window is WebView2's own HWND, never the top-level one. Tauri's resize strip (`TAURI_DRAG_RESIZE_BORDERS`,
  tauri-runtime-wry 2.13 `undecorated_resizing.rs`) shows the pattern: a `WS_CHILD | WS_VISIBLE | WS_CLIPSIBLINGS`
  child that never paints, cut with `SetWindowRgn`, raised with `HWND_TOP`; WebView2 keeps drawing under it. What cost
  time: the child and `SetWindowSubclass` must be made on the window's thread (sync commands run there, and the
  subclass helpers can't cross threads); over the button the mouse arrives as `WM_NCMOUSEMOVE` and
  `WM_NCLBUTTONDOWN`/`UP` with the hit code in `wParam`, and none may reach `DefWindowProc`; `TrackMouseEvent` with
  `TME_LEAVE | TME_NONCLIENT` gives one `WM_NCMOUSELEAVE`, posted at once when the mouse isn't over the window; Tauri
  re-raises its strip on every `WM_SIZE` from its own subclass, so a later subclass calls `DefSubclassProc` first and
  raises its child after. Replacing a `Channel` command argument in Rust drops the old one, whose drop sends an end
  message to the old JS callback id (the `[TAURI] Couldn't find callback id` warning after a dev reload is that).
  Probing: `WindowFromPoint` returns whatever is in front at that screen point (a browser window in front gave
  `Chrome_RenderWidgetHostHWND` with `HTCLIENT` everywhere), so raise the test window to `HWND_TOPMOST` for the probe
  or hit-test with `RealChildWindowFromPoint` on the app window; and a hover `true` followed by the instant leave
  lands in one tick, which React batches into one render, so watch the channel callback
  (`window.__TAURI_INTERNALS__.callbacks`, a Map) rather than the DOM.
- **2026-12-21: Checking a repo for copied book content: compare word runs over the whole tree, not the diff.** Build
  6- and 8-word runs (lowercased, punctuation stripped) from every string in the book packs, drop the runs the SRD
  also has, and look for the rest in every file; then check book entry names and number tables (a school list, a
  cantrip table) the same way. A pass that only rewrites the files a plan lists misses stubs in untouched tests,
  and book names with their mechanics or tables survive a text check, so each review round needs its own full scan.
  Most remaining hits are stock 5e wording ("finishes a short or long rest") or SRD slugs read as text.
- **2026-12-22: A publish gate must check what the push sends, not only the tree it just wrote.** A script that scans
  files before committing a public snapshot still leaks through git metadata: a branch name in the default commit
  message, a commit-msg hook or signing that changes the commit after the scan, and earlier unpushed commits left
  behind by a stopped run, all of which the next push carries. Scan the message, re-read the written commit
  (`git log -1 --format=%B`, no `gpgsig` header), and check every commit in `<branch> --not --remotes=origin` before
  writing anything. To keep pushes fast-forward, refuse a target that exists only as `origin/<branch>`, has diverged
  from it (`git merge-base --is-ancestor`), or has no commit while the remote has one. List branches with
  `%(refname:lstrip=2)`: `%(refname:short)` gives `heads/main` when a tag `main` exists.
