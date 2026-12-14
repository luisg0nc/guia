# Checks done by hand

No unit test starts MOLDA, Claude or a window, so what depends on them is checked by hand. Do these again before a
release, and after a change to the page, the export or what the page asks of the main side.

## 1. In MOLDA

With a MOLDA whose SDK is 1.4 or later, the example toolkit and guia, open `test/fixtures/rc/` as a project (copy it
first: the app writes to it).

1. Switch guia on in the project's toolkit list. The booklet card on the Map is joined to `chassis` and `mount`, and
   says a line like "0 of 2 in hand".
2. Open the booklet. "What you need" lists 6 bolts for `chassis` and `mount` as one line, and 1 motor. The pegs show two
   steps. The view shows the chassis, then the mount lifted off it.
3. Tick the motor. The meter and the card's line say "1 of 2 in hand".
4. Tick the bolts too. Change `chassis/note.md` to `need: 8 bolt` and let `chassis` build. The booklet says "Out of
   date: chassis built since." with "Rebuild", and the list still says 6 bolts. Press "Rebuild". The line says 10 bolts,
   shows unticked with "had 6, needs 10", and the meter does not count it.
5. Edit step 2's title in the page, then change `booklet.json` by hand before you press Save on a second edit. The
   second is refused in words and the page shows the file as it is.
6. Turn the view and press "Keep this angle". `booklet.json` has a `camera` for that step.
7. Ask Claude to read the booklet. It calls `guia_list` and `guia_step`, and neither ticks anything.
8. On the Export page, make "Booklet". `booklet.html` has two pictures and the list first. `list.csv` has a row for each
   line and "in hand" follows the tick. Print the page to PDF in a browser: one step to a page.

## 2. A Mac

The same on an Apple silicon Mac. MOLDA says of itself that a chat with Claude was not tried there.

## What has been checked

On Linux, with MOLDA's dev branch at SDK 1.4.0 and the example toolkit, by a test of MOLDA's own harness in a hidden
window (no Claude, no visible window): the build and its verdict, the card's line and picture on the Map, a tick and
its file, stepping through both steps with what the view stages, "Keep this angle" written into `booklet.json` and
the build after it, both tools' answers with a picture, and the export's two files. Not yet: steps 4, 5 and 7 as
written, printing to PDF, and anything on a Mac.

The unit tests (`pnpm test`) cover the file's reading, the merge, the ticks, the stages, the page's edits, the page
itself over a stand-in host, the tools, the prompt's line and the export's HTML and CSV.

## Waiting on MOLDA

MOLDA is to stop drawing its Select and Pin bar over the views of a kind that draws nothing. When that lands, take out
the 60 px left padding of the list column (`padding: 14px 14px 20px 60px` in the `.guia-list` rule of `ui/css.ts`, and
the comment above it) and check both views, the list and the steps, by eye.

`node scripts/community/workflows.test.mjs <this folder>`, run from MOLDA's repository, holds what every toolkit's
workflows must be. It asks for two things that a toolkit with no engine does not have, so these tests fail here and are
left as they are:

- `macos.yml` (there is no `.github/workflows/macos.yml`, since guia installs and runs no program of its own on a Mac):
  - macos.yml names its runner by version
  - macos.yml has no cancel-in-progress
  - macos.yml is not among the required checks of repos.json
  - macos.yml starts by hand and for a pull request into main, and never by itself
  - macos.yml runs where MOLDA's does, and is stopped after a time of its own
  - macos.yml installs the outside programs as the manual says, tests, and runs the real script
- The engine's tests in `ci.yml` (guia has no engine, so `ci.yml` runs no pytest):
  - macos.yml runs the engine's tests as ci.yml does

MOLDA's `repos.json` needs the entry for guia that the community scripts take, and its test needs to hold a toolkit
with no engine as one that passes.
