// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { docToHtml, htmlToDoc, type Doc, type ImageNode } from '../src/doc';

/**
 * An image from the document keeps its own ratio on any page: docToHtml writes the two
 * declarations that make it so, and does not leave the shape to the page's stylesheet.
 * The stored sizes are the rows measured in Chrome on 2026-12-08: a resized image, two
 * numbers of the wrong ratio, and an inserted image with a width only.
 */
const IMAGES: Array<{ stored: string; image: ImageNode }> = [
    { stored: '183 by 92', image: { type: 'image', src: '/a.png', width: 183, height: 92 } },
    { stored: '183 by 500', image: { type: 'image', src: '/a.png', width: 183, height: 500 } },
    { stored: '320, no height', image: { type: 'image', src: '/a.png', width: 320 } },
    { stored: 'no size', image: { type: 'image', src: '/a.png' } },
];

function docOf(image: ImageNode): Doc {
    return { version: 3, content: [{ type: 'paragraph', content: [image] }] };
}

/** The one image element of the HTML, as a DOM reads it. It throws when there is none. */
function imageIn(html: string): HTMLImageElement {
    const found = new DOMParser().parseFromString(html, 'text/html').querySelectorAll('img');
    if (found.length !== 1) throw new Error(`${found.length} images in ${html}`);
    return found[0] as HTMLImageElement;
}

describe('the ratio of an image docToHtml writes', () => {
    it('runs where there is a DOM', () => {
        expect(typeof DOMParser).toBe('function');
    });

    it('writes the exact HTML of a resized image', () => {
        expect(docToHtml(docOf({ type: 'image', src: '/a.png', width: 183, height: 92 }))).toBe(
            '<p><img src="/a.png" alt="" width="183" height="92"' +
                ' style="max-width:100%;height:auto"></p>',
        );
    });

    it.each(IMAGES)('lets the height follow the width: $stored', ({ image }) => {
        expect(imageIn(docToHtml(docOf(image))).style.height).toBe('auto');
    });

    it.each(IMAGES)('keeps the image inside its box: $stored', ({ image }) => {
        expect(imageIn(docToHtml(docOf(image))).style.maxWidth).toBe('100%');
    });

    it.each(IMAGES)('still writes the sizes the document holds: $stored', ({ image }) => {
        const element = imageIn(docToHtml(docOf(image)));
        expect(element.getAttribute('width')).toBe(image.width ? String(image.width) : null);
        expect(element.getAttribute('height')).toBe(image.height ? String(image.height) : null);
    });

    it.each(IMAGES)('is read back as the same document: $stored', ({ image }) => {
        expect(htmlToDoc(docToHtml(docOf(image)))).toEqual(docOf(image));
    });

    it('writes the same on an image inside a link', () => {
        const doc: Doc = {
            version: 3,
            content: [
                {
                    type: 'paragraph',
                    content: [
                        {
                            type: 'link',
                            href: '/b',
                            content: [{ type: 'image', src: '/a.png', width: 183, height: 92 }],
                        },
                    ],
                },
            ],
        };
        const element = imageIn(docToHtml(doc));
        expect(element.style.height).toBe('auto');
        expect(element.style.maxWidth).toBe('100%');
    });
});
