# Knutpunkt design spec

This folder is the source of truth for Knutpunkt's look and behaviour. It is written for both people and coding agents.

**Order of authority** when something is unclear:

1. This file (`DESIGN.md`): rules and behaviour.
2. `tokens.css` / `tokens.json`: every colour, radius, space and duration.
3. `html/*.html`: reference screens. Open `html/index.html` in a browser. Each page is plain HTML using `tokens.css`, so you can read its markup.
4. `screens/*.png`: the same screens rendered in light and dark, for visual comparison.

The reference HTML is a mock-up, not production code. Copy its decisions, not its markup: it uses fixed sizes and inline styles to stay self-contained.

## Contents of this folder

| Path | What it is |
|---|---|
| `DESIGN.md` | This spec |
| `tokens.css` | Design tokens as CSS custom properties (`--kp-*`), light and dark, plus an optional shadcn/ui mapping |
| `tokens.json` | The same tokens with roles, for tools and generators |
| `assets/` | The mark: `knutpunkt-mark-light.svg`, `-dark.svg`, `-mono.svg` (uses `currentColor`), `knutpunkt-app-icon.svg` (512×512 tile), `favicon.svg` (follows system theme) |
| `fonts/` | IBM Plex Sans and Mono (400/500/600, woff2), `fonts.css`, licence |
| `html/` | Reference screens. `?theme=light` / `?theme=dark` force a theme; `?state=errors` / `?state=failed` show error states |
| `screens/` | PNG renders of every screen and state, light and dark |

---

## 1. Identity

- **Name:** written `knutpunkt`, lower case, in the wordmark; "Knutpunkt" in running text. Swedish for a junction or interchange, literally a "knot point".
- **Mark:** two interlocked rings (radius 7, centres 8 apart, stroke 3.2 in a 32×28 box). The left ring is `text`, the right is `accent`. At the top crossing the left ring passes over; at the bottom the right ring passes over. The SVGs in `assets/` cut only the two crossings with masks, so they work on any background. Use the files rather than redrawing the mark.
- **Wordmark:** the mark followed by `knutpunkt` in IBM Plex Sans 600, letter-spacing −0.02em. In the app header the mark is 34×30 px and the text 17 px.
- **Tagline**, where one is needed: "A Kanban board that lives in a folder on your machine."

## 2. Principles

1. **The task is the hero.** Neutral lanes, plain cards, full titles. Only exceptions get a label.
2. **Rope means you can act.** The accent colour is used only for the mark, the primary action, focus and selection (including the drop slot). Never for decoration, headings, syntax highlighting or links in body text.
3. **One knot, two themes.** Every colour is a token with its own light and dark value. Dark is its own palette (warm graphite), not light mode inverted.
4. **Every element earns its place.** If removing an icon, border, badge or sentence loses the user nothing, remove it.

## 3. Colour

All values live in `tokens.css`. Rules:

- **Neutrals** (`bg`, `surface`, `lane`, `line`, `chip`, `text`, `muted`) do almost all the work.
- **Accent** (`accent`, `on-accent`, `accent-soft`): only the mark, the primary button (`New task`, `Save changes`), the focus ring (2 px, offset 2 px), selected states and the drop slot.
- **Status** (`planned`, `ongoing`, `done`): only the dot beside a lane name, and the matching dot in the status field. Never tint lanes or cards with status colour.
- **Attention** (`hi`, `hi-bg`): high priority chips, destructive actions (`Delete task`), validation errors, and warnings such as "Reachable from your network".
- No gradients, glows, glass or blur anywhere.
- Contrast: body text and hints meet WCAG AA in both themes; control borders that carry meaning (the switch track) use `muted`, not `line`.

## 4. Typography

- **IBM Plex Sans** for the interface and task titles. **IBM Plex Mono** only for real code-like content: task IDs (`#85`), file paths, config keys and values, keyboard keys and the Markdown editor.
- Sentence case everywhere. No all-caps or tracked-out labels.

| Role | Size / weight | Notes |
|---|---|---|
| Dialog title | 16 / 600 | |
| Lane title | 14 / 600 | Followed by the count in mono `muted` |
| Card title | 15 / 500, line-height 1.35 | At most 3 lines, then clipped |
| Body | 14 / 400, line-height 1.5 | |
| Field label | 14 / 500 | In settings rows |
| Hint, section label | 13 / 400–500, `muted` | |
| ID | Mono 12 / 500, `muted` | |
| Editor | Mono 13, line-height 21 px | |

## 5. Space, radius, elevation

- 4 px grid (`--kp-space-*`). 12 px between cards; 20 px between lanes; 24 px page padding.
- Radius follows hierarchy: chip 6, button/input 8, card 10, lane 12, dialog 16.
- Shadows mean "floating": dialogs (`shadow-dialog`), and the dragged card, menus and toasts (`shadow-lift`). Cards at rest have a 1 px `line` border and no shadow.

