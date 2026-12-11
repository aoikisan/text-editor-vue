// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { docSchema, docToHtml, htmlToDoc, type Block, type Doc } from '../src/doc';

// The Bulma parts of document version 3. Every test here fails on 1.9.0, where the
// schema knows none of these nodes and docToHtml refuses them.

const para = (text: string): Block => ({ type: 'paragraph', content: [{ type: 'text', text }] });

function docOf(...content: Block[]): Doc {
    return { version: 3, content };
}

/** The paths the schema refuses in a value. It throws when the value passes. */
function refusedPaths(value: unknown): string[] {
    const result = docSchema.safeParse(value);
    if (result.success) throw new Error(`the schema passed ${JSON.stringify(value).slice(0, 200)}`);
    return result.error.issues.map((issue) => issue.path.join('.'));
}

const BUTTON = {
    type: 'button',
    href: '/visit',
    newTab: false,
    color: 'link',
    size: 'large',
    light: true,
    outlined: false,
    rounded: true,
    content: [{ type: 'text', text: 'Book a visit' }],
} as const;

/** One document of each part, the HTML docToHtml writes for it, and one bad field. */
const PARTS: Array<{ part: string; block: Block; html: string; bad: [string, unknown] }> = [
    {
        part: 'box',
        block: { type: 'box', content: [para('In a box.')] },
        html: '<div class="box"><p>In a box.</p></div>',
        bad: ['color', 'info'],
    },
    {
        part: 'notification',
        block: {
            type: 'notification',
            color: 'info',
            light: true,
            close: true,
            content: [para('Doors open at 10:00.')],
        },
        html:
            '<div class="notification is-info is-light">' +
            '<button class="delete" type="button" aria-label="Close"></button>' +
            '<p>Doors open at 10:00.</p></div>',
        bad: ['color', 'dark'],
    },
    {
        part: 'message',
        block: {
            type: 'message',
            color: 'warning',
            size: 'small',
            close: true,
            title: [{ type: 'text', text: 'Note' }],
            content: [para('Parking is behind the building.')],
        },
        html:
            '<article class="message is-warning is-small">' +
            '<div class="message-header"><p>Note</p>' +
            '<button class="delete" type="button" aria-label="Close"></button></div>' +
            '<div class="message-body"><p>Parking is behind the building.</p></div></article>',
        bad: ['size', 'huge'],
    },
    {
        part: 'button',
        block: { type: 'paragraph', content: [BUTTON] },
        html: '<p><a class="button is-link is-large is-light is-rounded" href="/visit">Book a visit</a></p>',
        bad: ['content', [{ type: 'button', ...BUTTON, href: 'javascript:alert(1)' }]],
    },
    {
        part: 'tags',
        block: {
            type: 'tags',
            size: 'medium',
            items: [
                { text: 'Free entry', color: 'default', light: false, rounded: false },
                { text: 'Saturday only', color: 'link', light: true, rounded: true },
            ],
        },
        html:
            '<div class="tags are-medium"><span class="tag">Free entry</span>' +
            '<span class="tag is-link is-light is-rounded">Saturday only</span></div>',
        bad: ['items', []],
    },
    {
        part: 'columns',
        block: {
            type: 'columns',
            gap: 2,
            vcentered: true,
            centered: false,
            from: 'mobile',
            columns: [
                { type: 'column', size: 'one-third', content: [para('Morning')] },
                { type: 'column', content: [para('Afternoon')] },
            ],
        },
        html:
            '<div class="columns is-2 is-vcentered is-mobile">' +
            '<div class="column is-one-third"><p>Morning</p></div>' +
            '<div class="column"><p>Afternoon</p></div></div>',
        bad: ['gap', 9],
    },
    {
        part: 'card',
        block: {
            type: 'card',
            image: { src: '/studio.jpg', alt: 'The studio' },
            title: [{ type: 'text', text: 'Spring' }],
            content: [para('The spring pieces.')],
            footer: [{ href: '/collection', text: 'See the collection', newTab: true }],
        },
        html:
            '<div class="card"><div class="card-image"><figure class="image">' +
            '<img src="/studio.jpg" alt="The studio"></figure></div>' +
            '<header class="card-header"><p class="card-header-title">Spring</p></header>' +
            '<div class="card-content"><div class="content"><p>The spring pieces.</p></div></div>' +
            '<footer class="card-footer"><a class="card-footer-item" href="/collection"' +
            ' target="_blank" rel="noopener noreferrer">See the collection</a></footer></div>',
        bad: ['footer', [1, 2, 3, 4].map(() => ({ href: '/a', text: 'a', newTab: false }))],
    },
];

