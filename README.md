# @erag/text-editor-vue

A Vue 3 rich text editor built with native browser APIs, flexible configuration, and full TypeScript support. It provides a responsive editing experience for applications that need rich formatting, structured content, dynamic data, media handling, and accessible controls without relying on an external editor framework.

## Sponsor

This package is not sponsored. If you would like to sponsor it, donate to a charity that helps the less fortunate. That is a good way to sponsor.

## Key features

- 🪶 **Small runtime** - Vue is the peer dependency. zod is the one dependency, and only the document entry loads it.
- ✍️ **Rich text formatting** — paragraphs, headings, fonts, font sizes, line height, colors, alignment, indentation, blockquotes, inline code, superscript, and subscript.
- 📋 **Lists and structured content** — bulleted lists, numbered lists, nested lists, configurable list styles, and keyboard-friendly indentation.
- ↩️ **Editing history** — undo, redo, selection-aware formatting, clear formatting, cut, copy, paste, and plain-text paste.
- 🧭 **Responsive interface** — configurable menubar, adaptive toolbar overflow, nested menus, floating popovers, dialogs, and status bar.
- 🔗 **Links and anchors** — insert, edit, validate, unlink, target selection, safe URL handling, and anchor insertion.
- 🖼️ **Image workflow** — file selection, drag-and-drop, pasted images, custom uploads, URL uploads, progress, validation, resizing, alignment, and server-removal callbacks.
- 🎬 **Media support** — video, audio, poster images, width, and height controls.
- 📊 **Table editing** — grid insertion, row and column controls, merge and split cells, headers, cell properties, alignment, borders, colors, and keyboard navigation.
- 👥 **Mentions** — static or asynchronous `@mention` suggestions, avatars, descriptions, keyboard navigation, insertion, removal events, and custom slots.
- 🧩 **Merge tags** — grouped dynamic tags, caret suggestions, sidebar browsing, keyboard navigation, selection events, and consumer-provided values.
- 📄 **Reusable templates** — grouped templates supplied through configuration and inserted at the current editor selection.
- 😊 **Content tools** — emojis, searchable special characters, horizontal rules, anchors, and configurable date and time formats.
- 🔍 **Document tools** — find and replace, word and character counts, source-code editing, preview, fullscreen, visual aids, show blocks, and editor-only printing.
- ⚙️ **Flexible configuration** — reactive options for toolbars, menus, plugins, formats, colors, dimensions, uploads, content styles, sanitization, URLs, mentions, merge tags, and templates.
- 🔌 **Complete Vue API** — `v-model`, typed props, events, slots, exposed methods, runtime configuration updates, disabled mode, and readonly mode.
- ⌨️ **Keyboard support** — editor shortcuts, accessible menu navigation, dialog focus management, table navigation, and suggestion controls.
- ♿ **Accessible controls** — ARIA labels, roles, live regions, focus restoration, active states, disabled states, and screen-reader-friendly interactions.
- 🧼 **Paste cleanup** — sanitized formatted HTML, plain-text paste, pasted-image upload, unsafe attribute removal, and practical Word and Google Docs normalization.
- 🛡️ **Safer HTML handling** — internal allowlist sanitization, safe URL checks, restricted embed handling, script removal, unsafe event removal, and SSR-safe initialization.
- 🎨 **Application-safe styling** — responsive light/dark editor UI, package-scoped selectors, consistent BEM naming, and prefixed `erag-` classes and CSS variables.
- 📦 **Publishing-ready package** — ESM bundle, generated TypeScript declarations, tree-shakable exports, stylesheet export, Vue peer dependency, and Node.js 24 build support.

## JSON document

The editor's `v-model` is an HTML string. From 1.4.0 the package also has a JSON form of that content, for a site that stores what the editor holds. The site stores the document, not the HTML, and builds its HTML from the document. No markup that a visitor sent is stored or rendered.

It is a second entry, `@aoikisan/text-editor-vue/doc`. It loads no Vue component and no stylesheet, so a server can import it.

```ts
import { docToHtml, htmlToDoc, parseDoc } from '@aoikisan/text-editor-vue/doc';

// In the browser: the editor's HTML becomes a document.
const doc = htmlToDoc(html);

// On the server: check what arrived, then store it.
const result = parseDoc(JSON.parse(body));
if (!result.ok) {
    // answer result.status (400 or 422) and store nothing
}

// On the server, or at build time: HTML for the page.
const safeHtml = docToHtml(result.doc);
```

