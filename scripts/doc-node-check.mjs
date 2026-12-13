// Runs the built `doc` entry in plain Node, where there is no DOM, the way a server
// imports it. It validates, raises and renders a version 3 document with a Bulma part,
// and exits non-zero if the entry fails to load or any of those steps needs a DOM.
// Run after `npm run build`.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const fail = (message) => {
    console.error(`doc-node-check: ${message}`);
    process.exitCode = 1;
};

// The precondition: this must be a process without a DOM, or the check proves nothing.
const domNames = ['window', 'document', 'DOMParser', 'Node', 'HTMLElement'].filter(
    (name) => typeof globalThis[name] !== 'undefined',
);
if (domNames.length > 0) {
    fail(`this process has a DOM (${domNames.join(', ')}), so it cannot prove anything`);
} else {
    const entry = pathToFileURL(resolve(process.argv[2] ?? 'dist/doc.js')).href;
    try {
        const { docSchema, docToHtml, parseDoc } = await import(entry);
        const doc = {
            version: 3,
            content: [
                { type: 'heading', level: 2, size: 3, content: [{ type: 'text', text: 'Title' }] },
                { type: 'paragraph', lead: true, content: [{ type: 'text', text: 'a < b' }] },
            ],
        };
        docSchema.parse(doc);
        const html = docToHtml(doc);
        const expected = '<h2 class="title is-3">Title</h2><p class="is-size-5">a &lt; b</p>';
        if (html !== expected) fail(`docToHtml wrote ${JSON.stringify(html)}`);
        const old = parseDoc({ version: 1, content: [doc.content[1]].map(({ lead, ...p }) => p) });
        if (!old.ok || old.doc.version !== 3) fail('parseDoc did not raise a version 1 document');
        const bad = parseDoc({ version: 3, content: [{ type: 'marquee' }] });
        if (bad.ok || bad.status !== 422) fail('parseDoc did not answer 422 for an unknown node');
        if (!process.exitCode) console.log(`doc-node-check: ${entry} ran with no DOM`);
    } catch (error) {
        fail(`the entry failed with no DOM: ${error instanceof Error ? error.message : error}`);
    }
}
