import { describe, expect, it } from 'vitest';
import { docToHtml } from '../src/doc';
import { paragraphOf, sampleDoc } from './doc-sample';

/** How often a pattern is found. It throws on a pattern without the g flag. */
function count(html: string, pattern: RegExp): number {
    if (!pattern.global) throw new Error(`the pattern ${pattern} needs the g flag`);
    return [...html.matchAll(pattern)].length;
}

describe('docToHtml, where there is no DOM', () => {
    it('runs with no document, as on a server', () => {
        expect(typeof document).toBe('undefined');
    });

    it('writes every kind of node, with only the attributes the document names', () => {
        expect(docToHtml(sampleDoc())).toBe(
            [
                '<h2 style="text-align:center">Title</h2>',
                '<p>Plain <strong><em>bold italic</em></strong><br>',
                '<span style="color:rgb(255, 0, 0);font-size:18px">red</span>',
                '<a href="https://example.com/a?b=1&amp;c=2" target="_blank" rel="noopener noreferrer">a link</a>',
                '<img src="/images/one.png" alt="One" width="120" height="80"',
                ' style="max-width:100%;height:auto"></p>',
                '<blockquote><p>Quoted</p></blockquote>',
                '<pre><code>if (a &lt; b &amp;&amp; c &gt; d) { run(); }</code></pre>',
                '<ol><li><p>First</p></li></ol>',
                '<ul data-erag-checklist="true">',
                '<li data-erag-checklist-item="true">',
                '<input type="checkbox" data-erag-checklist-checkbox="true" disabled checked>',
                '<p>Done</p></li>',
                '<li data-erag-checklist-item="true">',
                '<input type="checkbox" data-erag-checklist-checkbox="true" disabled>',
                '<p>Open</p></li></ul>',
                '<table><tbody><tr><th colspan="2"><p>Head</p></th></tr>',
                '<tr><td><p>A</p></td><td><p>B</p></td></tr></tbody></table>',
                '<hr>',
            ].join(''),
        );
    });

    it('escapes a script element that is the text of a node', () => {
        const html = docToHtml(paragraphOf({ type: 'text', text: '<script>alert(1)</script>' }));
        expect(html).toBe('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
    });

    it('escapes a script element that is the text of a code block', () => {
        const html = docToHtml({
            version: 1,
            content: [{ type: 'codeBlock', text: '</code></pre><script>alert(1)</script>' }],
        });
        expect(count(html, /<script/g)).toBe(0);
        expect(html).toContain('&lt;script&gt;');
    });

    it('keeps a quote in an attribute value inside the attribute', () => {
        const html = docToHtml(
            paragraphOf({
                type: 'image',
                src: '/a.png',
                alt: '"><img src=x onerror=alert(1)>',
            }),
        );
        expect(html).toBe(
            '<p><img src="/a.png" alt="&quot;&gt;&lt;img src=x onerror=alert(1)&gt;"' +
                ' style="max-width:100%;height:auto"></p>',
        );
        expect(count(html, /<img/g)).toBe(1);
    });

    it('keeps a quote in a link address inside the attribute', () => {
        const html = docToHtml(
            paragraphOf({
                type: 'link',
                href: 'https://example.com/"onmouseover="alert(1)',
                content: [{ type: 'text', text: 'x' }],
            }),
        );
        expect(html).toBe(
            '<p><a href="https://example.com/&quot;onmouseover=&quot;alert(1)">x</a></p>',
        );
    });

    it('throws on a document the schema refuses, and writes nothing', () => {
        const withScriptLink = paragraphOf({
            type: 'link',
            href: 'java\tscript:alert(1)',
            content: [],
        });
        expect(() => docToHtml(withScriptLink)).toThrow();
        const withUnknownKey = {
            version: 1,
            content: [{ type: 'paragraph', content: [], onclick: 'alert(1)' }],
        };
        expect(() => docToHtml(withUnknownKey)).toThrow();
        expect(() => docToHtml('<script>alert(1)</script>')).toThrow();
    });
});
