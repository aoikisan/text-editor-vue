# Modernize the editor in the browser

**Status:** active

## What & Why

This plan modernizes the editor component itself: the part a person types into. Today
there is one fixed layout. The menubar, toolbar and status bar are on or off, and every
small edit opens a modal dialog. A site has several places that need different editors:
a comment box, a post, a page, an email. Each one should get an editor shaped for its
purpose, with a short menu, without the site having to put that editor together from
twenty options.

## Done looks like

- An editor set to `layout` shows that layout's frame:
  - `classic` is what 1.10.0 shows.
  - `compact` is a toolbar only, with overflow.
  - `inline` has no frame. Its toolbar pops in at the selection.
  - `panel` puts a settings panel beside the content.
- A layout can be combined with any `preset`.
- An editor set to `preset` (`comment`, `post`, `page`, `email`) shows that preset's menu
  and plugins and nothing else.
  - `toolbar`, `menubar` and `plugins`, when they are given, still win over the preset.
- Small edits open as a popin: a popover anchored at the element. They no longer open a
  modal dialog. The small edits are:
  - a link's address and target;
  - an image's alt text and size;
  - a table cell;
  - a quick action's options.
- Large tasks open as a popout, a drawer beside the content: source, preview, find and
  replace, merge tags, the Bulma settings panel. Closing a popout returns focus to where
  it was opened.
- A change made by a quick action, by the settings panel or from a popin is undone by
  Ctrl+Z.
- The playground has one route per layout and one per preset. The browser control run
  passes on each route.
- An editor that sets no new option renders and behaves as 1.10.0 did. The existing
  tests pass unchanged.
- The built main bundle stays under a size budget. A check fails the build when the
  bundle goes over it.
- Every check runs in CI:
  - each new test is shown to fail without its change, recorded in a mutation table in
    the pull request;
  - typecheck, lint and build exit 0;
  - the control list is current.

## Out of scope

- The server half: validating, rendering and storing documents. That is
  `modernize-backend.md`.
- A new document version or new document nodes.
- A popout into a separate browser window. It is deferred until the drawer has been
  used; it is brought back by a decision recorded in this plan's Record.
- Collaborative editing, comments in the margin, and track changes.
- Leaving Vue, or replacing the Bulma classes the document writes.

## Steps

1. **Split the shell from the core.** Separate the editing core (content, selection,
   commands, history) from the frame drawn around it. This also removes the size warning
   lint gives on the main component today.
2. **Layouts.** Add the four layouts as frames over the same core, with `classic` as the
   default. The inline layout's toolbar pops in at the selection and hides when the
   selection collapses.
3. **Purpose presets.** Add the four presets. Each preset names its toolbar groups, menus
   and plugins. The table in the README is generated from the preset list, so the two
   cannot drift apart.
4. **Popins.** Build one anchored popover on the browser's native popover support. Move
   the four small edits into it, each with Escape to close and focus return.
5. **Popouts.** Build one drawer and move the five large tasks into it. A dialog that is
   not moved keeps working as it does today.
6. **One undo history.** Record class changes, panel changes and popin changes on the
   editor's own history, so Ctrl+Z undoes them in order with typed text.
7. **Fewer native commands.** Replace the browser's native formatting command with the
   editor's own range commands, one command group at a time. Each group is closed by
   tests run in the browser.
8. **Bundle budget.** Load dialogs and the large data lists (emoji, special characters)
   only when they are opened. Set the budget from the measured size after this step.
9. **Keyboard and screen readers.** Give the toolbar one tab stop with arrow keys inside
   it, label every popin and popout, and test the focus order in each layout.
10. **Playground routes and docs.** Add a route per layout and per preset to the
    controls page, extend the control run to them, and document each layout and preset
    in the README.

## Open decisions

These are the user's: what a screen shows and where.

- Which layouts ship first. Proposed: `classic`, `compact` and `inline`, with `panel`
  after them.

## Record

- Step 1 is built. The core is one composable that draws nothing; `Editor.vue` is the
  classic frame over it and keeps its props, events, slots and exposed methods. The
  other frames are built in step 2 over the same composable.
- Step 2 is built, all four layouts, as `init.layout`. They are drawn by `Editor.vue`
  from one template rather than one component each, so the slots stay in one place.
  `compact` and `inline` draw no menubar and no status bar even when init asks for them.
  `panel` shows a hint in the panel column while no Bulma part is at the caret. A value
  that is not a layout is `classic`. The open decision on which layouts ship first now
  decides only what a release carries. The README section for the layouts is written in
  step 10.
- Step 3 is built, as `init.preset`, with the list in `src/config/presets.ts`, exported
  as `EDITOR_PRESETS`. The buttons, menus and plugins of each preset, and `inline` as
  the layout of `comment`, were approved by the user on 2026-12-13 as built in the pull
  request for step 3. The README table is written from
  the list by `npm run presets:table`, and CI fails when it is stale. The menubar draws
  its menus in its own order, so each list is written in that order.
