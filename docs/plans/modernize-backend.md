# Modernize the server half of the editor

**Status:** done

## What & Why

A site that saves what the editor writes has to check it, store it and render it on the
server. The package already ships a `doc` entry for that: `docSchema`, `docToHtml` and
`htmlToDoc`. Each backend still works out the rest on its own:

- which answer a bad document gets;
- how an older document is raised;
- what an upload endpoint must return;
- whether a server needs a DOM.

This plan makes the `doc` entry the complete server half, usable from Node with no DOM.
It also gives a backend that is not written in JavaScript the same rules as a file.

## Done looks like

- The built `doc` entry loads and runs in plain Node with no DOM.
  - A test proves this: it validates and renders a version 3 document there.
  - The test fails if any DOM reference reaches that entry.
- `parseDoc(value)` returns either the document or a list of issues.
  - Each issue says whether it is a shape fault (answer 400) or a rule fault (answer
    422), as the API conventions define them.
  - A test covers one of each.
- A version 1 or version 2 document comes back from `parseDoc` as version 3, its
  content unchanged. No separate `migrateDoc` is added: the schema already raises the
  version when it parses, so a second function would only repeat it.
- The package ships `doc.schema.json`, a JSON Schema generated from the document schema
  by `npm run doc:schema` and exported as `./doc.schema.json`.
  - A check fails when the file is stale against the schema.
  - It holds the shape, the node kinds, the closed lists and the length and number
    limits. The checks that are code (a safe address, a Bulma part only in version 3,
    depth and node count, a scope only on a header cell) are not in it; the README says
    so, and `parseDoc` makes them.
- `htmlToDoc` can be given a parser, such as a server DOM library, so a server can import
  old HTML.
  - Without one, it behaves as 1.10.0 does.
- Tests prove that `docToHtml` turns away an unsafe address and a tag from outside the
  schema, and escapes every text. This is the stated reason a document stored as JSON
  needs no HTML sanitizer on the server.
- The image upload request and response are typed and exported as one contract:
  - the field name;
  - the success body with the image address;
  - the 422 body `{"error": "..."}`.
- The README has a section "Saving documents on a server":
  - the column to store a document in;
  - how to answer a bad document;
  - how to render on the server;
  - one Astro endpoint and one Express route, as examples in the text.
- Every check runs in CI:
  - each new test is shown to fail without its change, recorded in a mutation table in
    the pull request;
  - typecheck, lint and build exit 0.

## Out of scope

- An HTTP server, routes, a database layer, login or media storage inside the package.
  Those belong to the site or the admin that uses it. The package gives them the rules
  and the types.
- An HTML sanitizer meant for running on a server. The document is stored as JSON and
  rendered by `docToHtml`, so stored HTML is not trusted at all.
- A parser library added as a dependency. The site passes in its own parser.
- The editor's layouts, presets, popins and popouts. That is `modernize-frontend.md`.

## Steps

1. **Prove the entry is DOM-free.** Add the plain Node test over the built `doc` entry,
   and run it in CI after the build.
2. **Parse with a verdict.** Add `parseDoc`. It sorts each schema issue into a shape
   fault or a rule fault: a missing field or a wrong type is shape; an over-limit length,
   an unsafe address or an unknown class value is rule.
3. **Migrate.** Hold with a test that `parseDoc` gives a version 1 and a version 2
   document back as version 3 with its content unchanged. The schema already does the
   raising (found while building step 2), so no `migrateDoc` is written.
4. **JSON Schema file.** Generate the file from `docSchema` at build, ship it in the
   package, and gate on staleness.
5. **Parser injection.** Let `htmlToDoc` take a parser as an option. Test it with jsdom
   standing in for a server parser.
6. **Render guarantees.** Write tests that hold the escaping and address rules of
   `docToHtml` with hostile input.
7. **Upload contract.** Type the request and response of an image upload and export them.
   The README states the endpoint's duties under the managed-site rules:
   - the file type is read from its bytes;
   - SVG is refused;
   - a file over the size limit gets 422 and nothing is stored.
8. **Server docs.** Write the README section with the storage advice and the two
   examples.

## Storage advice recorded for step 8

- Store one JSON column per rich field. In PostgreSQL that is `jsonb`. It holds the
  document with its `version`.
- Render HTML from the document when the page is rendered. A site that caches the HTML
  keys the cache on a hash of the document.

This rests on two facts in the code. `docToHtml` validates before writing, so the
document is the only trusted source. `htmlToDoc` needs a DOM, so a server should not
depend on parsing HTML back.

## Relevant files

- `src/doc/index.ts`
- `src/doc/schema.ts`
- `src/doc/toHtml.ts`
- `src/doc/fromHtml.ts`
- `src/constants/docLimits.ts`
- `src/utils/url.ts`
- `src/types/upload.ts`
- `src/composables/useEditorUpload.ts`
- `vite.config.ts`
- `package.json`
- `README.md`

## Record

- Built on the branch `modernize-backend`, steps 1 to 8.
- Step 3 diverged: no `migrateDoc`. The schema already raised a version 1 or 2 document
  to version 3 when it parsed, so a test of `parseDoc` holds the claim instead.
- Step 4: the JSON Schema is made from the document object inside the checked schema.
  The checked schema starts from `unknown`, which JSON Schema reads as an empty schema.
  The file is `doc.schema.json` at the package root, not in `dist`, because it is
  committed and gated, not built.
- Step 5: without a parser, `htmlToDoc` behaves as before. Its error now ends with
  "pass options.parser".
- Step 7 changed the editor in one place. A refused upload used to show
  "Image upload failed (status)". It now shows the endpoint's own `error` sentence, and
  falls back to the status when the body has none.
- New checks in CI: `npm run doc:node` and `npm run doc:schema -- --check`, both after the
  build.