## 6. Layout

### Header
Left: mark + `knutpunkt`, a `/` separator, then the board switcher: board title (15/600) and its folder path (mono 12, `muted`, truncated in the middle with the full path in a tooltip) and a chevron.
Middle: filter field ("Filter by title, #id or tag", `/` focuses it).
Right: `Workflows` (secondary button), settings (icon button, `aria-label="Board settings"`), `New task` (primary). **There is no theme toggle in the header**; theme lives in Settings.

### Board
- Lanes are columns at least 300 px wide that share the remaining width (`grid-auto-flow: column; grid-auto-columns: minmax(300px, 1fr)`) and scroll sideways when they don't fit. Never hard-code three columns.
- Each lane: `lane` background, radius 12. Header: status dot, name, count, and a `+` icon button ("Add task to Planned"). The Done lane has no `+`; its header keeps the same height.
- The card list scrolls inside the lane. The Done lane ends with a quiet "N archived" button.
- Empty lane: a dashed `line` box with "Nothing in progress" and "Drag a card here to start it".

## 7. Components

- **Card:** `surface`, 1 px `line` border, radius 10, padding 12×14. Title, then a meta row: ID, priority chip (only High or Low; **Medium is the default and has no chip**), tags. Done cards show only title and ID. No edit icon, no drag handle (see §8).
- **Chip:** 12 px, radius 6, padding 2×7. Tags: `muted` on `chip`. High: `hi` on `hi-bg`, weight 600.
- **Buttons:** height 36–38, radius 8, 14/500. Primary: `accent` / `on-accent`. Secondary: `surface` with `line` border. Destructive: text-only in `hi`. Icon buttons need an `aria-label`.
- **Inputs:** height 38, radius 8, `line` border; focused text inputs get an `accent` border and a 3 px `accent-soft` halo.
- **Segmented control:** `chip` track, the selected option on `surface` with a small shadow. Used for priority (Low / Medium / High) and appearance (System / Light / Dark).
- **Switch:** 44×26, track border `muted`.
- **Stepper:** − / value / + with a mono, tabular value.
- **Menu:** `surface`, radius 10, 4 px padding, `shadow-lift`; items 32 px high; separators; shortcuts in mono `muted` on the right; destructive item in `hi`.
- **Toast:** bottom of the board, `surface`, radius 10, `shadow-lift`; message plus at most one text action in `accent` (`Undo`, `Try again`).
- **Dialog shell:** 16 radius, `shadow-dialog`, over `scrim`. Header: title (16/600), optional muted note, close `×` on the right. Body padding 28. Footer only when the dialog has actions that commit.

## 8. Card interactions

The card is the control. See `html/card-interactions.html`.

| Action | Mouse | Keyboard | Touch |
|---|---|---|---|
| Open | Click | Enter | Tap |
| Move | Drag anywhere on the card (starts after 4 px of movement) | Space lifts, arrow keys move within and between lanes, Space drops, Esc cancels | Long-press (about 300 ms), then drag |
| Menu | Right-click | Shift+F10 | `⋯` button (always visible on touch, 40 px hit area) |

- **Hover:** grab cursor, border darkens to `muted`.
- **Focus:** 2 px `accent` ring, 2 px offset.
- **Dragging:** the card lifts with `shadow-lift`, no rotation. Its origin shows the card at 40% opacity.
- **Drop target:** a dashed 2 px `accent` slot where the card will land. This is the only use of a dashed accent outline. Lanes are not tinted.
- **Moving with keys** looks the same as dragging. A screen-reader announcement (and optional toast) says, for example, "#99 to Ongoing, position 1".
- **Menu items:** Open (↵), "Move to <lane>" for every lane except the current one, Archive (**Done cards only**), Delete task (⌫, in `hi`).
- **Delete:** no confirmation dialog. Show a toast "#99 deleted" with **Undo** (proposed: 8 seconds).
- **Failed move:** the card returns to where it was; toast "Couldn't move #99. The server didn't answer." with **Try again**.
- **Motion:** a dropped card settles in 120 ms (`--kp-duration-settle`); neighbours slide apart to open the slot. With `prefers-reduced-motion`, everything moves instantly. No hover lift, no ambient animation.
- **Implementation note:** a button can't contain another button. Make the card a container with one full-size invisible button (or link) that opens it, plus the separate `⋯` menu button on touch.

## 9. Screens

