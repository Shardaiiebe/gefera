# Gefera

A D&D 5e companion for your phone: keep track of your campaigns, characters, gear, spells and resources, and
print a character sheet when you need one.

*Gefēra* is Old English for "companion": *ge-* (together) and *fēra* (traveller), from *faran*, "to go,
travel" ([Bosworth-Toller](https://bosworthtoller.com/14331), [Wiktionary](https://en.wiktionary.org/wiki/gefera)).

Developed in a private repository since 2026-12-03; this repository holds published snapshots.

## Stack

- Next.js with static export, React and TypeScript, one codebase for every platform.
- Tauri 2 wraps the static export for Windows and Android. The same build runs in a plain browser.
- IndexedDB through Dexie for storage, SCSS modules with one token file, i18next for UI text, Zod for file checks.
- Vitest for tests.

## Content

Only the D&D 5e System Reference Document 5.1 ships with the app (`public/packs/srd-5.1.json`). Other books are
content packs that you import on your own device. None are included in this repository.

Game content is data in packs, and the rules are plain functions with tests, so a pack can add classes, features,
spells and items without code changes.

## Running and building

Node 24 and pnpm. `pnpm install`, then `pnpm dev` and open http://localhost:3000.

Building for the browser, Windows and Android, signing and installing: see [`docs/build.md`](docs/build.md).

## Checks

```
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

## Licence

The code is under the MIT License, see [`LICENSE`](LICENSE).

### Content licence

`public/packs/srd-5.1.json` is the SRD 5.1, converted for Gefera, under CC-BY-4.0. The app shows this attribution
with the pack in its Library:

> This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC
> and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the
> Creative Commons Attribution 4.0 International License available at
> https://creativecommons.org/licenses/by/4.0/legalcode.

The pack's structure comes from [5e-bits/5e-srd-api](https://github.com/5e-bits/5e-srd-api), used under the MIT
License; its notice is in the pack file. The fonts in `public/fonts/` are under the SIL Open Font License, with
the licence next to each font.

The icons in `src/components/icons/gameIcons.ts` come from [game-icons.net](https://game-icons.net), by Lorc,
Delapouite, Sbed, Skoll and DarkZaitzev, under CC BY 3.0
(https://creativecommons.org/licenses/by/3.0/). Gefera recolours them and cuts some into combined badges. They are
not under the MIT License. `scripts/game-icons.ts` lists the artist of each icon.