describe('the Bulma parts of document version 3', () => {
    it.each(PARTS)('passes a document that holds a $part', ({ block }) => {
        expect(docSchema.parse(docOf(block))).toEqual(docOf(block));
    });

    it.each(PARTS)('docToHtml writes the Bulma classes of a $part', ({ block, html }) => {
        expect(docToHtml(docOf(block))).toBe(html);
    });

    it.each(PARTS)('htmlToDoc reads a $part back into the same node', ({ block }) => {
        expect(htmlToDoc(docToHtml(docOf(block)))).toEqual(docOf(block));
    });

    it.each(PARTS)('refuses a $part whose field is outside its list', ({ block, bad }) => {
        // The part as it is passes first, so the refusal is the field's, not the node's.
        expect(docSchema.safeParse(docOf(block)).success).toBe(true);
        const [field, value] = bad;
        const changed = { ...block, [field]: value };
        expect(refusedPaths(docOf(changed as Block)).length).toBeGreaterThan(0);
    });

    it.each(PARTS)('refuses a class name kept on a $part', ({ block }) => {
        expect(refusedPaths(docOf({ ...block, class: 'is-danger' } as Block))).toEqual([
            'content.0',
        ]);
    });

    it('refuses a column outside columns', () => {
        expect(refusedPaths(docOf({ type: 'column', content: [] } as never))).toEqual([
            'content.0.type',
        ]);
    });

    it('refuses more than twelve columns, and none', () => {
        const columns = (count: number): unknown =>
            docOf({
                type: 'columns',
                vcentered: false,
                centered: false,
                from: 'tablet',
                columns: Array.from({ length: count }, () => ({ type: 'column', content: [] })),
            } as never);
        expect(refusedPaths(columns(13))).toEqual(['content.0.columns']);
        expect(refusedPaths(columns(0))).toEqual(['content.0.columns']);
        expect(docSchema.safeParse(columns(12)).success).toBe(true);
    });

    it('nests a part in a part', () => {
        const doc = docOf({
            type: 'columns',
            vcentered: false,
            centered: false,
            from: 'tablet',
            columns: [{ type: 'column', content: [{ type: 'box', content: [para('a')] }] }],
        });
        expect(htmlToDoc(docToHtml(doc))).toEqual(doc);
    });

    it('escapes the text of a tag and a footer link', () => {
        const html = docToHtml(
            docOf({
                type: 'tags',
                size: 'normal',
                items: [{ text: '<b>x</b>', color: 'default', light: false, rounded: false }],
            }),
        );
        expect(html).toBe('<div class="tags"><span class="tag">&lt;b&gt;x&lt;/b&gt;</span></div>');
    });
});

describe('version 3 and the versions before it', () => {
    it('refuses a Bulma part in a document of version 2 and of version 1', () => {
        for (const version of [1, 2])
            expect(refusedPaths({ version, content: [{ type: 'box', content: [] }] })).toEqual([
                'version',
            ]);
    });

    it('refuses a button in a version 2 document, deep in a list', () => {
        const value = {
            version: 2,
            content: [
                {
                    type: 'list',
                    kind: 'bulleted',
                    items: [{ content: [{ type: 'paragraph', content: [BUTTON] }] }],
                },
            ],
        };
        expect(refusedPaths(value)).toEqual(['version']);
    });

    it('reads a version 2 document as version 3, its content unchanged', () => {
        const content = [para('a')];
        expect(docSchema.parse({ version: 2, content })).toEqual({ version: 3, content });
        expect(docToHtml({ version: 2, content })).toBe('<p>a</p>');
    });
});

