// No DOM in this file: it runs as a server does, in plain Node.
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { docToHtml, htmlToDoc } from '../src/doc';

const serverParser = () => new new JSDOM('').window.DOMParser();

describe('htmlToDoc with a parser passed in', () => {
    it('has no DOM of its own here, so the test proves the parser is the one used', () => {
        expect(typeof globalThis.DOMParser).toBe('undefined');
    });

    it('reads HTML on a server with the parser it is given', () => {
        const doc = htmlToDoc(
            '<h2 class="title is-3">Title</h2><p class="is-size-5">Lead <strong>text</strong></p>',
            undefined,
            { parser: serverParser() },
        );
        expect(doc).toEqual({
            version: 3,
            content: [
                { type: 'heading', level: 2, size: 3, content: [{ type: 'text', text: 'Title' }] },
                {
                    type: 'paragraph',
                    lead: true,
                    content: [
                        { type: 'text', text: 'Lead ' },
                        { type: 'text', text: 'text', marks: ['bold'] },
                    ],
                },
            ],
        });
    });

    it('reads back what docToHtml wrote, with the limits it is given', () => {
        const html = '<p><img src="data:image/png;base64,AAAA" alt="x">Text</p>';
        const doc = htmlToDoc(html, { allowDataImages: false }, { parser: serverParser() });
        expect(doc.content).toEqual([
            { type: 'paragraph', content: [{ type: 'text', text: 'Text' }] },
        ]);
        expect(htmlToDoc(docToHtml(doc), undefined, { parser: serverParser() })).toEqual(doc);
    });

    it('throws as before when there is neither a parser nor a DOM', () => {
        expect(() => htmlToDoc('<p>x</p>')).toThrow('htmlToDoc needs a DOM');
    });
});
