# Frontend redesign plan

## Goal and scope

Reproduce the supplied Knutpunkt design as closely as practical while preserving the
application's existing behavior. The reference snapshot is in
[`redesign-reference/`](redesign-reference/): `DESIGN.md` defines behavior, followed
by the tokens, HTML mockups, and light/dark screenshots. The mockup HTML is not
production code. Preserve the supplied IBM Plex font license when integrating fonts.

Work on the `redesign` branch. Implement and verify the stages below in dependency
order; keep the board tasks and this document aligned with implementation decisions.
Do not merge to `main` until the final acceptance checks pass.

## Approved product decisions

- Keep the existing overflow archive: Done tasks beyond the locally configured visible
  limit remain Done tasks and appear in the archive view. The current split is by board
  order, not necessarily age. Do not add a persistent manual-archive action or claim
  files are moved.
- Keep confirmation before permanently deleting a task. Do not offer Undo until a
  backend-backed restore design can preserve the original identity. Delete failure
  must be visible.
- Keep appearance, Vim, and Done-count preferences local to the browser. Existing
  explicit light/dark preferences must migrate without changing appearance; new users
  default to System. System follows OS changes.
- Keep the board title backend-persisted and overriding the startup title. Expose the
  configured default separately if needed for the server-settings mockup; don't present
  the current effective title as the configured default.
- Display the current board title and project path but do not add a nonfunctional board
  switcher. Board discovery and switching are out of scope.
- Preserve terminal sessions and tabs, workflows, task creation and editing, archive
  access, keyboard shortcuts, SSE and filesystem-originated updates. Extend the visual
  language to unmocked surfaces without inventing unsupported actions.

## Stages

1. **Foundation and themes** — Integrate the supplied token palette, assets and fonts;
   bridge existing Tailwind/shadcn variables. Implement System/Light/Dark and migration,
   including effective theme for the editor and workflow viewer. Eliminate incompatible
   Catppuccin and hard-coded styling as surfaces migrate. Account for reduced motion.
2. **Header and navigation** — Match the wordmark, project identity, filter and actions.
   Move appearance to Settings, wire Workflows to the existing pane, and retain access to
   terminals and pinned tabs. Filtering must handle title, number and category without
   changing persisted ordering; avoid hijacking shortcuts in editable controls.
3. **Board at rest** — Implement responsive lanes, status dots, counts, lane-specific
   create actions, empty states and archive entry point. Match card layout, typography
   and exception-only chips. Preserve task data and existing order and archive semantics.
4. **Card interactions** — Open cards with click/Enter; implement pointer, touch and
   keyboard moves, accessible context actions, slot/drag visuals, focus and announcements.
   Preserve confirmed delete; on move or delete failure communicate the error and offer
   retry where appropriate. Ensure cancellation and concurrent live updates do not lose
   or incorrectly reorder tasks, including while filtered.
5. **Task editor** — Implement the two-column dialog and small-screen adaptation, title
   focus, Markdown/Preview and priority control; retain create/edit/read-only modes,
   metadata, Vim escape handling and unsaved-change protection. Add the save shortcut.
6. **Settings and server settings** — Implement immediate local preference changes,
   title save on blur, 1–50 validation, system appearance and the grouped read-only
   server view with copy, warning and retry states. Extend the settings API and OpenAPI
   if required to distinguish the configured default from the effective title; regenerate
   frontend types and align affected clients. Show save failures and allow recovery.
7. **Unmocked surfaces and release verification** — Restyle archive, terminal and
   workflow surfaces and other visible controls consistently, preserving functionality.
   Compare screenshots with references, resolve or record differences, and run final
   integration, accessibility and build checks.

The stages describe dependencies, not necessarily individual commits. Board tasks should
be small enough to implement and review independently, and identify their prerequisites.

## Board tasks

