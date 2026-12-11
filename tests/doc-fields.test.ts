// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { docSchema, docToHtml, htmlToDoc, type Block, type Doc } from '../src/doc';
import { withScheme } from '../src/utils/url';
import { paragraphOf, sampleDoc } from './doc-sample';

/**
 * One row per editor control that version 1 of the document dropped or kept wrong. The
 * HTML is what the editor writes for the control, as the inventory of 2026-12-08 read it
 * from the page; the blocks are what the document must hold for it. A control's name
 * stays under 40 characters: the runner cuts a longer one in the test's title.
 */
interface Row {
    control: string;
    html: string;
    blocks: Block[];
}

const text = (value: string): Block => ({
    type: 'paragraph',
    content: [{ type: 'text', text: value }],
});
const table = (style: string): string =>
    `<table style="${style}"><tbody><tr><td>a</td><td>b</td></tr></tbody></table>`;
/** The non-breaking space the editor puts after a checklist's box, by its code. */
const BOX_SPACE = String.fromCharCode(0xa0);
const plainRows = [{ cells: [{ content: [text('a')] }, { content: [text('b')] }] }];

const ROWS: Row[] = [
    {
        control: 'Font family',
        html: '<p><span style="font-family: Georgia;">alpha</span> beta</p>',
        blocks: [
            {
                type: 'paragraph',
                content: [
                    { type: 'text', text: 'alpha', font: 'Georgia' },
                    { type: 'text', text: ' beta' },
                ],
            },
        ],
    },
    {
        control: 'Font family, a name of two words',
        html: '<p><span style="font-family: &quot;Courier New&quot;;">alpha</span></p>',
        blocks: [
            { type: 'paragraph', content: [{ type: 'text', text: 'alpha', font: 'Courier New' }] },
        ],
    },
    {
        control: 'Line height',
        html: '<p><span style="line-height: 1.5;">alpha</span> beta</p>',
        blocks: [
            {
                type: 'paragraph',
                content: [
                    { type: 'text', text: 'alpha', lineHeight: 1.5 },
                    { type: 'text', text: ' beta' },
                ],
            },
        ],
    },
    {
        control: 'Bulleted list style',
        html: '<ul style="list-style-type: square;"><li>alpha beta</li></ul>',
        blocks: [
            {
                type: 'list',
                kind: 'bulleted',
                style: 'square',
                items: [{ content: [text('alpha beta')] }],
            },
        ],
    },
    {
        control: 'Numbered list style',
        html: '<ol style="list-style-type: upper-roman;"><li>alpha beta</li></ol>',
        blocks: [
            {
                type: 'list',
                kind: 'numbered',
                style: 'upper-roman',
                items: [{ content: [text('alpha beta')] }],
            },
        ],
    },
    {
        control: 'Link dialog: Title',
        html: '<p><a href="https://example.com/" title="Example title">alpha</a> beta</p>',
        blocks: [
            {
                type: 'paragraph',
                content: [
                    {
                        type: 'link',
                        href: 'https://example.com/',
                        title: 'Example title',
                        content: [{ type: 'text', text: 'alpha' }],
                    },
                    { type: 'text', text: ' beta' },
                ],
            },
        ],
    },
    {
        control: 'Insert, Anchor',
        html: '<p><a id="6f1c2a34-9b7d-4e21-8c55-0a1b2c3d4e5f" name="anchor"></a>alpha beta</p>',
        blocks: [
            {
                type: 'paragraph',
                content: [
                    { type: 'anchor', id: '6f1c2a34-9b7d-4e21-8c55-0a1b2c3d4e5f' },
                    { type: 'text', text: 'alpha beta' },
                ],
            },
        ],
    },
    {
        control: 'Media: Video',
        html: '<p><video src="https://example.com/clip.mp4" width="640" height="360" poster="/poster.png" controls=""></video></p>',
        blocks: [
            {
                type: 'paragraph',
                content: [
                    {
                        type: 'video',
                        src: 'https://example.com/clip.mp4',
                        width: 640,
                        height: 360,
                        poster: '/poster.png',
                    },
                ],
            },
        ],
    },
    {
        control: 'Media: Audio',
        html: '<p><audio src="https://example.com/clip.mp3" controls=""></audio></p>',
        blocks: [
            {
                type: 'paragraph',
                content: [{ type: 'audio', src: 'https://example.com/clip.mp3' }],
            },
        ],
    },
    {
        control: 'Table properties: Width',
        html: table('width: 80%;'),
        blocks: [{ type: 'table', width: '80%', rows: plainRows }],
    },
    {
        control: 'Table: Border style, Border color',
        html: table('border-style: dashed; border-color: rgb(255, 0, 0);'),
        blocks: [
            {
                type: 'table',
                border: { style: 'dashed', color: 'rgb(255, 0, 0)' },
                rows: plainRows,
            },
        ],
    },
    {
        control: 'Table properties: Border width',
        html: table('border-width: 2px;'),
        blocks: [{ type: 'table', border: { width: 2 }, rows: plainRows }],
    },
    {
        control: 'Table properties: Cell padding',
        html: '<table><tbody><tr><td style="padding: 12px;">a</td><td style="padding: 12px;">b</td></tr></tbody></table>',
        blocks: [{ type: 'table', padding: 12, rows: plainRows }],
    },
    {
        control: 'Table properties: Background color',
        html: table('background-color: rgb(255, 255, 0);'),
        blocks: [{ type: 'table', background: 'rgb(255, 255, 0)', rows: plainRows }],
    },
    {
        control: 'Table properties: Alignment, center',
        html: table('margin-left: auto; margin-right: auto;'),
        blocks: [{ type: 'table', align: 'center', rows: plainRows }],
    },
    {
        control: 'Table properties: Alignment, right',
        html: table('margin-left: auto; margin-right: 0px;'),
        blocks: [{ type: 'table', align: 'right', rows: plainRows }],
    },
    {
        control: 'Cell properties: Scope',
        html: '<table><tbody><tr><th scope="col">a</th><td>b</td></tr></tbody></table>',
        blocks: [
            {
                type: 'table',
                rows: [
                    {
                        cells: [
                            { header: true, scope: 'col', content: [text('a')] },
                            { content: [text('b')] },
                        ],
                    },
                ],
            },
        ],
    },
    {
        control: 'Cell: Horizontal align, Vertical align',
        html: '<table><tbody><tr><td style="text-align: center; vertical-align: middle;">a</td><td>b</td></tr></tbody></table>',
        blocks: [
            {
                type: 'table',
                rows: [
                    {
                        cells: [
                            { align: 'center', valign: 'middle', content: [text('a')] },
                            { content: [text('b')] },
                        ],
                    },
                ],
            },
        ],
    },
    {
        control: 'Increase indent',
        html: '<blockquote style="margin: 0 0 0 40px; border: none; padding: 0px;"><p>alpha beta</p></blockquote>',
        blocks: [{ type: 'paragraph', indent: 1, content: [{ type: 'text', text: 'alpha beta' }] }],
    },
    {
        control: 'Increase indent, twice',
        html:
            '<blockquote style="margin: 0 0 0 40px; border: none; padding: 0px;">' +
            '<blockquote style="margin: 0 0 0 40px; border: none; padding: 0px;"><h2>alpha</h2>' +
            '</blockquote></blockquote>',
        blocks: [
            {
                type: 'heading',
                level: 2,
                indent: 2,
                content: [{ type: 'text', text: 'alpha' }],
            },
        ],
    },
    {
        control: 'Checklist',
        html:
            '<ul data-erag-checklist="true"><li data-erag-checklist-item="true">' +
            '<input type="checkbox" data-erag-checklist-checkbox="true" contenteditable="false">' +
            BOX_SPACE +
            'alpha beta</li></ul>',
        blocks: [
            {
                type: 'list',
                kind: 'checklist',
                items: [{ checked: false, content: [text('alpha beta')] }],
            },
        ],
    },
];

