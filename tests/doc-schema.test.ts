import { describe, expect, it } from 'vitest';
import { createDocSchema, docSchema, htmlToDoc } from '../src/doc';
import { paragraphOf, sampleDoc } from './doc-sample';

interface Refusal {
    path: string;
    message: string;
}

/**
 * The issues of a refused value. It throws when the value passes, so a test that looks
 * for a refusal cannot pass on a value the schema let through.
 */
function refusals(value: unknown, schema = docSchema): Refusal[] {
    const result = schema.safeParse(value);
    if (result.success) throw new Error(`the schema passed ${JSON.stringify(value).slice(0, 200)}`);
    return result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
    }));
}

function paths(value: unknown, schema = docSchema): string[] {
    return refusals(value, schema).map((refusal) => refusal.path);
}

describe('docSchema, where there is no DOM', () => {
    it('runs with no document, as on a server', () => {
        expect(typeof document).toBe('undefined');
        expect(typeof DOMParser).toBe('undefined');
    });

    it('passes a document that holds every kind of node, unchanged but for its version', () => {
        const result = docSchema.safeParse(sampleDoc());
        if (!result.success) throw new Error(JSON.stringify(result.error.issues));
        expect(result.data).toEqual({ ...sampleDoc(), version: 3 });
    });

    it('refuses a node kind it does not know', () => {
        const value = { version: 1, content: [{ type: 'script', text: 'alert(1)' }] };
        expect(paths(value)).toContain('content.0.type');
    });

    it('refuses an inline node kind it does not know', () => {
        const value = paragraphOf({ type: 'iframe', src: 'https://example.com/' });
        expect(paths(value)).toContain('content.0.content.0.type');
    });

    it('refuses a key it does not know on a known node', () => {
        const value = {
            version: 1,
            content: [{ type: 'paragraph', content: [], onclick: 'alert(1)' }],
        };
        const found = refusals(value);
        expect(found.map((refusal) => refusal.path)).toContain('content.0');
        expect(found.map((refusal) => refusal.message).join(' ')).toContain('onclick');
    });

    it('refuses a key it does not know on the document', () => {
        const value = { version: 1, content: [], html: '<script>alert(1)</script>' };
        expect(
            refusals(value)
                .map((refusal) => refusal.message)
                .join(' '),
        ).toContain('html');
    });

    it('passes a link to an https address', () => {
        const value = paragraphOf({ type: 'link', href: 'https://example.com/', content: [] });
        expect(docSchema.safeParse(value).success).toBe(true);
    });

    it.each([
        ['a script address', 'javascript:alert(1)'],
        ['a script address split by a tab', 'java\tscript:alert(1)'],
        ['a script address split by a newline', 'java\nscript:alert(1)'],
        ['a script address after a control character', '\u0001javascript:alert(1)'],
        ['a vbscript address', 'vbscript:msgbox(1)'],
        ['a data address', 'data:text/html,<script>alert(1)</script>'],
        ['an empty address', ''],
    ])('refuses a link with %s', (_name, href) => {
        const value = paragraphOf({ type: 'link', href, content: [] });
        expect(paths(value)).toEqual(['content.0.content.0.href']);
    });

    it('passes an image with a relative address and one with a data image', () => {
        for (const src of ['/images/one.png', 'data:image/png;base64,AAAA']) {
            const value = paragraphOf({ type: 'image', src });
            expect(docSchema.safeParse(value).success).toBe(true);
        }
    });

    it.each([
        ['a script address', 'javascript:alert(1)'],
        ['a data address that is not an image', 'data:text/html;base64,AAAA'],
        ['a data image of a kind that can hold a script', 'data:image/svg+xml;base64,AAAA'],
    ])('refuses an image with %s', (_name, src) => {
        const value = paragraphOf({ type: 'image', src });
        expect(paths(value)).toEqual(['content.0.content.0.src']);
    });

    it.each([
        ['a url', 'url(javascript:alert(1))'],
        ['a second rule', 'red;background:url(x)'],
        ['an expression', 'expression(alert(1))'],
    ])('refuses a color that holds %s', (_name, color) => {
        const value = paragraphOf({ type: 'text', text: 'x', color });
        expect(paths(value)).toEqual(['content.0.content.0.color']);
    });

    it('refuses a mark named twice and a mark it does not know', () => {
        expect(paths(paragraphOf({ type: 'text', text: 'x', marks: ['bold', 'bold'] }))).toEqual([
            'content.0.content.0.marks',
        ]);
        expect(paths(paragraphOf({ type: 'text', text: 'x', marks: ['blink'] }))).toEqual([
            'content.0.content.0.marks.0',
        ]);
    });

    it('refuses a version it does not know', () => {
        expect(paths({ version: 4, content: [] })).toEqual(['version']);
    });

    it('refuses a link inside a link', () => {
        const inner = { type: 'link', href: 'https://example.com/', content: [] };
        const value = paragraphOf({ type: 'link', href: 'https://example.com/', content: [inner] });
        expect(paths(value)).toContain('content.0.content.0.content.0.type');
    });
});

describe('docSchema limits', () => {
    it('refuses a document nested a hundred thousand deep, without a stack overflow', () => {
        let block: unknown = { type: 'paragraph', content: [] };
        for (let depth = 0; depth < 100000; depth += 1) block = { type: 'quote', content: [block] };
        const found = refusals({ version: 1, content: [block] });
        expect(found).toEqual([{ path: '', message: 'the document is nested deeper than 64' }]);
    });

    it('refuses a document with more nodes than its limit, and passes one at the limit', () => {
        const paragraphs = (count: number): unknown => ({
            version: 1,
            content: Array.from({ length: count }, () => ({ type: 'paragraph', content: [] })),
        });
        // The document itself is a node: four paragraphs make five.
        const schema = createDocSchema({ maxNodes: 5 });
        expect(schema.safeParse(paragraphs(4)).success).toBe(true);
        expect(refusals(paragraphs(5), schema)).toEqual([
            { path: '', message: 'the document has more than 5 nodes' },
        ]);
    });

    it('refuses a text longer than its limit, and passes one at the limit', () => {
        const schema = createDocSchema({ maxTextLength: 5 });
        const textOf = (text: string): unknown => paragraphOf({ type: 'text', text });
        expect(schema.safeParse(textOf('12345')).success).toBe(true);
        expect(paths(textOf('123456'), schema)).toEqual(['content.0.content.0.text']);
    });

    it('refuses an address longer than its limit', () => {
        const schema = createDocSchema({ maxUrlLength: 30 });
        const linkTo = (href: string): unknown => paragraphOf({ type: 'link', href, content: [] });
        expect(schema.safeParse(linkTo('https://example.com/')).success).toBe(true);
        expect(paths(linkTo(`https://example.com/${'a'.repeat(30)}`), schema)).toEqual([
            'content.0.content.0.href',
        ]);
    });
});

describe('htmlToDoc, where there is no DOM', () => {
    it('throws and says what it needs', () => {
        expect(() => htmlToDoc('<p>x</p>')).toThrow('htmlToDoc needs a DOM');
    });
});