| Task | Work | Prerequisites |
| --- | --- | --- |
| #1 | Tokens, fonts and system appearance | None |
| #2 | Header and navigation | #1 |
| #3 | Task filtering | #2; coordinate with #4 and #5 |
| #4 | Lanes and cards at rest | #1 |
| #5 | Card interactions | #3 and #4 |
| #6 | Task editor dialog | #1 |
| #7 | Configured default board title API | None |
| #8 | Immediate settings and server settings | #1 and #7 |
| #9 | Secondary surfaces and release verification | #1–#8 |

## Verification

- After each visual stage compare deterministic screenshots of applicable screens with
  `redesign-reference/screens/` in both light and dark. Record remaining differences
  and rationale in the relevant task or review. Verify both forced and system themes.
- Exercise narrow and wide layouts, scrolling, long titles, empty and populated lanes,
  loading and server errors. Check focus, screen-reader announcements, keyboard and touch,
  target sizes, contrast, and `prefers-reduced-motion`.
- Add focused tests for theme migration, filtering versus underlying order, create/edit,
  move/cancel/rollback/retry, concurrent updates, confirmation and deletion errors,
  archive overflow, preference validation, title precedence and server-setting failures.
- Run `cd frontend && npm test && npm run lint && npm run build`. For backend/API
  changes run `cd backend && ./gradlew test --no-daemon`, regenerate frontend types with
  `cd frontend && npm run generate-types`, and validate affected MCP clients.
- Run `make build` after building the frontend to validate the packaged application;
  verify the packaged UI and the live board with a real backend, not only mocks.
- Before merge ensure all redesign tasks are complete, references match or documented
  differences are accepted, and no existing functionality has regressed.

## Known reference gaps

The supplied design does not specify the populated assignee state, category-add flow,
board-switcher menu, terminal, workflows, archive dialog, or all responsive layouts.
Keep existing functionality, follow the shared design principles, and document material
deviations rather than treating static mockups as complete behavior.

The HTML pages illustrate static states, not full implementations; `theme.js` only
selects preview themes and error states. The mockups also contain some controls smaller
than the spec's 40 px touch target. Follow the accessibility requirement rather than
copying those fixed hit areas, while preserving their visual appearance.

## Stage 1 visual comparison

Compared the running frontend at 1440 × 900 in light and dark against the graphical
profile and board references. The page colors, Plex fonts and supplied interlocked mark
use the reference assets and palettes. Existing layouts intentionally remain different:
the header still has the old controls and no wordmark, the board retains tinted lanes,
expanded cards, shadows and handles, and the task and settings dialogs use their old
layouts. These are covered by tasks #2, #4, #5, #6 and #8. The workflow panel was open
in the mock-API capture and showed a connection error because the separate workflow
service was not running; its visual integration is covered by #9. The Markdown editor
now follows the active palette but its complete reference styling belongs to #6.

## Stage 2 visual comparison

Compared the header with both board references at 1440 × 900 and checked a 360 px
layout. The mark, wordmark, identity, actions, and theme colors follow the reference.
The board identity is deliberately not a switcher and has no chevron. Controls use
40 px targets instead of the mockup's 36 px. On narrow screens the filter wraps onto a
second row, action labels become icons, and the path is hidden; the workflow pane fits
below the header. The filter was temporarily read-only until #3.
An enabled terminal adds an action not shown in the mockup. Board lanes and cards still
use their existing layout, to be addressed by #4 and #5.

## Stage 3 filtering

The filter matches titles and categories case-insensitively and task numbers with or
without `#`. Lane counts include matching archived tasks; the archive button and dialog
show only matches from the original Done overflow, so filtering never promotes archived
tasks onto the board. Drag previews use the complete ordered list without writing to the
query cache; drops resolve positions against the latest full list, including hidden cards.
Light and dark filtered-board captures retain the stage 2 header treatment; lane and card
visual differences remain scheduled for #4 and #5.

## Stage 4 board comparison

Compared the board at 1440 × 900 in light and dark with the supplied board screenshots.
Neutral lanes, status indicators, counts, compact Done cards, chips and the overflow
entry follow the reference. The captures use mock task data rather than the screenshot's
project; the approved non-switching project identity and 40 px controls remain different.
At 360 px the lanes retain a 300 px minimum and scroll horizontally. Long titles clamp
to three lines, chips wrap and each lane scrolls independently; empty and overflowing
lanes were also checked. The archive remains the existing ordered Done overflow.