| Export            | Needs a DOM | What it does                                                                                                                                   |
| ----------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `docSchema`       | no          | A zod schema. It refuses a node kind or a key it does not know, a link or image address a page may not have, and a document over its limits.   |
| `createDocSchema` | no          | The same schema with other limits.                                                                                                             |
| `docToHtml`       | no          | Checks the document against the schema, then writes HTML. Every text and every attribute value is escaped. It throws on a document that fails. |
| `htmlToDoc`       | yes         | Reads HTML into a document and checks it. It throws where there is no DOM, unless it is given a parser (below).                                |
| `parseDoc`        | no          | Checks a value and says how to answer it: the document as version 3, or every issue marked as a shape fault (400) or a rule fault (422).       |
| `docJsonSchema`   | no          | The document as JSON Schema. The same file ships as `@aoikisan/text-editor-vue/doc.schema.json`.                                               |

The document is a closed set of nodes:

- Blocks: `paragraph`, `heading`, `quote`, `codeBlock`, `list` (`bulleted`, `numbered`, `checklist`), `table`, `rule`.
- Inline: `text` with marks (`bold`, `italic`, `underline`, `strike`, `sup`, `sub`, `code`) and an optional `color`, `background` and `size`; `link`; `image`; `break`.

From 1.5.0 the document is version 2: each editor control that sets something on the content has a field. The schema passes a version 1 document and reads it as the current version; `htmlToDoc` writes version 3 (below).

| Node                   | Field                              | Values                                                                                                                                |
| ---------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `text`                 | `font`                             | One family name: letters, digits, spaces and hyphens, up to 64 characters.                                                            |
| `text`                 | `lineHeight`                       | A number from 0.5 to 4, with at most two decimals.                                                                                    |
| `list`                 | `style`                            | Bulleted: `disc`, `circle`, `square`. Numbered: `decimal`, `lower-alpha`, `upper-alpha`, `lower-roman`, `upper-roman`, `lower-greek`. |
| `link`                 | `title`                            | Text, up to 300 characters.                                                                                                           |
| `anchor` (inline)      | `id`                               | Letters, digits, `_` and `-`, up to 64 characters.                                                                                    |
| `paragraph`, `heading` | `indent`                           | A whole number from 1 to 8.                                                                                                           |
| `table`                | `width`                            | A number with `px` or `%`.                                                                                                            |
| `table`                | `border`                           | `style` (`solid`, `dashed`, `dotted`, `double`, `none`), `color`, and `width` in whole pixels up to 20.                               |
| `table`                | `background`, `align`              | A color, as on text. `left`, `center` or `right`.                                                                                     |
| `table`                | `padding`                          | The padding of every cell, in whole pixels up to 100.                                                                                 |
| table cell             | `scope`, `align`, `valign`         | `row` or `col`, on a header cell only. `left`, `center`, `right`. `top`, `middle`, `bottom`.                                          |
| `video` (inline)       | `src`, `width`, `height`, `poster` | An `https:` or relative address; whole pixels. It is written with `controls` and never with autoplay.                                 |
| `audio` (inline)       | `src`                              | An `https:` or relative address.                                                                                                      |
| `image` (inline)       | `align`                            | From 1.7.0: `left`, `center` or `right`, for an image the editor's alignment buttons made a block. An image never aligned has none.   |

`docToHtml` writes an anchor's id, and a link to that anchor inside the same document, with the prefix `doc-`, so an id typed in the editor cannot take the name of something a page's scripts look up. The editor's Increase indent is read as `indent`, not as a `quote`.

`docToHtml` writes every image with `style="max-width:100%;height:auto"` beside its `width` and `height`. The image then keeps its own ratio on any page: without it, a page that narrows images squashes one that has a `height`, and the shape depends on that page's stylesheet.

### Bulma parts, document version 3

The document is version 3: it adds seven Bulma parts. A version 1 or 2 document still passes and is read as version 3; a version 1 or 2 document that holds a Bulma part is refused. No node stores a class name or markup: each setting is a field with a closed list of values, and `docToHtml` writes the Bulma 1.0.4 classes. The package ships no Bulma CSS; the page that shows the HTML loads it.

