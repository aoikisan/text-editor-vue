// No DOM in this file: these are the guarantees a server relies on when it renders a
// stored document with docToHtml and runs no HTML sanitizer of its own.
import { describe, expect, it } from 'vitest';
import { docToHtml } from '../src/doc';

const doc = (...content: unknown[]) => ({ version: 3, content });
const text = (value: string) => ({ type: 'text', text: value });
const paragraph = (...content: unknown[]) => ({ type: 'paragraph', content });

describe('docToHtml with hostile input', () => {
    it('escapes markup in a text', () => {
        const html = docToHtml(doc(paragraph(text('<script>alert(1)</script> & "q" \'s\''))));
        expect(html).toBe(
            '<p>&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;q&quot; &#39;s&#39;</p>',
        );
    });

    it('escapes a quote in an attribute, so the value cannot open a new attribute', () => {
        const image = { type: 'image', src: '/a.png', alt: '" onerror="alert(1)' };
        const html = docToHtml(doc(paragraph(image)));
        expect(html).toContain('alt="&quot; onerror=&quot;alert(1)"');
        expect(html).not.toContain('" onerror="');
    });

    it('writes a safe text color, so the refusal below is for the url alone', () => {
        const html = docToHtml(doc(paragraph({ ...text('x'), color: '#ff0000' })));
        expect(html).toContain('color:#ff0000');
    });

    it('escapes markup in a code block', () => {
        const html = docToHtml(doc({ type: 'codeBlock', text: '</code><script>x</script>' }));
        expect(html).toBe('<pre><code>&lt;/code&gt;&lt;script&gt;x&lt;/script&gt;</code></pre>');
    });

    it.each([
        [
            'a javascript link',
            paragraph({ type: 'link', href: 'javascript:alert(1)', content: [text('x')] }),
        ],
        [
            'a data URL link',
            paragraph({ type: 'link', href: 'data:text/html,<b>x</b>', content: [text('x')] }),
        ],
        ['a javascript image', paragraph({ type: 'image', src: 'javascript:alert(1)' })],
        ['an HTML data URL image', paragraph({ type: 'image', src: 'data:text/html;base64,PGI+' })],
    ])('turns away an unsafe address: %s', (_name, block) => {
        expect(() => docToHtml(doc(block))).toThrow();
    });

    it.each([
        ['a script node', { type: 'script', text: 'alert(1)' }],
        ['an iframe node', { type: 'iframe', src: 'https://example.com' }],
        ['an event handler field', { ...paragraph(text('x')), onclick: 'alert(1)' }],
        ['a class field', { ...paragraph(text('x')), class: 'x" onclick="y' }],
        ['a size that adds a class', { type: 'heading', level: 2, size: '3 evil', content: [] }],
        ['a text color with a url', paragraph({ ...text('x'), color: 'url(javascript:x)' })],
    ])('turns away what the schema does not have: %s', (_name, block) => {
        expect(() => docToHtml(doc(block))).toThrow();
    });
});
