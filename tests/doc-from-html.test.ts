// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { docSchema, docToHtml, htmlToDoc } from '../src/doc';
import { sampleDoc } from './doc-sample';

const HOSTILE =
    '<p onclick="steal()">Hi <a href="javascript:alert(1)" onmouseover="steal()">link</a>' +
    '<script>alert(2)</script><img src="/a.png" onerror="alert(3)">' +
    '<iframe src="https://example.com/"></iframe><style>p{color:red}</style></p>';

describe('htmlToDoc', () => {
    it('runs where there is a DOM', () => {
        // Without one, htmlToDoc throws and no test below would read a document.
        expect(typeof DOMParser).toBe('function');
    });

    it('reads the HTML docToHtml writes back into the same document', () => {
        // The sample is a version 1 document; htmlToDoc writes the newest version.
        expect(htmlToDoc(docToHtml(sampleDoc()))).toEqual({ ...sampleDoc(), version: 3 });
    });

    it('gives a document that passes the schema and holds none of the hostile parts', () => {
        const doc = htmlToDoc(HOSTILE);
        expect(docSchema.safeParse(doc).success).toBe(true);
        expect(doc).toEqual({
            version: 3,
            content: [
                {
                    type: 'paragraph',
                    content: [
                        { type: 'text', text: 'Hi ' },
                        { type: 'text', text: 'link' },
                        { type: 'image', src: '/a.png' },
                    ],
                },
            ],
        });
        const json = JSON.stringify(doc);
        for (const part of ['script', 'onerror', 'onclick', 'onmouseover', 'alert', 'steal'])
            expect(json).not.toContain(part);
    });

    it('gives HTML with no script element and no event attribute, through docToHtml', () => {
        expect(docToHtml(htmlToDoc(HOSTILE))).toBe(
            '<p>Hi link<img src="/a.png" alt="" style="max-width:100%;height:auto"></p>',
        );
    });

    it('keeps a link whose address is allowed, and only the text of one whose address is not', () => {
        const doc = htmlToDoc(
            '<p><a href="https://example.com/" target="_blank">good</a>' +
                '<a href="java\tscript:alert(1)">bad</a></p>',
        );
        expect(doc.content).toEqual([
            {
                type: 'paragraph',
                content: [
                    {
                        type: 'link',
                        href: 'https://example.com/',
                        newTab: true,
                        content: [{ type: 'text', text: 'good' }],
                    },
                    { type: 'text', text: 'bad' },
                ],
            },
        ]);
    });

    it('reads formatting from tags and from styles, and drops a style it does not name', () => {
        const doc = htmlToDoc(
            '<p style="text-align: right; position: fixed">' +
                '<b>a</b><span style="color: rgb(255, 0, 0); font-weight: 700; background-image: url(x)">b</span>' +
                '<font color="#00ff00" size="5">c</font></p>',
        );
        expect(doc.content).toEqual([
            {
                type: 'paragraph',
                align: 'right',
                content: [
                    { type: 'text', text: 'a', marks: ['bold'] },
                    { type: 'text', text: 'b', marks: ['bold'], color: 'rgb(255, 0, 0)' },
                    { type: 'text', text: 'c', color: '#00ff00', size: 'x-large' },
                ],
            },
        ]);
    });

    it('gives the text of an element it does not know, and nothing of a class or an id', () => {
        const doc = htmlToDoc('<marquee class="x" id="y">moving</marquee>');
        expect(doc.content).toEqual([
            { type: 'paragraph', content: [{ type: 'text', text: 'moving' }] },
        ]);
    });

    it('reads the checklist the editor writes', () => {
        const doc = htmlToDoc(
            '<ul data-erag-checklist="true"><li data-erag-checklist-item="true">' +
                '<input type="checkbox" data-erag-checklist-checkbox="true" contenteditable="false" checked>' +
                'Done</li></ul>',
        );
        expect(doc.content).toEqual([
            {
                type: 'list',
                kind: 'checklist',
                items: [
                    {
                        checked: true,
                        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Done' }] }],
                    },
                ],
            },
        ]);
    });

    it('throws on HTML whose document is over a limit', () => {
        expect(htmlToDoc('<p>abc</p>', { maxTextLength: 3 }).content).toHaveLength(1);
        expect(() => htmlToDoc('<p>abcd</p>', { maxTextLength: 3 })).toThrow();
    });
});
