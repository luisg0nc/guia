// How guia's views look: MOLDA's tokens alone (the SDK's `THEME_TOKENS`), so they follow the theme with no code. The
// window loads no stylesheet file of a toolkit's, so each mount brings its rules in a `<style>` element. The classes
// begin with the toolkit's id, and so does the one custom property. The accent is a fill and never text or a line.

const SHADOW = '0 18px 30px -18px color-mix(in srgb, var(--ink) 45%, transparent), 0 3px 6px -2px color-mix(in srgb, var(--ink) 14%, transparent)'

/** The list column, which the steps view and the list view share. */
export const LIST_CSS = `
.guia-root {
  --guia-name: 'Barlow Semi Condensed', var(--font-ui);
  box-sizing: border-box;
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: 15px;
  line-height: 1.4;
}
.guia-root *, .guia-root *::before, .guia-root *::after { box-sizing: border-box; }
.guia-root [hidden] { display: none !important; }
.guia-root button { white-space: nowrap; }
.guia-mono { font-family: var(--font-mono); }
.guia-list {
  /* The app's view tools stand over the left 60px of a view: nothing that is pressed is there. */
  padding: 14px 14px 20px 60px;
  background: var(--surface);
  border-right: 1px solid var(--line);
  overflow: auto;
  min-width: 0;
}
.guia-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}
.guia-head b { font: 700 20px var(--guia-name); }
.guia-count { color: var(--muted); font-size: 13px; }
.guia-meter {
  height: 6px;
  margin: 8px 0 2px;
  border-radius: 9px;
  background: var(--sunk);
  overflow: hidden;
}
.guia-meter > i { display: block; height: 100%; background: var(--ink); }
.guia-late {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 0 0 10px;
  color: var(--warn);
  font-size: 13px;
}
.guia-grp {
  margin: 16px 0 6px;
  color: var(--muted);
  font: 600 12px var(--font-ui);
  letter-spacing: 0.14em;
  text-transform: uppercase;
}
.guia-empty { margin: 12px 0 0; color: var(--ink-2); }
.guia-row {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  gap: 9px;
  align-items: center;
  padding: 7px 8px;
  border-radius: var(--radius-control);
}
.guia-row[data-lit] { background: var(--accent-soft); }
.guia-row[data-lit]::before {
  content: "";
  position: absolute;
  left: -8px;
  top: 6px;
  bottom: 6px;
  width: 5px;
  border-radius: 0 4px 4px 0;
  background: var(--accent);
}
.guia-tick {
  display: inline-grid;
  place-items: center;
  flex: none;
  width: 18px;
  height: 18px;
  padding: 0;
  border: 1.5px solid var(--line-2);
  border-radius: 5px;
  background: var(--raised);
  cursor: pointer;
}
.guia-tick[aria-checked="true"] { background: var(--ink); border-color: var(--ink); }
.guia-tick[aria-checked="true"]::after {
  content: "";
  width: 9px;
  height: 5px;
  border-left: 2px solid var(--raised);
  border-bottom: 2px solid var(--raised);
  transform: rotate(-45deg) translate(1px, -1px);
}
.guia-qty { min-width: 34px; font: 700 15px var(--guia-name); }
.guia-nm { flex: 1; min-width: 0; line-height: 1.2; overflow-wrap: anywhere; }
.guia-for { display: block; color: var(--muted); font-size: 13px; }
.guia-had { display: block; color: var(--warn); font-size: 13px; }
.guia-row-actions {
  display: flex;
  gap: 4px;
  flex-basis: 100%;
  justify-content: flex-end;
  max-height: 0;
  overflow: hidden;
  opacity: 0;
}
.guia-row:hover .guia-row-actions, .guia-row:focus-within .guia-row-actions { max-height: 40px; opacity: 1; }
.guia-form { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; flex-basis: 100%; }
.guia-form input.guia-edit-count, .guia-form input.guia-add-count { width: 72px; }
.guia-form input.guia-edit-name, .guia-form input.guia-add-name { flex: 1; min-width: 120px; }
.guia-problem { flex-basis: 100%; margin: 0; color: var(--fail); font-size: 13px; }
.guia-foldout { margin-top: 16px; }
.guia-foldout > button, .guia-add > button { margin: 0 0 6px; }
.guia-add { margin-top: 12px; }
`