- Step 4 is built. The four small edits are the link, the table cell, the image, and
  the colors a quick action opens (text color and highlight). Each one opens at what it
  edits, in one popin component, and every other dialog stays a modal. The popin uses
  the native popover where the browser has it and the editor's fixed positioning where
  it does not. Escape, Cancel or a press outside closes it, and the focus goes back to
  where it was.
- Correction to the step as written: the code had no image dialog. An image's size
  was set only by dragging its handles, and its alternative text only from the file
  name. The image popin (alternative text, width and height in whole pixels) is new UI,
  opened from an "Alt" button placed beside the delete button on the selected image.
  The user approved that placement on 2026-12-13.
- Step 5 is built. One drawer component sits at the end of the content area. Source,
  preview, and find and replace open in it in place of a modal, and the content makes
  room for them, so the text stays in view and can be edited. In an editor under 640 px
  wide that drawer covers the content instead. The merge-tag sidebar and the Bulma
  settings panel were already beside the content; they now use the same drawer and keep
  their widths. The Bulma panel makes room as before, and the merge tags cover the end of
  the content as before. Escape closes a
  drawer, and the focus goes back to where it was when it opened. When a large task
  closes, the editor puts the caret back where it was. The Bulma settings follow the
  caret, so they have no close button, and Escape in them puts the caret back at the
  start of the part. The control run finds a drawer opened in place of a dialog, the same
  way it finds a popin.
- Step 6 is built. The editor keeps its own undo history and no longer uses the
  browser's. The browser's undo only held what its own commands and typing did. The
  quick actions, the Bulma settings, the popins and the table and image properties change
  the DOM directly, so Ctrl+Z skipped them. The history records each state the editor
  publishes, with the caret. Typing is one step until a pause of one second or a change
  of another kind, and the last 100 states are kept. Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z, the
  Undo and Redo buttons and menu items, the exposed `undo` and `redo`, and the browser's
  own undo all go through it. A value set from outside starts the history again, as
  before.
- Step 7, first group: the inline marks. Bold, italic, underline, strikethrough,
  superscript and subscript are written by the editor on the range. They write the
  elements the browser wrote (b, i, u, strike, sup, sub), so the recorded control cases
  are unchanged, and they read strong, em, s and del as the same marks. A mark toggled
  at a caret waits for the text typed there, as the browser's did, and the browser's own
  mark input is taken in their place. A mark is read from the elements around the text,
  not from the computed style, so bold on a heading wraps it in b where the browser
  wrote a span that unbolds it. Typing through an input method does not take a waiting
  mark. The next groups are alignment and indent, lists, and clearing the formatting.
- Step 7, second group: alignment, indent and outdent of blocks are written by the
  editor. They write what Chrome's command wrote, measured on 2026-12-13: text-align on
  each block the selection touches, and a blockquote with a 40px start margin around a
  run of blocks. Text that sits in the content itself goes in a div when aligned and in
  the quote when indented. In a list item, indent and outdent still run the browser's
  command, until the lists group. One difference: outdenting one block of a quote
  splits the quote and keeps the block, where Chrome dropped its paragraph and left a
  line break. The groups left are lists and clearing the formatting.
- Step 7, third group: lists are written by the editor. Bulleted and numbered lists,
  their marker styles, the checklist, and indent and outdent in a list item no longer
  call the browser. They write what the browser's command gave once the editor had
  cleaned up after it in 1.10.0: each block becomes an item and the block itself goes,
  a list joins a plain list of its kind beside it, an item taken out becomes a
  paragraph, and items of the other kind are split out into a list of this kind.
  Indent nests the items in a list of the same kind inside the list, where the browser
  put them. One difference, re-recorded in two control cases: outdenting an item from a
  list inside an item puts it after that item, where the browser wrote an item inside
  an item that no parser keeps. The group left is clearing the formatting.
- Step 7, fourth group, first part (4a): the block format is written by the editor, for
  the block menu, Clear formatting's reset to a paragraph and the list cleanup. It
  writes what Chrome's formatBlock wrote, measured on 2026-12-13: blocks next to each
  other that change are joined into one with a break between them, a block that has
  the tag already is left, and the new block keeps only the style of the last block
  that has one. Where Chrome wrote HTML that no parser keeps (a list inside a heading,
  a paragraph inside a pre, a heading inside a paragraph), the editor writes the block
  in the list item, turns the whole pre, or turns the whole paragraph. Undo and redo
  left the table of browser commands; the editor's history already ran them. The second
  part (4b) is Clear formatting's removeFormat and unlink, measured in Chrome and
  recorded as control cases first, since two cases cover it today. After it, F6 closes
  with the count of browser commands left.
- Step 7, fourth group, second part (4b): Clear formatting and Remove link are written
  by the editor. Chrome's removeFormat and unlink were measured on 2026-12-13 and
  recorded first, in twelve new control cases on Clear formatting. Clear formatting
  takes off the elements Chrome took off (b, i, u, s, sub, sup, code, font and the
  rest; del, mark and abbr stay), a span's text styles, the selected text's links, and
  the text styles of the blocks it touches (text-align, color, font; a margin, a
  background or a direction stays), then resets the blocks to paragraphs as before. A
  part of a run or a link is split around the selection. At a caret only the block
  changes. Remove link, in the link dialog and the quick actions, takes the selection
  out of its links the same way. Two differences: an emptied style attribute goes,
  where Chrome left style="", and an empty named anchor beside the selection stays,
  where Chrome's unlink removed it. The reset to a paragraph now leaves a list item as
  it is, where it had written a paragraph around the list that a parser splits back
  out. F6 closes here: 19 browser commands moved over the four groups, and seven are
  still called: fontName, foreColor and hiliteColor with the styleWithCSS switch for
  fonts and colors, and delete, paste and selectAll, which are the browser's own
  editing of the selection.