function version2(blocks: Block[]): Doc {
    return { version: 2, content: blocks };
}

/** What the schema and htmlToDoc give back: every document comes out as version 3. */
function version3(blocks: Block[]): Doc {
    return { version: 3, content: blocks };
}

/** The paths the schema refuses in a value. It throws when the value passes. */
function refusedPaths(value: unknown): string[] {
    const result = docSchema.safeParse(value);
    if (result.success) throw new Error(`the schema passed ${JSON.stringify(value).slice(0, 200)}`);
    return result.error.issues.map((issue) => issue.path.join('.'));
}

describe('a field for every editor control', () => {
    it('runs where there is a DOM, and has rows', () => {
        expect(typeof DOMParser).toBe('function');
        expect(ROWS.length).toBeGreaterThan(15);
    });

    it.each(ROWS)('reads $control', ({ html, blocks }) => {
        expect(htmlToDoc(html)).toEqual(version3(blocks));
    });

    it.each(ROWS)('writes $control so that it is read back the same', ({ blocks }) => {
        expect(htmlToDoc(docToHtml(version2(blocks)))).toEqual(version3(blocks));
    });

    it('reads the first family of a quoted list of fonts', () => {
        // jsdom takes the quotes off a font-family style by itself; a `face` attribute
        // reaches the reader as written.
        expect(
            htmlToDoc('<p><font face="&quot;Courier New&quot;, monospace">a</font></p>').content,
        ).toEqual([
            { type: 'paragraph', content: [{ type: 'text', text: 'a', font: 'Courier New' }] },
        ]);
    });

    it('still reads a blockquote with a border as a quotation', () => {
        expect(htmlToDoc('<blockquote><p>alpha</p></blockquote>').content).toEqual([
            { type: 'quote', content: [text('alpha')] },
        ]);
    });

    it('still leaves the secure embed out', () => {
        expect(
            htmlToDoc('<p>a<iframe src="https://example.com/" sandbox=""></iframe></p>').content,
        ).toEqual([text('a')]);
    });

    it('leaves out a video whose address is not https or relative', () => {
        for (const src of ['javascript:alert(1)', 'http://example.com/a.mp4', 'data:video/mp4,x'])
            expect(htmlToDoc(`<p>a<video src="${src}" controls></video></p>`).content).toEqual([
                text('a'),
            ]);
    });

    it('reads a value outside a field as no field', () => {
        expect(
            htmlToDoc(
                '<p><span style="font-family: a\\;b; line-height: 9;">x</span></p>' +
                    '<ul style="list-style-type: upper-roman;"><li>y</li></ul>',
            ).content,
        ).toEqual([
            text('x'),
            { type: 'list', kind: 'bulleted', items: [{ content: [text('y')] }] },
        ]);
    });
});