Click, Enter, mouse drag, keyboard drag/cancel and touch long-press/scroll remain usable
without visible card handles. The full interaction treatment, context actions, feedback
and error handling remain in #5; the existing editor and archive dialog styling remain
for #6 and #9.

## Stage 5 interaction comparison

Compared light and dark browser captures with `screens/card-interactions-{light,dark}.png`.
The card focus ring, faded origin, lifted preview, dashed destination slot, menu and
failure message use the reference palette and shapes. Menu rows are 40 px high for
touch accessibility rather than the mockup's 32 px. The approved behavior retains
permanent-delete confirmation and omits manual Archive and Undo. Move announcements
are provided to screen readers rather than as an additional visible toast.

The drop overlay settles immediately rather than animating back toward a potentially
stale source position, and neighbours open the slot without the mockup's slide animation;
reduced-motion users also get instant transitions. Pending moves
are rendered separately from the authoritative task cache, so cancellation or failure
does not undo concurrent task events. A retry resolves the original destination against
the latest task order; if the destination card has left its lane, the user must choose
a new destination. A successful move whose refresh fails is reported separately and
retries the refresh rather than repeating the move.

## Task #6 editor comparison

Compared the editor at 1440 × 900 in light and dark with
`screens/edit-task-{light,dark}.png`, and checked 360 × 740 and 900 × 480 layouts.
The dialog, editor and metadata follow the reference; on narrow screens metadata moves
below the editor and the body scrolls independently of the footer. The captures use
different task data and show the actual board behind the scrim.

The existing CodeMirror fold controls and optional Vim indicator remain visible. Populated
assignees, category entry and read-only archive access extend the unmocked states.
Controls are enlarged where practical for touch, so chips and actions may occupy more
space than in the mockup. Deletion retains the approved confirmation without Undo.

## Task #9 release verification in progress

The archive and terminal dialogs now use the shared surface tokens and fit narrow
viewports. The archive table scrolls horizontally on narrow screens to retain its
columns. Tabs scroll horizontally, and the workflow pane starts collapsed on narrow
screens but can still be opened from the header. The terminal session list reports a
load failure and offers retry rather than presenting it as an empty list.

The packaged application was exercised against an isolated real backend using Chrome.
At 1440 × 900 the settings and server-settings normal and error views were compared
with their light and dark references. Intentional differences include showing both
effective and configured titles, additional terminal and SSE settings, and archive
overflow wording. Settings are vertically centered rather than positioned at the
reference's fixed top offset; the server dialog remains nested above Settings and its
scrim is consequently darker. The settings switch and some spacing differ from the
reference. On 2026-12-25 the user accepted, for now, these differences and those recorded
above for the header, cards and task editor.

At 360 × 740, with reduced motion and touch enabled, the archive, terminal session
picker and workflow pane opened; the keyboard filter shortcut also worked. On the
isolated board, an API-created task
appeared through SSE; filtering, keyboard-menu movement, and confirmed deletion
worked. Archive overflow appeared after a refresh. System light and dark appearance,
Done-limit validation, and server-settings load failure and retry were exercised.
A failed title save triggered by closing Settings now keeps the draft visible and
offers retry or explicit discard; closing waits for a pending title save.

Additional Chrome checks used an isolated backend with terminal support. A real
terminal session was created, used, reconnected, pinned and unpinned; retained
output was checked on a narrow screen in light and dark. Emulated touch events
successfully moved a card, opened its action menu, scrolled a lane and cancelled a
drag. Keyboard checks covered the terminal dialog's focus trap and return to its
opener and confirmed the collapsed workflow pane is not reachable by Tab. The pane
is now inert while collapsed, and the project path uses accessible text rather than
an invalid label. Axe scans found no violations on the board, terminal picker or
settings at 1440 × 900 light and 360 × 740 dark with reduced motion.

