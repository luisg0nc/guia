# guia

A toolkit for MOLDA, the desktop workbench where an AI coding agent builds things. guia adds one kind of item, the
booklet: what a project's items need to buy, order and make, added up into one list with ticks, and the steps that put
the project together. It is shown in the window and exported as a web page and a CSV. TypeScript only, no engine.
Apache-2.0. The toolkit's id is `guia`, its kind is `booklet`.

It comes out at 1.0: until then `toolkit.json` says `"startsOff": true`, so a new project starts with it switched off.
It is written against `@molda/sdk` 1.4 alone. MOLDA's own guide to the contract is
`docs/toolkits.md` in `github.com/luisg0nc/molda`.

## Commands

pnpm, never npm. Node 22.12 or later. From the repository's root:

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test                 # vitest: main/, shared/, ui/ (jsdom) and test/
pnpm run pack --test      # builds dist/, writes guia-<version>.tgz and guia-<version>.test.tgz; delete both after
pnpm run build            # dist/ alone
```

Keep the `run` in `pnpm run pack`: `pnpm pack` is pnpm's own command. `@molda/sdk` is a file on MOLDA's `sdk-v1.4.0`
release, named by its address in `package.json` as a devDependency, with no range and no override. The `@molda` name on
npm is someone else's: never install it from the registry. `main/sdkPin.test.ts` holds that the address and
`toolkit.json`'s `sdk` range agree. Leave `three` and `@types/three` as they are.

## Layout

- `shared/` is pure: no file, no host, no window. `booklet.ts` reads `booklet.json` strictly (every problem names its
  place, no zod words); `merge.ts` makes the list and the steps; `ticks.ts`, `stage.ts`, `edits.ts`, `card.ts` and
  `printed.ts` hold the ticks, the stages of the Assembly, the person's changes to the file, the Map card's picture and
  the export's HTML and CSV. Logic goes here and is unit tested.
- `main/` wires `shared/` to the `MainHost`: the kind and its build (`kind.ts`), the files it keeps (`files.ts`), the
  page's handlers (`page.ts`), the tools (`tools.ts`), the prompt's line (`prompt.ts`) and the export (`export.ts`).
  `index.ts` is `activate`.
- `ui/` draws the two views, "Booklet" and "What you need", in plain DOM over `host.scene.stage`.
- `skill/` is what Claude reads to write a booklet. `fonts/` has the bundled faces and their licences. `test/fixtures/rc/`
  is the small project that MOLDA's e2e opens with this toolkit (`pnpm run pack --test` packs `test/`).
- `build.mjs` bundles `main/index.ts` and `ui/index.ts` into one file each in `dist/`.

## Rules

- `main/` and `shared/` import types only from `@molda/sdk`, plus `zod`. `ui/` imports `import type` from `@molda/sdk`
  and `@molda/sdk/ui` and nothing of MOLDA's. No framework.
- Every SDK 1.4 member that is optional (`host.items.needs`, `cardChanged`, `readSource`, `writeSource`,
  `host.scene.stage`) is tested for presence. Where it is missing the feature says so in words and nothing throws.
- Ticks are the person's. No tool sets one, and a tick is no source: it builds nothing and is in no history. `ticks.json`
  is in the item's storage.
- A page edit is written through `items.writeSource` over the bytes the page read. A change since is refused before
  anything is written, and the page reads again.
- Colours and fonts come from the SDK's `THEME_TOKENS` alone, names in `--font-name`. The accent is a fill, never text or a thin line. Classes start `guia-`, custom properties `--guia-`.
- A name or a word that a person or Claude wrote is escaped wherever it goes into HTML or an SVG, and quoted in the CSV,
  with a `'` before a cell that starts `=`, `+`, `-` or `@`.
- The build fails only when `booklet.json` cannot be read. An item whose needs are refused is one warning that names it.
- Text people read is English, short and plain, and goes through the humanizer: README, the manual, this file, the
  site, the page's words and the skill. No long dash (—) anywhere, no "simply", "seamlessly" or "robust".
- Everything here is public: no personal path, machine name, account or private project name in code, tests, docs or
  commit messages. Commits carry no AI attribution.
- Tests never start MOLDA, a real `claude` or a container, and write only in a temporary folder.

## Branches

Work goes into `dev` by pull request; `main` is the last release. A change to the files in `.github/` that
MOLDA's `scripts/community/` writes is made there and applied again, not edited here.