describe('what docToHtml writes for the new fields', () => {
    it('writes each field as the attribute or the style it stands for', () => {
        const doc = version2([
            {
                type: 'paragraph',
                align: 'center',
                indent: 2,
                content: [
                    { type: 'text', text: 'a', font: 'Courier New', lineHeight: 1.5 },
                    { type: 'text', text: 'b', font: 'Size 2' },
                    { type: 'anchor', id: 'top' },
                    {
                        type: 'link',
                        href: '#top',
                        title: 'To "the" <top>',
                        content: [{ type: 'text', text: 'up' }],
                    },
                    { type: 'link', href: '#other', content: [{ type: 'text', text: 'out' }] },
                    { type: 'video', src: '/clip.mp4', width: 320 },
                    { type: 'audio', src: '/clip.mp3' },
                ],
            },
            { type: 'list', kind: 'numbered', style: 'lower-alpha', items: [{ content: [] }] },
            {
                type: 'table',
                width: '80%',
                align: 'center',
                background: '#ff0',
                border: { style: 'dashed', color: 'red', width: 2 },
                padding: 4,
                rows: [{ cells: [{ header: true, scope: 'row', valign: 'top', content: [] }] }],
            },
        ]);
        expect(docToHtml(doc)).toBe(
            '<p style="text-align:center;margin-left:80px">' +
                '<span style="font-family:Courier New;line-height:1.5">a</span>' +
                '<span style="font-family:&#39;Size 2&#39;">b</span>' +
                '<a id="doc-top"></a>' +
                '<a href="#doc-top" title="To &quot;the&quot; &lt;top&gt;">up</a>' +
                '<a href="#other">out</a>' +
                '<video src="/clip.mp4" width="320" controls></video>' +
                '<audio src="/clip.mp3" controls></audio></p>' +
                '<ol style="list-style-type:lower-alpha"><li></li></ol>' +
                '<table style="width:80%;border-style:dashed;border-color:red;border-width:2px;' +
                'background-color:#ff0;margin-left:auto;margin-right:auto"><tbody><tr>' +
                '<th scope="row" style="vertical-align:top;padding:4px"></th></tr></tbody></table>',
        );
    });

    it('never writes autoplay', () => {
        expect(docToHtml(version2(ROWS.flatMap((row) => row.blocks)))).not.toContain('autoplay');
    });
});

