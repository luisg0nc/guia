---
name: guia-booklet
description: How to make and write a booklet with guia, the toolkit that gathers what a project's items need into one list with building steps. Use it when the person wants a booklet, a shopping list, a parts list or building steps for what they are making.
---

# A booklet

A booklet is one item of the `booklet` kind. It reads other items of the project, takes what each says it needs (to
buy, to order, to make), adds those up into one list, and holds the steps that put the thing together. The person
ticks the list as they get things in hand, and sees the steps in the window and in the export.

You write one file, `booklet.json`, with Write and Edit as any source. A build reads it and writes the list.

## Making one

Ask `mcp__molda__item_new` with `toolkit` `guia`, `kind` `booklet` and an `id` such as `guide`. The person is asked
first. The item starts with an empty `booklet.json`.

## booklet.json

```json
{
  "format": 1,
  "title": "Desk lamp",
  "reads": ["base", "arm"],
  "lines": [
    { "key": "own-screws", "group": "buy", "count": 8, "name": "M3x8 screw", "supplier": { "name": "LCSC", "id": "C50506" } },
    { "key": "base/pcb", "count": 2 },
    { "key": "arm/glue", "omit": true }
  ],
  "steps": [
    { "title": "Fit the base", "words": "Press the board into the base.", "places": ["base"], "uses": ["base/pcb"] },
    { "title": "Add the arm", "words": "Fix it with four screws.", "places": ["arm/tube"], "uses": [{ "line": "own-screws", "count": 4 }], "lift": [0, 0, 60] },
    { "title": "Add the shade", "places": ["arm/shade"], "uses": [{ "line": "own-screws", "count": 4 }] }
  ]
}
```

- `reads`: the items the booklet covers, at most 16. Their toolkits say what each needs.
- `lines`: entries of two kinds. One with `group` (`buy`, `order` or `make`), `count` and `name` that matches no line of
  an item is a line of the booklet's own: add what no toolkit knows, such as screws. One whose `key` is the id of a line
  below corrects it: give only what changes (`count`, `unit`, `name`, `words`, `supplier`, `group`), or `omit: true` to
  leave it out of the list. A correction stays when a toolkit's line changes.
- `steps`, in order. Each has a `title`, and may have `words`, `places`, `uses`, `lift` and a `camera`.
  - `places`: the items, or refs of parts within an item (`arm/tube`), that this step adds to the Assembly.
  - `uses`: ids of lines. A bare id means all of the line's count; `{ "line": id, "count": n }` means n of it.
  - `lift`: how far and which way, in millimetres, the new things are pulled out in the step's picture. The default is
    `[0, 0, 40]`, straight up.

A line's id is the `same` its toolkit gave it, such as `lcsc:C50506`, else `<item>/<key>`, else the `key` of your own
line. Read the ids with `mcp__molda__guia_list`: they are in brackets at the end of each line. Use them in `uses` and
in corrections. A thing that two items both name with the same `same` but another group or unit gets `#2`, `#3` after
it, by the order of `reads`: reordering `reads` can move a correction or a tick to the other one.

## Writing the steps

- Go from the base up. Place what the rest stands on first.
- One sub-assembly to a step, in the order a person would do it with their hands.
- Place every item the booklet makes, once. Name a ref of a part where a toolkit's ref names it, to place a part of
  an item and not the whole.
- Name the bought things a step needs in its `uses`, so the person has them out before they start.
- Write the words to the person who builds it: short, in the order of what they do.
- Keep no prices and no shops in it. A supplier is a name and a number, nothing more.

## Checking

- `mcp__molda__guia_list` with the booklet's `item` gives the list: its counts, what each line is for, which are ticked,
  what is left out and what no step uses.
- `mcp__molda__guia_step` with `item` and a `step` number (from 1) gives that step and a picture of the Assembly as it
  leaves it. Look at the picture: what the step adds should be lifted and alone.
- A build says what it could not do (a place no item has, a use no line has). Read it with `mcp__molda__builds`.

## What is not yours

- Never tick a line. Ticks are the person's, and no tool sets one.
- The booklet is out of date after a build of an item it reads. It builds nothing by itself: the person rebuilds it.
  The prompt says when it is out of date and what changed at its last build.
