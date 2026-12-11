# Bulma parts and quick actions

**Status:** done

## What & Why

The editor gains seven Bulma 1.0.4 parts inside text (box, notification, message,
button, tags, columns with column, card), an insert menu for them, and quick actions
for the element that holds the caret, shown floating or static. A page builder package
will use the editor for the text inside each block, and it waits on this package
writing document version 3.

## Done looks like

- A document of version 3 holds each of the seven parts as a typed node whose every
  setting is a fixed value; a value outside its list is refused by the schema.
- `docToHtml` writes the Bulma classes for each node, and `htmlToDoc` reads that HTML
  back into the same node.
- A version 1 or 2 document still passes and comes out as version 3; one that holds a
  new node is refused.
- With `bulmaParts` set, a "Bulma" toolbar button opens a menu that inserts each
  offered part at the caret.
- With `quickActions` set to `floating` or `static`, a bar of actions for the title,
  paragraph, list or link at the caret shows at the element or above the content.
- With the caret inside a part, a settings panel beside the content shows that part's
  fixed settings. A change there changes the part's classes, and so its node. The panel
  also adds and removes columns, tags and card footer links, and removes the part while
  keeping its text.
- A heading has an optional `size` (1 to 6, written `title is-<n>`) and a paragraph an
  optional `lead` (written `is-size-5`), in version 3 only; the title and paragraph
  quick actions set them (decided 2026-12-11, O74, "Add them").
- With both options unset, the editor renders as 1.9.0 does.
- Each new test fails on `main` and passes on the branch; lint, typecheck, tests and
  build pass; the control list names the new controls.

## Out of scope

- Everything of the page builder: elements, layers, inspector, drag and drop, locked
  zones.
- Bulma parts not named above, and Bulma CSS in the package.
- A release or a publish.

## Steps

1. **Schema, version 3** - the seven node types with closed fields, the version gate
   for the new nodes, and the upgrade of a version 1 or 2 document on read.
2. **HTML out** - `docToHtml` writes each node's Bulma markup from fixed class maps.
3. **HTML in** - `htmlToDoc` recognizes each part's markup and reads it into its node,
   dropping classes it does not know.
4. **Sanitizer** - the editor keeps the markup of the parts it offers (the `article`
   and close `button` elements, the close label) and nothing wider.
5. **Insert menu** - the `bulmaParts` option, the toolbar button and the menu, each part
   inserted with its default settings.
6. **Quick actions** - the `quickActions` option, the element at the caret, its actions
   mapped to existing commands, plus "open link" and "make a Bulma button"; the
   floating and the static bar.
7. **Settings panel** - the panel for the innermost part at the caret: closed lists as
   buttons and swatches, booleans as switches, addresses through the existing link and
   image dialogs, adding and removing columns, tags and footer links within their
   limits, and "Remove part". The panel follows read-only mode (decided 2026-12-11,
   O73). A change is made on the part directly, as the table and image properties are,
   and is not on the browser's undo stack: measured in Chrome on 2026-12-11,
   `insertHTML` over a part nests or merges it however the range is drawn, so the
   planned "one undo step" could not be kept with the editor's native undo.
   7a. **Heading size and lead** (O74) - the two fields in the schema with the version
   gate, their classes out and in, and the size and lead quick actions.
8. **Controls and docs** - the control list and a case for each new control; the README
   names the options and the nodes.
9. **Proof** - each test run against `main` to show it fails there, then the full check
   on the branch; a pull request.

## Relevant files

- `src/doc/schema.ts`
- `src/doc/toHtml.ts`
- `src/doc/fromHtml.ts`
- `src/doc/index.ts`
- `src/constants/editorDefaults.ts`
- `src/utils/sanitizer.ts`
- `src/types/config.ts`
- `src/config/defaultConfig.ts`
- `src/config/toolbarConfig.ts`
- `src/components/EditorToolbar.vue`
- `src/components/Editor.vue`
- `src/composables/useFloatingPosition.ts`
- `src/composables/useEditorSelection.ts`
- `src/composables/useEditorHistory.ts`
- `src/components/dialogs/LinkDialog.vue`
- `src/components/dialogs/MediaDialog.vue`
- `tests/doc-schema.test.ts`
- `tests/controls/build-list.ts`

## Record

- Built as planned, steps 1 to 9 and 7a, on the branch `bulma-parts`. Pull request 18
  merged on 2026-12-11 as `6777aed`.
- Published as version 1.10.0 from `cd3baac` (the merge of pull request 19, the version
  bump), by the release `v1.10.0` and publish run 48791502237, which succeeded.