- Step 8 is built. Each of the fifteen dialogs is loaded the first time it is opened,
  and the emoji and special-character lists load with their dialogs. The build now
  writes several files where it wrote two, and an application's bundler follows the
  imports by itself. Measured on the built package: the files loaded with the editor
  went from 338,226 bytes in 2 files to 283,942 bytes in 7. The budget is 290,000
  bytes. `npm run bundle:budget` follows the static imports from the entry file, adds
  the sizes up, and exits 1 over the budget and 2 when it cannot measure. It runs in
  CI, before a publish and before a release. With the emoji dialog imported the old
  way it reads 305,274 bytes and fails. In Chrome, the 114 controls that open or work
  inside a dialog were driven on this build, and their 161 cases came out as recorded.
- Step 9 is built. The toolbar is one tab stop: Tab reaches one of its controls, and the
  right and left arrows, Home and End move between them, around the ends and past a
  disabled control. The More row and the + Bulma button are part of the same run. A key
  pressed with Alt, Ctrl or the command key stays with the control, and so do the keys
  of an open toolbar menu. On a select, the up and down arrows still change the value;
  left, right, Home and End now move along the toolbar. The popins and popouts already
  had their names from the title each is given; tests now hold them, with the focus
  order of the four layouts. Not covered: the arrows do not swap in a right-to-left
  toolbar, the menu bar still has a tab stop per menu, and the quick actions bar is as
  it was.
- Step 10 is built. The controls page answers at `/layout/<name>` and `/preset/<name>`,
  one route per layout and per preset, and draws the editor that route names. A run on
  a route presses the same controls with the same cases and changes no case: it is
  recorded in `tests/controls/routes.json`, as the controls the route does not draw and
  the cases where it wrote other HTML than `tests/controls/cases.json` has. A route
  passes when the second list is empty. All eight pass. `classic`, `panel` and the
  `page` preset drive all 513 cases; `compact` 318, `inline` 308, `email` 421, `post` 286
  and `comment` 119. A control the route could not reach at that moment counts as not
  drawn: in `inline`, Redo, because the toolbar goes when Undo collapses the selection.
  The README has a Layouts section and the addresses of the routes. The runs were made
  in headless Chrome, where the page is not slowed down as it is in a window out of
  view; a run of every control takes about nine minutes there.
- The route runs have a command. `npm run controls:routes` starts the page's server,
  opens each route, or the ones it is given, in headless Chrome, prints the server's
  line for each and stops both. It exits 1 when a route wrote other HTML or gave no
  result in its time, and 2 when it could not start: no build, no Chrome, a name that
  is not a route. It is run by hand, not in CI.

## Relevant files

- `src/components/Editor.vue`
- `src/composables/useEditorCore.ts`
- `src/composables/useInlineToolbar.ts`
- `src/components/InlineToolbar.vue`
- `src/config/presets.ts`
- `scripts/presets-table.mjs`
- `src/components/EditorToolbar.vue`
- `src/components/EditorMenuBar.vue`
- `src/components/EditorDialogs.vue`
- `src/components/dialogs/EditorPopin.vue`
- `src/components/dialogs/EditorDrawer.vue`
- `src/components/merge-tags/MergeTagSidebar.vue`
- `tests/controls/page/page.js`
- `src/components/dialogs/BaseDialog.vue`
- `scripts/check-bundle-budget.mjs`
- `src/composables/useRovingTabStop.ts`
- `tests/toolbar-keyboard.test.ts`
- `scripts/controls-routes.mjs`
- `tests/controls/routes.json`
- `tests/control-routes.test.ts`
- `src/components/dialogs/ImagePropertiesDialog.vue`
- `src/components/images/ImageResizeOverlay.vue`
- `src/components/menus/FloatingMenu.vue`
- `src/components/bulma/QuickActions.vue`
- `src/components/bulma/BulmaPartPanel.vue`
- `src/composables/useEditorHistory.ts`
- `src/composables/useNativeEditorCommand.ts`
- `src/commands/inlineMarks.ts`
- `src/commands/listCommands.ts`
- `src/commands/checklistCommands.ts`
- `src/commands/blockCommands.ts`
- `src/commands/formatCommands.ts`
- `src/composables/useFloatingPosition.ts`
- `src/composables/useBulmaEditing.ts`
- `src/config/toolbarConfig.ts`
- `src/config/menuConfig.ts`
- `src/config/defaultConfig.ts`
- `src/types/config.ts`
- `scripts/controls-page.mjs`
- `scripts/controls-routes-run.mjs`
- `vite.config.ts`