/** The steps view: the pegs, the staged view and the foot, beside the list. */
export const PAGE_CSS = `
.guia-ban {
  display: grid;
  grid-template-columns: 330px 1fr;
  height: 100%;
  min-height: 480px;
  background: var(--surface);
}
.guia-ban.guia-narrow { grid-template-columns: 1fr; grid-template-rows: auto 1fr; }
.guia-ban.guia-narrow .guia-list { max-height: 45%; border-right: 0; border-bottom: 1px solid var(--line); }
.guia-work { container-type: inline-size; display: grid; grid-template-rows: auto auto 1fr auto auto; min-width: 0; min-height: 0; }
.guia-stale { grid-row: 1; margin: 0; padding: 12px 26px 0; color: var(--ink-2); font-size: 13px; }
.guia-rail { grid-row: 2; display: flex; align-items: center; padding: 16px 26px 0; overflow-x: auto; }
.guia-peg {
  display: grid;
  place-items: center;
  flex: none;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 1.5px solid var(--line-2);
  border-radius: 999px;
  background: var(--raised);
  color: var(--ink);
  font: 700 15px var(--guia-name);
  cursor: pointer;
}
.guia-peg[data-before] { background: var(--ink); border-color: var(--ink); color: var(--raised); }
.guia-peg[aria-current="step"] {
  width: 44px;
  height: 44px;
  background: var(--accent);
  border-color: transparent;
  color: var(--on-accent);
  font-size: 20px;
}
.guia-wire { flex: 1; min-width: 8px; height: 4px; background: var(--line-2); }
.guia-wire[data-before] { background: var(--ink); }
.guia-view {
  grid-row: 3;
  position: relative;
  min-height: 240px;
  margin: 14px 26px 0;
  border-radius: var(--radius);
  background: var(--raised);
  box-shadow: ${SHADOW};
  overflow: hidden;
}
.guia-stage { position: absolute; inset: 0; }
.guia-view[data-plain] .guia-stage { display: none; }
.guia-view-words { position: absolute; inset: 0; display: grid; place-content: center; gap: 12px; justify-items: center; padding: 20px; color: var(--ink-2); text-align: center; }
.guia-chip {
  position: absolute;
  top: 12px;
  right: 14px;
  padding: 2px 10px;
  border: 1px solid var(--line-2);
  border-radius: 999px;
  background: var(--raised);
  color: var(--ink-2);
  font-size: 12.5px;
  font-weight: 500;
  white-space: nowrap;
}
.guia-keep { position: absolute; top: 10px; left: 12px; }
.guia-foot { grid-row: 4; display: flex; flex-wrap: wrap; align-items: center; gap: 14px; padding: 14px 26px 6px; }
.guia-foot-text { flex: 1; min-width: 200px; }
.guia-foot-head { display: flex; align-items: center; gap: 8px; }
.guia-foot-title { font: 600 21px var(--guia-name); }
/* A narrow work column: the title and words on a full row, then Edit step and More at the left, Back and Done at the right. */
@container (width < 560px) {
  .guia-foot { display: grid; grid-template-columns: auto auto 1fr auto auto; gap: 8px 10px; }
  .guia-foot-text, .guia-foot-head { display: contents; }
  .guia-foot-title { grid-column: 1 / -1; grid-row: 1; }
  .guia-foot-words { grid-column: 1 / -1; grid-row: 2; }
  .guia-step-form { grid-column: 1 / -1; grid-row: 1 / 3; }
  .guia-edit-step { grid-column: 1; grid-row: 3; }
  .guia-menu { grid-column: 2; grid-row: 3; }
  .guia-back { grid-column: 4; grid-row: 3; margin-left: 0; }
  .guia-go { grid-column: 5; grid-row: 3; margin-left: 0; }
}
.guia-foot-words { margin: 0; color: var(--ink-2); white-space: pre-wrap; }
.guia-step-form { display: grid; gap: 6px; }
.guia-step-form textarea { min-height: 64px; }
.guia-step-form .guia-form { flex-basis: auto; }
.guia-menu { position: relative; }
.guia-menu-list {
  position: absolute;
  top: 100%;
  left: 0;
  z-index: 3;
  display: grid;
  min-width: 170px;
  padding: 4px;
  border: 1px solid var(--line-2);
  border-radius: var(--radius-control);
  background: var(--raised);
  box-shadow: ${SHADOW};
}
.guia-menu-list button { text-align: left; }
.guia-ask { display: flex; align-items: center; gap: 6px; color: var(--ink); }
.guia-go, .guia-back {
  padding: 10px 20px;
  border-radius: 999px;
  font: inherit;
  white-space: nowrap;
  cursor: pointer;
}
.guia-back { border: 1px solid var(--line-2); background: none; color: var(--ink); }
.guia-go { margin-left: auto; border: 0; background: var(--accent); color: var(--on-accent); font-weight: 600; }
.guia-back:disabled, .guia-go:disabled { opacity: 0.45; cursor: default; }
.guia-said { grid-row: 5; min-height: 1.4em; margin: 0; padding: 0 26px 12px; color: var(--ink-2); font-size: 13px; }
.guia-cover { grid-column: 1 / -1; display: grid; place-content: center; padding: 24px; color: var(--ink-2); text-align: center; }
.guia-listview { display: flex; flex-direction: column; height: 100%; }
.guia-listview .guia-list { flex: 1; min-height: 0; border-right: 0; }
.guia-listview .guia-cover { flex: 1; }
.guia-listview .guia-said { padding-top: 8px; }
`