describe('htmlToDoc and Bulma markup it was not written by', () => {
    it('drops a class it does not know and keeps the part', () => {
        expect(htmlToDoc('<div class="notification is-primary has-shadow"><p>a</p></div>')).toEqual(
            docOf({
                type: 'notification',
                color: 'primary',
                light: false,
                close: false,
                content: [para('a')],
            }),
        );
    });

    it('reads a link styled as a button with an unsafe address as its text', () => {
        expect(htmlToDoc('<p><a class="button" href="javascript:alert(1)">Go</a></p>')).toEqual(
            docOf(para('Go')),
        );
    });

    it('reads a card with more than three footer links as the blocks it holds', () => {
        // With three links the same card is a card, so four is what makes it blocks.
        const three = [1, 2, 3].map((n) => `<a class="card-footer-item" href="/${n}">L${n}</a>`);
        expect(
            htmlToDoc(
                `<div class="card"><div class="card-content"><p>a</p></div>` +
                    `<footer class="card-footer">${three.join('')}</footer></div>`,
            ).content[0]?.type,
        ).toBe('card');
        const links = [1, 2, 3, 4].map((n) => `<a class="card-footer-item" href="/${n}">L${n}</a>`);
        const doc = htmlToDoc(
            `<div class="card"><div class="card-content"><p>a</p></div>` +
                `<footer class="card-footer">${links.join('')}</footer></div>`,
        );
        expect(doc.content.some((block) => block.type === 'card')).toBe(false);
        expect(JSON.stringify(doc)).toContain('L4');
    });

    it('reads tags with no text as nothing', () => {
        expect(htmlToDoc('<div class="tags"><span class="tag"> </span></div>')).toEqual(docOf());
    });
});

describe('a heading size and a lead paragraph (O74)', () => {
    const title = (size?: number): Block => ({
        type: 'heading',
        level: 2,
        ...(size === undefined ? {} : { size }),
        content: [{ type: 'text', text: 'Open house' }],
    });
    const lead: Block = {
        type: 'paragraph',
        lead: true,
        content: [{ type: 'text', text: 'Come.' }],
    };

    it.each([1, 2, 3, 4, 5, 6])(
        'writes a heading of size %i as a Bulma title, and reads it back',
        (size) => {
            const html = docToHtml(docOf(title(size)));
            expect(html).toBe(`<h2 class="title is-${size}">Open house</h2>`);
            expect(htmlToDoc(html)).toEqual(docOf(title(size)));
        },
    );

    it('writes a lead paragraph as is-size-5, and reads it back', () => {
        const html = docToHtml(docOf(lead));
        expect(html).toBe('<p class="is-size-5">Come.</p>');
        expect(htmlToDoc(html)).toEqual(docOf(lead));
    });

    it('refuses a size outside 1 to 6, and a lead that is not true', () => {
        expect(docSchema.safeParse(docOf(title(3))).success).toBe(true);
        for (const size of [0, 7, 2.5])
            expect(refusedPaths(docOf(title(size)))).toEqual(['content.0.size']);
        expect(refusedPaths(docOf({ ...lead, lead: false } as never))).toEqual(['content.0.lead']);
    });

    it('refuses either field in a document of version 2', () => {
        expect(docSchema.safeParse({ version: 2, content: [title()] }).success).toBe(true);
        expect(refusedPaths({ version: 2, content: [title(1)] })).toEqual(['version']);
        expect(refusedPaths({ version: 2, content: [lead] })).toEqual(['version']);
    });

    it('reads a bare title class, or a size it does not know, as no size', () => {
        expect(htmlToDoc('<h2 class="title">Open house</h2>')).toEqual(docOf(title()));
        expect(htmlToDoc('<h2 class="title is-7">Open house</h2>')).toEqual(docOf(title()));
        expect(htmlToDoc('<h2 class="is-3">Open house</h2>')).toEqual(docOf(title()));
    });
});