describe('the schema and the three versions', () => {
    it('passes a version 1 and a version 2 document, each given back as version 3', () => {
        const first = docSchema.safeParse(sampleDoc());
        if (!first.success) throw new Error(JSON.stringify(first.error.issues));
        expect(first.data).toEqual({ ...sampleDoc(), version: 3 });
        const second = { ...sampleDoc(), version: 2 };
        expect(docSchema.parse(second)).toEqual({ ...sampleDoc(), version: 3 });
    });

    it('passes every row of the table above', () => {
        for (const row of ROWS) expect(docSchema.parse(version2(row.blocks))).toBeTruthy();
    });

    it('htmlToDoc writes version 3', () => {
        expect(htmlToDoc('<p>a</p>').version).toBe(3);
    });

    const inline = (node: unknown): unknown => paragraphOf(node as never);
    const list = (style: unknown, kind = 'bulleted'): unknown =>
        version2([{ type: 'list', kind, style, items: [] } as never]);
    const tableOf = (fields: object): unknown =>
        version2([{ type: 'table', rows: [], ...fields } as never]);

    it('refuses a font with a quote or a semicolon in it', () => {
        for (const font of ["Arial'", 'Arial"', 'Arial;color:red', 'a,b', 'url(x)', ''])
            expect(refusedPaths(inline({ type: 'text', text: 'x', font }))).toEqual([
                'content.0.content.0.font',
            ]);
    });

    it('refuses a line height outside 0.5 to 4, or with three decimals', () => {
        for (const lineHeight of [9, 0.4, 4.01, 1.555, Number.NaN, '1.5'])
            expect(refusedPaths(inline({ type: 'text', text: 'x', lineHeight }))).toEqual([
                'content.0.content.0.lineHeight',
            ]);
    });

    it('refuses a list style that is not one of its kind', () => {
        expect(refusedPaths(list('url(x)'))).toEqual(['content.0.style']);
        expect(refusedPaths(list('upper-roman'))).toEqual(['content.0.style']);
        expect(refusedPaths(list('square', 'numbered'))).toEqual(['content.0.style']);
        expect(refusedPaths(list('disc', 'checklist'))).toEqual(['content.0.style']);
    });

    it('refuses an anchor id with a space, and a title over 300 characters', () => {
        for (const id of ['a b', '', 'a"b', 'x'.repeat(65)])
            expect(refusedPaths(inline({ type: 'anchor', id }))).toEqual([
                'content.0.content.0.id',
            ]);
        expect(
            refusedPaths(inline({ type: 'link', href: '/a', title: 'x'.repeat(301), content: [] })),
        ).toEqual(['content.0.content.0.title']);
    });

    it('refuses an indent outside 1 to 8', () => {
        for (const indent of [0, 9, 1.5])
            expect(
                refusedPaths(version2([{ type: 'paragraph', indent, content: [] } as never])),
            ).toEqual(['content.0.indent']);
    });

    it('refuses a table width, border or padding outside its set', () => {
        for (const width of ['calc(1px)', '80', '80em', '100%;color:red'])
            expect(refusedPaths(tableOf({ width }))).toEqual(['content.0.width']);
        expect(refusedPaths(tableOf({ border: { style: 'groove' } }))).toEqual([
            'content.0.border.style',
        ]);
        expect(refusedPaths(tableOf({ border: { width: 21 } }))).toEqual([
            'content.0.border.width',
        ]);
        expect(refusedPaths(tableOf({ border: { color: 'url(x)' } }))).toEqual([
            'content.0.border.color',
        ]);
        expect(refusedPaths(tableOf({ padding: 101 }))).toEqual(['content.0.padding']);
        expect(refusedPaths(tableOf({ align: 'justify' }))).toEqual(['content.0.align']);
    });

    it('refuses a scope on a cell that is not a header, and an alignment it does not name', () => {
        const cell = (fields: object): unknown =>
            tableOf({ rows: [{ cells: [{ content: [], ...fields }] }] });
        expect(refusedPaths(cell({ scope: 'col' }))).toEqual(['content.0.rows.0.cells.0.scope']);
        expect(refusedPaths(cell({ header: true, scope: 'rowgroup' }))).toEqual([
            'content.0.rows.0.cells.0.scope',
        ]);
        expect(refusedPaths(cell({ valign: 'baseline' }))).toEqual([
            'content.0.rows.0.cells.0.valign',
        ]);
    });

    it('refuses a video or an audio whose address is not https or relative', () => {
        for (const src of [
            'javascript:alert(1)',
            'java\tscript:alert(1)',
            'http://example.com/a.mp4',
            'data:video/mp4;base64,AAAA',
            'blob:https://example.com/1',
            '#a',
            '',
        ]) {
            expect(refusedPaths(inline({ type: 'video', src }))).toEqual([
                'content.0.content.0.src',
            ]);
            expect(refusedPaths(inline({ type: 'audio', src }))).toEqual([
                'content.0.content.0.src',
            ]);
        }
        expect(
            refusedPaths(inline({ type: 'video', src: '/a.mp4', poster: 'javascript:alert(1)' })),
        ).toEqual(['content.0.content.0.poster']);
        expect(refusedPaths(inline({ type: 'video', src: '/a.mp4', autoplay: true }))).toEqual([
            'content.0.content.0',
        ]);
    });

    it('refuses a video or an anchor inside a link', () => {
        for (const inner of [
            { type: 'video', src: '/a.mp4' },
            { type: 'anchor', id: 'a' },
        ])
            expect(refusedPaths(inline({ type: 'link', href: '/a', content: [inner] }))).toContain(
                'content.0.content.0.content.0.type',
            );
    });
});

describe('the address of the link dialog', () => {
    it('adds https:// to an address that reads as a host', () => {
        expect(withScheme('example.com')).toBe('https://example.com');
        expect(withScheme('google.com/maps')).toBe('https://google.com/maps');
        expect(withScheme(' www.example.co.uk/a?b=1#c ')).toBe('https://www.example.co.uk/a?b=1#c');
        expect(withScheme('example.com:8443/x')).toBe('https://example.com:8443/x');
        expect(withScheme('docs.example.html')).toBe('https://docs.example.html');
    });

    it('leaves every other address as typed', () => {
        for (const address of [
            '/about',
            '#top',
            '?page=2',
            './a.html',
            '../a',
            'page.html',
            'photo.png',
            'about',
            'https://example.com/',
            'http://example.com/',
            'mailto:someone@example.com',
            'someone@example.com',
            'tel:+15550100',
            'javascript:alert(1)',
        ])
            expect(withScheme(address)).toBe(address);
    });
});