A fixture matching the workflow viewer's API exercised instance list, detail graph
and back navigation. The service on port 8081 did not expose the expected workflow
API, so this is not a live workflow verification. Physical touch devices and a
screen reader have not been tested.

Filesystem edits invalidate the backend cache, but the open board does not update
until refreshed: task events and filesystem events are deliberately separate, and
the frontend subscribes to task events. This behavior is not treated as an
established release blocker.

The incomplete archive overflow after rapid API task creations had two reproducible
causes: the task stream does not replay events, so tasks created before it connected or
while it reconnected were missed; and a list request already in flight could overwrite
tasks added by events. The board now refetches whenever the stream connects and replaces
an in-flight list request when an event arrives. The server sends its initial ping only
after subscribing the client. Regression tests cover the provider used by the app. In the
packaged application, an open board showed all 40 tasks created while it was disconnected
without a page refresh.

On 2026-12-25 the packaged application was compared again with the board, card menu and
failed-move, editor, settings, settings-error, server-settings and load-failure references,
at 1440 x 900 in light and dark, using the mockup's own tasks. New task, Markdown preview,
archive and delete confirmation were also checked, as were the board, editor, settings,
server settings and archive at 360 x 740. The following mismatches were fixed:

- The collapsed workflow pane cast its shadow over the right edge of the board.
- The workflow viewer's bundled Tailwind utilities overrode the application's responsive
  classes, centering dialog headings. Its styles now load in a lower cascade layer. With
  fixture data the instance list is unchanged; the detail graph now fills the pane height.
- Dialogs other than the editor used a darker backdrop than the scrim token, larger titles
  and title-case headings. The delete confirmation used the page color, not the surface.
- Long server-settings paths lost their end, and overlapped their label at 360 px. They now
  truncate in the middle and move below the label on narrow screens.
- Inline code in the Markdown editor had no chip background, the network warning had no
  icon, and the settings switch did not follow the specified size and border.

The backticks around inline code are outside the chip background, unlike the mockup, and
the context menu omits the mockup's delete-key hint because there is no such shortcut.
Drag visuals and animations could not be judged in this pass because the browser window was
in the background; the stage 5 comparison covers them. The workflow pane now starts
closed instead of covering the Done lane; a pane left open is still remembered.

The workflow pane was also verified on 2026-12-25 against a live dirigent service (0.1.0,
`294b485`) consuming an isolated board's task events. Moving a task to Ongoing started a
run, which appeared in the open list and completed there without a refresh. The detail
graph updated its steps live. Two problems outside this repository were found:

- `@dirigent/workflow-viewer`: the detail header keeps showing RUNNING after the run
  finishes, until the run is reopened.
- dirigent reports a run that ends in a `fail` step as COMPLETED rather than FAILED.

Known gaps, accepted by the user: physical touch devices and a screen reader have not been
tested. Touch was exercised with emulated events, and accessibility with keyboard and axe.

Final checks on 2026-12-25: 397 frontend tests, frontend lint and build, backend tests, the
MCP build and `make build` passed.

Remaining work: review and merge.

Checks run during this stage:

- `cd frontend && npm test`: passed (384 tests).
- `cd frontend && npm run lint`: passed.
- `cd backend && ./gradlew test --no-daemon`: passed.
- `cd mcp-server && npm run build`: passed.
- `make build`: passed (including frontend production build and packaged JAR).
- `cd frontend && npm test -- src/components/Header.test.tsx src/components/workflow/WorkflowViewerPane.test.tsx src/components/terminal/TerminalDialog.test.tsx`:
  passed (45 tests) after the accessibility fixes.
- `cd frontend && npm run lint && npm run build`: passed after the accessibility fixes.
- `cd backend && ./gradlew shadowJar --no-daemon`: passed after rebuilding the frontend.

The initial frontend test run on Node 26 failed because Node supplied an undefined
`localStorage` to jsdom; test setup now provides an in-memory implementation only
when it is unavailable. The production stores continue using browser storage.
