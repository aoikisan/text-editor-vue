// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { docSchema, docToHtml, htmlToDoc, type Block, type Doc } from '../src/doc';

// Increase indent on a list item makes the browser put a list straight inside the
// list, with no item around it. These are the shapes Chrome writes.
const para = (text: string): Block => ({ type: 'paragraph', content: [{ type: 'text', text }] });

function listsOf(html: string): Block[] {
    const doc = htmlToDoc(html);
    expect(docSchema.safeParse(doc).success).toBe(true);
    return doc.content;
}

describe.each([
    ['bulleted', 'ul'],
    ['numbered', 'ol'],
] as const)('a %s list with a list straight inside it', (kind, tag) => {
    it('keeps the first item when it is the one indented', () => {
        const html = `<${tag}><${tag}><li>alpha beta</li></${tag}><li>gamma</li></${tag}>`;
        expect(listsOf(html)).toEqual([
            {
                type: 'list',
                kind,
                items: [
                    {
                        content: [
                            { type: 'list', kind, items: [{ content: [para('alpha beta')] }] },
                        ],
                    },
                    { content: [para('gamma')] },
                ],
            },
        ]);
    });

    it('nests a later item under the item before it', () => {
        const html = `<${tag}><li>alpha</li><${tag}><li>beta</li></${tag}><li>gamma</li></${tag}>`;
        expect(listsOf(html)).toEqual([
            {
                type: 'list',
                kind,
                items: [
                    {
                        content: [
                            para('alpha'),
                            { type: 'list', kind, items: [{ content: [para('beta')] }] },
                        ],
                    },
                    { content: [para('gamma')] },
                ],
            },
        ]);
    });

    it('reads its own HTML back into the same document, every item held', () => {
        for (const html of [
            `<${tag}><${tag}><li>alpha beta</li></${tag}><li>gamma</li></${tag}>`,
            `<${tag}><li>alpha</li><${tag}><li>beta</li></${tag}><li>gamma</li></${tag}>`,
        ]) {
            const doc: Doc = htmlToDoc(html);
            const written = docToHtml(doc);
            for (const word of ['alpha', 'beta', 'gamma']) expect(written).toContain(word);
            expect(htmlToDoc(written)).toEqual(doc);
        }
    });

    it('reads the list Decrease indent leaves as a flat list', () => {
        const html = `<${tag}><li>alpha beta</li><li>gamma</li></${tag}>`;
        expect(listsOf(html)).toEqual([
            {
                type: 'list',
                kind,
                items: [{ content: [para('alpha beta')] }, { content: [para('gamma')] }],
            },
        ]);
    });
});

describe('an item that holds only a list', () => {
    it('is written with no marker of its own', () => {
        const html = docToHtml(htmlToDoc('<ul><ul><li>alpha</li></ul><li>gamma</li></ul>'));
        expect(html).toBe(
            '<ul><li style="list-style-type:none"><ul><li><p>alpha</p></li></ul></li>' +
                '<li><p>gamma</p></li></ul>',
        );
    });

    it('keeps its marker when it has text of its own', () => {
        const html = docToHtml(htmlToDoc('<ul><li>alpha<ul><li>beta</li></ul></li></ul>'));
        expect(html).not.toContain('list-style-type:none');
    });
});