| Node                | Fields                                                                                                                                                                |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `box`               | `content`: blocks.                                                                                                                                                    |
| `notification`      | `color`, `light`, `close`, `content`.                                                                                                                                 |
| `message`           | `color`, `size`, `close`, an optional `title` (inline), `content`.                                                                                                    |
| `button` (inline)   | `href`, `newTab`, `color`, `size`, `light`, `outlined`, `rounded`, `content` (text).                                                                                  |
| `tags`              | `size` (`normal`, `medium`, `large`) and 1 to 50 `items`, each `text` (up to 100 characters), `color`, `light`, `rounded`.                                            |
| `columns`, `column` | `gap` (0 to 8, or none for Bulma's own), `vcentered`, `centered`, `from` (`mobile`, `tablet`, `desktop`), 1 to 12 `columns`, each with an optional `size` and blocks. |
| `card`              | An optional `image` (`src`, `alt`), an optional `title`, `content`, and 0 to 3 `footer` links (`href`, `text`, `newTab`).                                             |

A `color` is `default`, `primary`, `link`, `info`, `success`, `warning` or `danger`; a `size` is `small`, `normal`, `medium` or `large`; a column `size` is `narrow`, `one-quarter`, `one-third`, `half`, `two-thirds`, `three-quarters` or `full`. `htmlToDoc` reads Bulma markup back into these nodes and drops the classes it does not know.

Version 3 also gives a `heading` an optional `size` from 1 to 6, written as `class="title is-<size>"`, and a `paragraph` an optional `lead: true`, written as `class="is-size-5"` (Bulma has no lead class). A version 1 or 2 document that holds either one is refused.

Two editor options, both off by default:

```vue
<Editor
    v-model="html"
    :init="{ bulmaParts: ['notification', 'columns', 'card'], quickActions: 'floating' }"
/>
```

- `bulmaParts`: `true` for all seven, or a list of part names. The toolbar's "+ Bulma" menu inserts them, and a settings panel beside the content changes the part at the caret: colors, sizes, switches, columns, tags, footer links, the card image, and "Remove part", which keeps the part's text. A panel change is made on the part directly, as the table properties are, and is not on the browser's undo stack.
- `quickActions`: `'floating'` puts a bar of actions at the title, paragraph, list item or link at the caret; `'static'` puts it between the toolbar and the content and names the element. A title gets a size select and a paragraph a "Lead" button, which change the element's class directly, as the panel does.

The default limits are 64 levels of nesting, 20000 nodes, 100000 characters in one text, 2048 characters in an address and 2000000 in a data image.

From 1.6.0 a site that keeps its files under a media path, and stores only their addresses, can refuse data images. The default allows them, as before.

```ts
// The document: the schema refuses a data image, and htmlToDoc leaves one out.
const limits = { allowDataImages: false };
const doc = htmlToDoc(html, limits);
const result = createDocSchema(limits).safeParse(JSON.parse(body));
const safeHtml = docToHtml(result.data, limits);
```

```vue
<!-- The editor: "Upload from URL" in the image panel refuses a data image with a message. -->
<Editor v-model="html" :init="{ allowDataImages: false }" />
```

The two settings are separate: the editor's is what a person is told while writing, and the document's is the check.

What `htmlToDoc` drops, so HTML to document and back is not the same text:

- `class`, `id` (except an anchor's) and every `style` that the fields above do not name.
- `iframe` (the editor's secure embed included), `script`, `style` and form elements, with what they hold. A `video` or an `audio` whose address is not `https:` or relative.
- The frame of a mention or a merge tag. Its text is kept.
- A table's caption, and a border or a padding that differs from one side or one cell to the next.
- An element it does not know. Its text is kept.

A browser can be told to send anything, so `htmlToDoc` in the browser is not the check. The server runs `docSchema` on what arrives before it stores it, and `docToHtml` runs the schema again before it writes.

### Saving documents on a server

Store the document, not the HTML: one JSON column for each rich field (in PostgreSQL, `jsonb`), holding the document with its `version`. Build the HTML from it when the page is rendered. A site that caches that HTML keys the cache on a hash of the document. A stored document needs no HTML sanitizer: `docToHtml` checks it against the schema first, refuses an address a page may not have and a node or a field the schema does not name, and escapes every text and every attribute value.

`parseDoc` answers a request body as the API rules do. A value of the wrong type, a missing field or a field the schema does not have is a shape fault, and the answer is 400. A value of the right type that the schema does not allow is a rule fault, and the answer is 422: a text over its limit, an unsafe address, a node kind it does not know, a Bulma part in a version 1 or 2 document. When both come together the answer is 400. A version 1 or 2 document that passes comes back as version 3.

An Astro endpoint, rendered on demand:

```ts
// src/pages/api/pages/[id].ts
import type { APIRoute } from 'astro';
import { parseDoc } from '@aoikisan/text-editor-vue/doc';

export const prerender = false;

export const PUT: APIRoute = async ({ params, request }) => {
    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return Response.json({ error: 'The body is not valid JSON.' }, { status: 400 });
    }
    const result = parseDoc(body);
    if (!result.ok) {
        return Response.json({ error: result.issues[0].message }, { status: result.status });
    }
    await savePageContent(params.id, result.doc); // the site's own storage
    return new Response(null, { status: 204 });
};
```

An Express route:

```ts
import express from 'express';
import { docToHtml, parseDoc } from '@aoikisan/text-editor-vue/doc';

app.put('/api/pages/:id', express.json({ limit: '2mb' }), async (req, res) => {
    const result = parseDoc(req.body);
    if (!result.ok) {
        return res.status(result.status).json({ error: result.issues[0].message });
    }
    await savePageContent(req.params.id, result.doc);
    res.status(204).end();
});

app.get('/pages/:id', async (req, res) => {
    const doc = await loadPageContent(req.params.id);
    res.send(renderPage(docToHtml(doc)));
});
```

`express.json` answers a body that is not valid JSON with 400 itself.

A backend that is not written in JavaScript reads `@aoikisan/text-editor-vue/doc.schema.json`, the document as JSON Schema (draft 2020-12). It holds the shape, the node kinds, the closed lists of values and the length and number limits. It does not hold the checks that are code: a safe address, a Bulma part only in version 3, the depth and node count of the whole document, and a scope only on a header cell. Such a backend makes those itself, or sends the document through `parseDoc`.

To read HTML into a document on a server, give `htmlToDoc` a parser. The package adds none of its own:

```ts
import { JSDOM } from 'jsdom';
import { htmlToDoc } from '@aoikisan/text-editor-vue/doc';

const parser = new new JSDOM('').window.DOMParser();
const doc = htmlToDoc(oldHtml, undefined, { parser });
```

#### The image upload endpoint

With `imagesUploadUrl` set and no `imagesUploadHandler`, the editor posts each image to that address as `multipart/form-data`, in the field named by `uploadFieldName` (`file` by default), with the `uploadHeaders` and `uploadCredentials` it is given. The endpoint:

- reads the file's type from its bytes, never from its name or the `Content-Type` the browser sent;
- refuses SVG, because an SVG file can carry script;
- refuses a file of a type it does not take, or over its size limit, with 422 and `{"error": "<one sentence>"}`, and stores nothing. The editor shows that sentence to the author;
- answers a stored file with a 2xx status and `{"url": "<address>"}`. That address is what the document keeps for the image.

The types `UploadSuccess` and `UploadRefusal`, and `readUploadResponse`, which reads an answer as above, are exported from both entries. On a server, import them from `@aoikisan/text-editor-vue/doc`, which loads no stylesheet.

#### Pictures the host already has

A host that keeps its own pictures passes `imagePicker`. The image panel then has a third choice, "Choose a picture", beside the upload and the address. The editor calls the function when the author picks it:

```ts
import type { ImagePicker } from '@aoikisan/text-editor-vue';

const imagePicker: ImagePicker = async () => {
    const picture = await openMyPictureChooser(); // the host's own screen
    if (!picture) return null; // the panel stays open as it was
    return {
        src: picture.address,
        alt: picture.name,
        width: picture.width,
        height: picture.height,
    };
};
```

```vue
<Editor v-model="body" :init="{ imagePicker }" />
```

- Only `src` is required. `width` and `height` are numbers of pixels.
- The address passes the rules of a typed one: `relativeUrls`, `allowDataImages`, a safe address and the length limit. One that fails them inserts nothing and the panel says why.
- When the function rejects, the panel shows the error's message and inserts nothing.
- The editor stores nothing and cannot tell whether an address is public. Offer the author only pictures the readers of the document can open.
- Without `imagePicker` the panel is as it was. `image_picker` is the same option under its other name.

## Presets

A preset shapes the editor for one purpose, so a site does not put a comment box or an email editor together from twenty options:

```vue
<Editor v-model="body" :init="{ preset: 'comment' }" />
```

A preset names the toolbar, the menus, the plugins and, for `comment`, the layout. Each of `toolbar`, `menubar`, `plugins` and `layout` given in `init` wins over the preset. The `merge-tags` and `templates` menus still show only when `init.mergeTags` or `init.templates` gives them items. The list is exported as `EDITOR_PRESETS`. The table below is written from that list by `npm run presets:table`.

<!-- presets:start -->

| Preset    | Purpose                                                                   | Layout    | Toolbar                                                                                                                                                                  | Menus                                             | Plugins                                                                                                                                              |
| --------- | ------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `comment` | A reply or a comment: a few marks, lists and a link.                      | `inline`  | `bold italic`, `bullist numlist`, `link`                                                                                                                                 | none                                              | `history`, `formatting`, `lists`, `link`                                                                                                             |
| `post`    | A blog post or an article: headings, lists, links, images and media.      | `classic` | `undo redo`, `blocks`, `bold italic underline strikethrough`, `bullist numlist`, `link image media`, `hr removeformat`, `preview fullscreen`                             | `edit`, `view`, `insert`, `format`                | `history`, `formatting`, `lists`, `link`, `image`, `media`, `horizontal-rule`, `preview`, `fullscreen`, `find-replace`, `special-character`, `emoji` |
| `page`    | A page of a site: every tool and menu, the source view included.          | `classic` | the default toolbar                                                                                                                                                      | all                                               | the default list                                                                                                                                     |
| `email`   | An email: fonts, colors, alignment, links, images, tables and merge tags. | `classic` | `undo redo`, `blocks fontfamily fontsize`, `bold italic underline`, `forecolor backcolor`, `alignment`, `bullist numlist`, `link image table`, `removeformat`, `preview` | `edit`, `insert`, `merge-tags`, `format`, `table` | `history`, `formatting`, `lists`, `link`, `image`, `table`, `preview`, `merge-tags`, `templates`, `special-character`                                |

<!-- presets:end -->

## Layouts

A layout is the frame the editor draws around the content. `init.layout` names it, and an editor that names none is `classic`:

```vue
<Editor v-model="body" :init="{ layout: 'compact' }" />
```

| Layout    | What it draws                                                                                                                                  |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `classic` | The menu bar, the toolbar, the content and the status bar.                                                                                     |
| `compact` | The toolbar and the content. It draws no menu bar and no status bar, also when `init` asks for them. Groups with no room go behind More.       |
| `inline`  | The content alone. The toolbar pops in at a selection and goes when the selection collapses, the focus leaves the editor or Escape is pressed. |
| `panel`   | What `classic` draws, with a settings panel kept beside the content. The panel shows the settings of the Bulma part the caret is in.           |

A layout can be combined with any preset, and `init.layout` wins over the layout a preset names. In every layout the toolbar is one tab stop: Tab reaches it once, and the arrow keys, Home and End move between its controls.

### Trying a layout or a preset

The repository has a page that draws the built editor once per layout and once per preset:

```sh
npm run build
npm run controls:page
```

Then open `http://localhost:4173/layout/compact?manual`, or any of `/layout/classic`, `/layout/inline`, `/layout/panel`, `/preset/comment`, `/preset/post`, `/preset/page` and `/preset/email`. Without `?manual` the page presses every control of that route and records what it found in `tests/controls/routes.json`.

`npm run controls:routes` makes those runs without a window: it starts the page, opens each route in headless Chrome and prints one line per route. `npm run controls:routes -- layout/compact` runs the routes it is given. It needs Chrome on the machine; `CHROME` names the browser when it is not found.

## Documentation

Complete installation, configuration, examples, feature guides, and API documentation:

**[https://erag.in/text-editor-vue/index.html](https://erag.in/text-editor-vue/index.html)**

## ⭐ Support

If you like this package, give it a [GitHub star](https://github.com/eramitgupta/text-editor-vue).
