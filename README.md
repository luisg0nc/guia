<p align="center">
  <img src="icons/guia.svg" alt="The guia logo: an open booklet with a yellow corner turned up" width="96" height="96">
</p>

<h1 align="center">guia</h1>

<p align="center">
  A booklet for what you build in MOLDA.<br>
  What to buy, order and make, and the steps to put it together, like a set of instructions in a box.
</p>

<p align="center">
  <a href="https://github.com/luisg0nc/guia/actions/workflows/ci.yml"><img src="https://github.com/luisg0nc/guia/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-blue" alt="Apache-2.0 licence"></a>
</p>

<p align="center">
  A toolkit for <a href="https://github.com/luisg0nc/molda">MOLDA</a> ·
  <a href="https://molda.luisg.me/guia/">guia in the MOLDA manual</a>
</p>

<p align="center">
  <a href="#why-guia">Why</a> ·
  <a href="#features">Features</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#contributing">Contributing</a>
</p>

> [!NOTE]
> guia is at 0.1. Until 1.0 it starts switched off in a new project: switch it on in the project's toolkit list. It
> needs a MOLDA whose SDK is 1.4 or later. MOLDA runs on x86-64 Linux and, as a preview, on Apple silicon Macs. Expect
> rough edges, and please [open an issue](https://github.com/luisg0nc/guia/issues) when you find one.

## Why guia

When you build something with MOLDA and Claude, you should end up with a booklet like the one in a box of building
blocks. It says what you need, then how to put it together, a step at a time.

guia is a toolkit for [MOLDA](https://molda.luisg.me), a desktop workbench where an AI coding agent builds things. It
adds one kind of item, the booklet. A booklet reads other items of the project, such as parts from
[torno](https://github.com/luisg0nc/torno) or a board from [pino](https://github.com/luisg0nc/pino), asks each what it
needs, and adds it all up into one list. Claude writes the steps.

guia holds no prices and calls no shop. A supplier is a name, a part number and a link, as text. It writes no PDF
either: the export is a web page with a print sheet, and your browser prints it.

## Features

- **One list.** Each toolkit says what its items need: things to buy, things to order and things to make. A thing that
  two items both need is one line with the counts added, and the line says which items it is for.
- **Ticks.** Tick a line when it is in hand. The ticks stay with the project, and a line whose count grew since you
  ticked it shows unticked and says so.
- **Steps with a picture.** Each step shows your Assembly as it stands after that step, with what the step adds pulled
  out. You can turn it, and keep the angle you like.
- **Yours to correct.** Change a line's count or name, leave one out, add one of your own, or write the steps
  yourself. Your corrections stay when a toolkit's answer changes.
- **It says when it is stale.** When an item the booklet reads is built again, the booklet says it is out of date and what changed.
  It is rebuilt by a press, never behind your back.
- **An export for anyone.** One `booklet.html` with a page to a step, and a `list.csv`. Neither needs MOLDA to read.

## Getting started

### Requirements

- MOLDA, on x86-64 Linux or an Apple silicon Mac, with [Claude Code](https://code.claude.com/docs) installed and
  signed in. An Intel Mac cannot run it. It needs a MOLDA whose SDK is 1.4 or later.
- At least one other toolkit that says what its items need. torno and pino do. The example toolkit does too.

guia has no engine, so there is nothing else to install.

### Install

The [MOLDA package](https://github.com/luisg0nc/molda/releases/latest) of a release that names guia comes with it. To
add another version, open the Toolkits room with no project open and press "Add a toolkit". Then give it a
[release's](https://github.com/luisg0nc/guia/releases) `guia-<version>.tgz`, either as a file or as its `https`
address. When MOLDA has two versions of guia, it runs the newer one that it can load.

A toolkit is trusted code. It runs with your rights and MOLDA doesn't sandbox it.

### First booklet

In a project that has some items with a good build, switch guia on in the project's toolkit list and ask in the chat:

> Make a booklet for the project. Read all the items, and write the steps from the base up.

The [manual](https://molda.luisg.me/guia/) goes through the page, the ticks and the export.

## How it works

A booklet is a folder of a MOLDA project with a `booklet.json`. Claude writes it with its own file tools, and you
change it in the page:

```json
{
  "format": 1,
  "title": "Desk lamp",
  "reads": ["base", "arm"],
  "lines": [
    { "key": "own-screws", "group": "buy", "count": 8, "name": "M3x8 screw" },
    { "key": "arm/glue", "omit": true }
  ],
  "steps": [
    { "title": "Fit the base", "words": "Press the board into the base.", "places": ["base"] },
    { "title": "Add the arm", "places": ["arm"], "uses": [{ "line": "own-screws", "count": 4 }] }
  ]
}
```

Saving the file starts a build. The build asks each item in `reads` what it needs, merges that with the lines of the
file, checks the steps against the list, and writes `list.json` and `steps.json` for the page to draw. guia is plain
TypeScript with no program of its own to run. A build takes a moment.

## Contributing

Issues and pull requests are welcome. For anything bigger than a small fix, open an issue first.
[CONTRIBUTING.md](https://github.com/luisg0nc/guia/blob/main/CONTRIBUTING.md) says how to send a change. Report a
security problem in private, as [SECURITY.md](https://github.com/luisg0nc/guia/blob/main/SECURITY.md) says.

### Work on it

You need Node 22.12 or later and pnpm.

```sh
pnpm install
pnpm typecheck
pnpm test
pnpm run pack      # builds dist/ and writes guia-<version>.tgz
pnpm run pack --test   # and guia-<version>.test.tgz, the small project MOLDA's own checks open
```

`pnpm install` takes `@molda/sdk` from the `sdk-v1.4.0` release of [MOLDA](https://github.com/luisg0nc/molda), at the
address `package.json` names. The `@molda` name on npm belongs to someone else, so never install `@molda/sdk` from
the npm registry.

Keep the `run` in `pnpm run pack`. `pnpm pack` is pnpm's own command and makes an npm package.

No test starts MOLDA or Claude. [docs/hand-checks.md](docs/hand-checks.md) lists what has been checked by hand in the
app and what has not.

To try a change in MOLDA, pack it and add the archive as a file. Give it a higher version in `toolkit.json` than the
one MOLDA has, or MOLDA won't switch to it. [Writing a toolkit](https://github.com/luisg0nc/molda/blob/main/docs/toolkits.md)
is the guide to the contract between a toolkit and MOLDA.

## Licence

Apache-2.0. See [LICENSE](LICENSE). The fonts in `fonts/` are under the SIL Open Font Licence 1.1, as [NOTICE](NOTICE)
says.
