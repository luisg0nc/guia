# guia

guia makes a booklet of a project: one list of what you need to buy, order and make, and the steps that put it all
together. You tick the list as you get things in hand, and you can export the booklet for someone who builds without
MOLDA.

It adds one kind of item, the booklet. A project can have several. A booklet has no place in the Assembly, since it
draws nothing of its own.

guia holds no prices and calls no shop. A supplier is a name, a part number and a link, written as text. It writes no
PDF: the export is a web page with a print sheet.

## What it needs

- MOLDA on x86-64 Linux or an Apple silicon Mac, with a SDK of 1.4 or later. On a Mac, MOLDA is a preview: "built and
  smoke-tested by CI; a chat with Claude was not tried on a Mac".
- At least one toolkit whose items say what they need. A booklet of items that need nothing has an empty list.
- guia switched on in the project. Until guia reaches 1.0 it starts switched off in a new project: switch it on in the
  project's toolkit list, at the head of the chat.

guia has no engine, no Python and no container, so there is nothing to set up.

## What a booklet is

A booklet reads other items of the project, up to 16 of them. Each item's toolkit says what it needs, as lines of three
kinds:

- **To buy**: bolts, a motor, a roll of filament.
- **To order**: things made for you from the project's files, such as a circuit board from a manufacturer.
- **To make**: the project's own parts, each tied to its build.

A thing that two items both need is one line with the counts added, and the line says which items it is for. The
booklet adds its own lines to those, and corrections of them, and it holds the steps.

Everything lives in one file of the item's folder, `booklet.json`. Claude writes it with its own file tools, and you
change it in the page. A build reads it and writes the merged list, which the page and the export draw.

## The page

The first view is "Booklet". The list stands down the left, with the meter and "14 of 23 in hand" at its
head. The steps are a run of pegs along the top: the step on show is the accent's fill, and the ones before it are
dark. In the middle is your Assembly as it stands after that step, with what the step adds pulled out and named. You
can turn it. Under it are the step's title and words, with "Back" and "Done, next step". The lines the step uses are lit
in the list.

The second view, "What you need", is the list alone at the page's width, for when you go shopping.

Which step is on show is kept by the window for as long as MOLDA is open, and nowhere else.

### Ticks

Press a line's box to tick it as in hand. Ticks are yours: Claude can read them and cannot set one. They are kept with
the project, in its `.molda/guia/` folder, and they are in no build's history.

A tick is of a count. If you tick a line when it needs 2 and a later build says it needs 4, the line shows unticked with
"had 2, needs 4", and it does not count as in hand. A tick of a line that has gone counts for nothing.

### Changing the booklet in the page

Each of these is one press that writes `booklet.json`:

- edit a step's title and words, move a step earlier or later, remove it, or add a step after the one on show;
- add a line of your own, edit a line, or leave one out (and put it back);
- "Keep this angle", which writes the angle you have turned the view to as the step's camera.

The page asks the file to be as it was when you last read it. If Claude saved it meanwhile, the change is refused, in
words, and the page reads the file again. Anything larger than these, such as writing all the steps, is a thing to ask
Claude for. While a build waits, the page does not edit steps, since a step's number is the build's.

### When it is out of date

The booklet reads the newest good build of each item and keeps what it read. When one of those items is built again,
the page says "Out of date: chassis built since." over the list, with "Rebuild". Nothing is rebuilt for you, so the list
never changes under you. The build after it says what changed: "2 new, 1 gone, 1 count changed".

## The Map

The booklet's card on the Map is joined to the items it reads. Its line says "14 of 23 in hand", and its picture is the
booklet's pages, drawn at each build.

## The export

The Export page offers "Booklet", which makes two files:

- `booklet.html`: one page to a step, with the parts that step uses in a box at the top, the new parts in yellow coming
  onto what is built, and a large step number. The list is the first page. It needs no script to read, has its pictures
  and fonts inside it, and prints one step to an A4 landscape page.
- `list.csv`: the list, with a column for what is in hand.

The pictures are drawn by MOLDA's window, a step at a time. A step whose picture cannot be drawn is in the page with the
reason, and the export says which in its problems. A name that starts with `=`, `+`, `-` or `@` is quoted in the CSV so
a spreadsheet reads it as text.

The export is suggested once a good build has at least one step.

## What Claude does

Claude reads a skill that says how a booklet is written: steps from the base up, one sub-assembly to a step, every made
item placed once, and the bought things a step needs named in its `uses`. It makes a booklet with `item_new` (you are
asked first, as for any item) and writes `booklet.json`.

| Tool | What it does |
| --- | --- |
| `guia_list` | The merged list: counts, what each line is for, which are ticked, what is left out and what no step uses. |
| `guia_step` | One step: its words, what it places and uses, and a picture of the Assembly as that step leaves it. |

Both only read. No tool ticks a line. Claude's prompt says when a booklet is out of date and what changed at its last
build.

## The file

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
    { "title": "Add the arm", "places": ["arm/tube"], "uses": [{ "line": "own-screws", "count": 4 }], "lift": [0, 0, 60] }
  ]
}
```

- `reads` names the items. A line of an item has an id: the word its toolkit gave it for the thing itself, such as
  `lcsc:C50506`, else `<item>/<key>`. `guia_list` shows the ids. A thing that two items both name with the same word but
  another group or unit gets `#2`, `#3` after it, by the order of `reads`, so putting `reads` in another order can move a
  correction or a tick to the other one.
- A line in `lines` that matches no gathered line is the booklet's own and needs `group`, `count` and `name`. One whose
  `key` is a gathered line's id corrects it, and gives only what changes, or `omit: true`. The correction stays when the
  toolkit's answer changes. One whose gathered line has gone is counted in the build's note, not an error.
- A step's `places` are items, or a part of an item (`arm/tube`). `uses` are line ids, with a count where a step takes
  only some. `lift` is the way and the distance in millimetres that the new parts are pulled out, 40 up by default.

A build fails only when the file cannot be read, and then it says each problem with its place, such as
`steps[2].uses[0] must be a line key or an object with a line and a count`. A step that names an item or a line that is
not there, an item to make that no step places, a line no step uses and an item with no good build are warnings.

## Limits

- 16 items read, 500 lines, 200 steps.
- A step places at most 50 things and uses at most 100 lines.

## What guia does not do

- Prices, stock, carts or any call to a shop.
- States past the tick, such as ordered or on its way.
- A PDF. Open `booklet.html` in a browser and print it.
- 3D models of what you buy. A motor or a screw is a line and a name, and is drawn only if the project has an item for
  it.
- Fasteners from torno. No toolkit knows screws yet, so Claude or you add them as lines of your own.
