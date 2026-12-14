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
9. Look at "What you need" with the eye: the list's column starts at the view's left edge, with no empty strip of about
   60 px before it (guia took its old gutter out, since MOLDA draws no tool bar over a kind that draws nothing). Check it
   in both views, "Booklet" and "What you need", in the light and the dark theme, and see that the Select and Pin
   buttons do not cover the list. In a copy of the project with no good build yet, break
   `booklet.json` (`"steps": 5`) so that the first build fails: the page says "Not built yet. Build #N failed:
   <verdict>", with the build's number and the verdict as the build gave it.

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
