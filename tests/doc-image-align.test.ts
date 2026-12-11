// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { docSchema, docToHtml, htmlToDoc, type Doc, type ImageNode } from '../src/doc';

/**
 * The alignment the editor gives an image. Its alignment buttons write `display: block`
 * and the two side margins on the image (read in src/composables/useImageResize.ts);
 * the document holds that as `align`, and docToHtml writes the same style back.
 */
const ALIGNED: Array<{ align: 'left' | 'center' | 'right'; editor: string; written: string }> = [
    {
        align: 'left',
        editor: 'display: block; margin-left: 0px; margin-right: auto;',
        written: 'display:block;margin-left:0;margin-right:auto',
    },
    {
        align: 'center',
        editor: 'display: block; margin-left: auto; margin-right: auto;',
        written: 'display:block;margin-left:auto;margin-right:auto',
    },
    {
        align: 'right',
        editor: 'display: block; margin-left: auto; margin-right: 0px;',
        written: 'display:block;margin-left:auto;margin-right:0',
    },
];

function docOf(image: ImageNode): Doc {
    return { version: 3, content: [{ type: 'paragraph', content: [image] }] };
}

/** The one image node of what htmlToDoc reads. It throws when there is not exactly one. */
function imageRead(html: string): ImageNode {
    const doc = htmlToDoc(html);
    const block = doc.content[0];
    if (doc.content.length !== 1 || !block || block.type !== 'paragraph') {
        throw new Error(`not one paragraph: ${JSON.stringify(doc)}`);
    }
    const node = block.content[0];
    if (block.content.length !== 1 || !node || node.type !== 'image') {
        throw new Error(`not one image: ${JSON.stringify(doc)}`);
    }
    return node;
}

describe('the alignment of an image in the document', () => {
    it('runs where there is a DOM', () => {
        expect(typeof DOMParser).toBe('function');
    });

    it.each(ALIGNED)('reads an image the editor aligned $align', ({ align, editor }) => {
        const node = imageRead(`<p><img src="/a.png" style="${editor}"></p>`);
        expect(node).toStrictEqual({ type: 'image', src: '/a.png', align });
    });

    it('gives an image with no alignment style no align key', () => {
        const node = imageRead('<p><img src="/a.png" width="320"></p>');
        expect(node).toStrictEqual({ type: 'image', src: '/a.png', width: 320 });
        expect('align' in node).toBe(false);
    });

    it('reads no alignment from side margins on an image that is not a block', () => {
        const node = imageRead(
            '<p><img src="/a.png" style="margin-left: auto; margin-right: auto;"></p>',
        );
        expect('align' in node).toBe(false);
    });

    it('reads no alignment from a block image with no auto margin', () => {
        const node = imageRead('<p><img src="/a.png" style="display: block;"></p>');
        expect('align' in node).toBe(false);
    });

    it.each(ALIGNED)('writes the exact HTML of an image aligned $align', ({ align, written }) => {
        expect(docToHtml(docOf({ type: 'image', src: '/a.png', width: 183, align }))).toBe(
            `<p><img src="/a.png" alt="" width="183" style="${written};max-width:100%;height:auto"></p>`,
        );
    });

    it('writes no alignment style for an image without align', () => {
        expect(docToHtml(docOf({ type: 'image', src: '/a.png' }))).toBe(
            '<p><img src="/a.png" alt="" style="max-width:100%;height:auto"></p>',
        );
    });

    it.each(ALIGNED)('reads back what it wrote: $align', ({ align }) => {
        const doc = docOf({ type: 'image', src: '/a.png', width: 183, height: 92, align });
        expect(htmlToDoc(docToHtml(doc))).toStrictEqual(doc);
    });

    it('reads back an image without align as the same document', () => {
        const doc = docOf({ type: 'image', src: '/a.png', width: 183, height: 92 });
        expect(htmlToDoc(docToHtml(doc))).toStrictEqual(doc);
    });

    it('keeps the alignment of an image inside a link', () => {
        const doc: Doc = {
            version: 3,
            content: [
                {
                    type: 'paragraph',
                    content: [
                        {
                            type: 'link',
                            href: '/b',
                            content: [{ type: 'image', src: '/a.png', align: 'right' }],
                        },
                    ],
                },
            ],
        };
        expect(htmlToDoc(docToHtml(doc))).toStrictEqual(doc);
    });

    it('refuses an align that is not left, center or right', () => {
        const value = docOf({ type: 'image', src: '/a.png', align: 'justify' } as never);
        const result = docSchema.safeParse(value);
        if (result.success) throw new Error('the schema passed align justify');
        expect(result.error.issues.map((issue) => issue.path.join('.'))).toEqual([
            'content.0.content.0.align',
        ]);
    });

    it.each(ALIGNED)(
        'passes align $align in a version 2 document, read as version 3',
        ({ align }) => {
            const parsed = docSchema.parse({
                ...docOf({ type: 'image', src: '/a.png', align }),
                version: 2,
            });
            expect(parsed.version).toBe(3);
            expect(
                htmlToDoc(`<p><img src="/a.png" style="${ALIGNED[1]!.editor}"></p>`).version,
            ).toBe(3);
        },
    );
});