### Edit task (`html/edit-task.html`)
- Header: "Edit task", the ID in mono `muted`, close.
- Left column: Title input (focused on open), Description with `Markdown` / `Preview` tabs. In the editor, headings are bold `text` and inline code has a `chip` background. No accent in syntax highlighting.
- Right sidebar (always visible): Status (select with status dot), Priority (segmented Low / Medium / High), Assignees, Categories (removable chips plus "+ Add").
- Footer: `Delete task` (text, `hi`) on the left; `Cancel` and `Save changes` on the right. ⌘↵ saves (tooltip on the button, no separate hint text).

### Settings (`html/settings.html`)
- **Changes save as you make them.** No Save or Cancel. Text fields save on blur, switches and steppers on change. The header says "Changes save as you make them".
- Rows: label + hint on the left, control on the right. No section headings.
  - **Board title** – "Shown in the header and browser tab. Replaces the server's default title." Saved to the backend as the runtime title; it overrides `--title` and the config file.
  - **Appearance** – System / Light / Dark. Default System. Sets `data-theme` on `<html>` (absent for System).
  - **Vim keybindings** – switch, "In the Markdown editor".
  - **Done cards shown** – stepper 1–50, "Older done cards move to the archive". Out of range: red border and "Pick a number from 1 to 50." (`?state=errors`).
  - **Server settings** – a row with a chevron that opens the server view in the same dialog.

### Server settings (`html/server-settings.html`)
- Same dialog, same width and top edge as Settings; back arrow returns to Settings. Header stays put, body scrolls.
- Intro: "Read-only. Set with command-line flags or the config file when the server starts; flags win over the file."
- Grouped by key prefix: Board (`title` shown as "Default title", note "Board title in Settings replaces it"), Server, Tasks, Terminal. Each row: readable name, the config key in mono below, the value in mono exactly as configured on the right.
- `server.host` of `0.0.0.0` shows a warning chip "Reachable from your network".
- Paths truncate in the middle, full value in a tooltip, with a copy button.
- Load failure (`?state=failed`): "Couldn't load server settings", "The server didn't answer. Check that it's still running, then try again.", `Try again`.

## 10. Copy rules

- Sentence case; plain verbs; name things the way the user thinks of them ("Storage folder", not "tasks.directory", except where the key itself is the point).
- Buttons say what happens: `New task`, `Save changes`, `Delete task`, `Try again`, `Undo`.
- Errors say what happened and what to do. No "Oops", no apologies.
- No filler subtitles ("Configure your application preferences", "Make changes to the task details below").

## 11. Accessibility floor

- Every control is a real `button`, `a`, `input` or `label`. Icon-only buttons have `aria-label`.
- Visible focus on everything interactive (the accent ring).
- Nothing is available only on hover.
- Touch targets at least 40 px.
- `prefers-reduced-motion` respected.
- WCAG AA contrast in both themes.

## 12. Don'ts

These were tried and rejected during the design:

- A "medium" chip on every card.
- Tinted lane backgrounds, or status shown twice (dot plus coloured rule, or a status pill plus a status field).
- All-caps labels, monospace dialog titles.
- Accent colour on syntax highlighting or decoration.
- Edit pencils and drag handles on cards; actions that appear only on hover.
- Excerpts of the description on cards.
- A light/dark toggle in the header.
- Tilting dragged cards; tinting the target lane.
- Save and Cancel in a dialog full of switches.
- Indigo (`#4338CA`) as the accent. It was the previous version.

## 13. Implementing the redesign

Work in stages, and verify each against the reference before moving on:

1. **Tokens and theme.** Add `tokens.css` and the fonts. If the app uses shadcn/ui, map its variables to the tokens (see the end of `tokens.css`; note that shadcn's `--accent` is a hover colour, not our accent). Implement Appearance (System / Light / Dark) through the settings API and `data-theme`. Replace every hard-coded colour.
2. **Header.** Mark, board switcher, filter, Workflows, settings, New task. Remove the theme toggle.
3. **Lanes and cards at rest.** Flowing columns, lane headers, the new card layout, empty lane, archived button.
4. **Card interactions.** Click/Enter to open, drag anywhere, keyboard moves, context menu, toasts (Undo, failed move), motion and reduced motion.
5. **Edit task dialog.**
6. **Settings and Server settings.**

After each stage, take screenshots in both themes and compare them with `screens/`. List any differences rather than leaving them silent.

Suggested prompt per stage:

> Read design/DESIGN.md and design/tokens.css. Implement stage 3 (lanes and cards at rest) so it matches design/html/board.html and design/screens/board-light.png / board-dark.png. Use only the tokens; keep existing behaviour and data flow. When done, screenshot both themes and list any differences from the reference.

## 14. Open items

- The 8-second Undo window is a proposal.
- "Older done cards move to the archive" describes my reading of the Done-count setting; confirm against how archiving actually works.
- The Terminal group in Server settings may have more keys than the four shown.
- Assignees: only the empty state ("Assign") is designed.
- The `+ Add` flow for categories and the board switcher menu are not designed yet.
