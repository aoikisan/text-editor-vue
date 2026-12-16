# A host supplies the address of an inserted image

**Status:** done

## What & Why

An author who inserts an image can upload a file or type an address. A host that keeps
its own stored pictures has no way to offer them: the author has to know the address
and type it. `@aoikisan/content-builder-vue` 0.12.0 already gives its host a `pictures()`
list for the image layer of a block, and asked for the same inside a rich-text document
(its row N13, received 2026-12-16). This plan adds one option the editor calls when the
author wants a stored picture, which the host answers with an address.

## Done looks like

Each check is measured in this repository, on the machine that writes it: in jsdom by
`npm test`, or in a browser on the page `npm run controls:page` serves from the build.

- With no option passed, the image panel and every recorded control case are as in
  1.12.0. Measured by `npm test` and `npm run controls -- --check`.
- With the option passed, the author can ask the host for a picture from the image
  panel, and the host's function is called once per ask. Measured in jsdom.
- When the host answers with an address, the image is inserted where the panel was, with
  the alt text, width and height the host gave, and the panel closes. Measured in jsdom,
  and once in a browser on the built package.
- When the host answers with nothing, the panel stays open as it was, so the author can
  still upload a file or type an address. Measured in jsdom.
- An address from the host passes the same rules as a typed one: `relativeUrls`,
  `allowDataImages`, the safe-address check and the length limit. One that fails them
  inserts nothing and shows the panel's own message. Measured in jsdom, one case per
  rule.
- When the host's function throws or rejects, nothing is inserted and the panel shows a
  message. Measured in jsdom.
- A second ask while the first is unanswered, or an answer that arrives after the panel
  was closed, inserts nothing. Measured in jsdom.
- The option is in the shipped types, in the README's options, and the files loaded with
  the editor stay within the bundle budget. Measured by `npm run types:nodenext` and
  `npm run bundle:budget`.

## Out of scope

- Where a host stores its pictures. The editor makes no folder, uploads nothing new and
  lists nothing: it takes the address the host gives. See "The host's folders" below.
- Who may see a picture. The editor cannot know whether an address is public. A host
  that offers the author a picture only staff can open gets a document that shows a
  broken image to everyone else; keeping such pictures out of the list is the host's.
- A picture browser inside the editor (thumbnails, folders, search). The host draws its
  own chooser and answers with the result.
- The image properties dialog of an image already in the document. It keeps its typed
  address.
- A card's image in the Bulma parts. It goes through the same panel rules later, in a
  plan of its own if it is asked for.
- Any change to `imagesUploadHandler`, `imagesUploadUrl` or `imagesDeleteHandler`.

## The option

The shape, worked out from the code as it is. What it rests on is named with each line.

- One optional function in the editor's options, `imagePicker`, with a snake case
  alias as the other image options have (`images_upload_handler` beside
  `imagesUploadHandler` in `src/types/config.ts`).
- It takes no argument and returns a promise of a picture or of nothing:
  `{ src, alt?, width?, height? }`, or `null` or `undefined`. The four fields are the
  ones `ImageValue` in `src/types/image.ts` already has, so the answer goes into the
  same `insertImage` call the upload and the typed address use.
- `width` and `height` are numbers of pixels in the answer, as `pictures()` of the page
  builder gives them, and are written as the panel writes a size today.
- The answer goes through the checks of `insertUrl` in
  `src/composables/useInlineImageUpload.ts`, unchanged. A host that answers with a path
  such as `/media/image/a/2026_12/x.webp` therefore needs `relativeUrls` on, as a typed
  path does.
- It is additive: a minor version. The document format does not change.

## The host's folders

Recorded from the request of 2026-12-16, with what holds and what does not.

The proposal: the application keeps a public folder `a` and a staff-only folder `s`,
as `/media/<type>/a/yyyy_mm/` and `/media/<type>/s/yyyy_mm/`.

- The application here is the host (a site, or the page builder's host), not this
  package. The editor runs in the browser and makes no folder. Nothing of this layout is
  built in this repository; the option above works with either address unchanged.
- The letter in a path protects nothing by itself. A file under `/media/.../s/` is as
  public as one under `a` unless the server that answers `/media/` checks the session
  for that prefix. That check belongs to the host.
- A picture from `s` placed in a document that visitors read is a broken image for
  them. A host that keeps `s` leaves those pictures out of what `imagePicker` offers for
  a public document.
- A layout by type, letter and month, and a staff-only store, are decisions for the
  host project's own spec, carried there on the user's word.

## Steps

1. **The option and its types** - add the option and its alias to the options, the
   resolved options and the exported types, with its default of none.
2. **The ask in the panel** - the image panel offers the host's pictures when the
   option is there, calls it, and treats the answer as the Done list says: insert, stay
   open, or show a message.
3. **Tests** - one test per line of the Done list, each seen failing before the change,
   and a mutation table for the checks on the answer.
4. **Controls and documents** - a control and its cases for the new ask if it is a
   control of its own, the README's options, and the page-builder session told of the
   version that has it.

## Decided

- The ask is a third choice in the image panel, beside the file and the address
  (2026-12-16). The host's function is called only when the author picks that choice,
  so an author who uploads or types an address meets nothing new. Calling the host
  before the panel opens was the other option and was not taken.

## Record

- Steps 1 to 3 are built (2026-12-16). The option is `imagePicker`, with `image_picker`
  as its other name, and the types `ImagePicker` and `ImagePick` are exported. The image
  panel draws "Choose a picture" as its third choice only when the option is given.
  `tests/image-picker.test.ts` holds one test or more per line of the Done list.
- Two things the Done list did not say, decided while building. A width or a height
  that is not a number above zero is taken as not given, and one that is not whole is
  rounded. While the host is asked, every choice of the panel but Cancel is off.
- Step 4, the control. The choice is a control of its own in
  `tests/controls/controls.json`, so the controls page passes a picker that answers with
  one picture, and its case is recorded from a run in Chrome on the built package: the
  image is written with its address, alt text, width and height. The eight route records
  were made again, since each counts every case.
- Step 4, the version (2026-12-16). 1.13.0 is published with the option, and the
  page-builder session was told of it that day, with the option's shape and what it has
  to do. Every step is built.

## Relevant files

- `src/types/config.ts`
- `src/types/image.ts`
- `src/types/upload.ts`
- `src/composables/useInlineImageUpload.ts`
- `src/components/images/InlineImageUpload.vue`
- `src/components/images/InlineImageUploadPortal.vue`
- `src/components/Editor.vue`
- `src/commands/insertCommands.ts`
- `README.md`
- `src/utils/config.ts`
- `src/index.ts`
- `tests/image-picker.test.ts`
- `tests/controls/page/page.js`
- `tests/controls/cases.json`
- `tests/controls/routes.json`
