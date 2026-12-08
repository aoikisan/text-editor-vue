import { describe, expect, it } from 'vitest';
import { isSafeUrl } from '../src/utils/url';

const relative = { allowRelative: true };

// A browser removes tabs and newlines from a URL, and control characters and spaces
// from its ends, before it reads the scheme. Each of these is javascript: to a browser.
const disguisedScripts: [string, string][] = [
    ['a tab inside the scheme', 'java\tscript:alert(1)'],
    ['a newline inside the scheme', 'java\nscript:alert(1)'],
    ['a carriage return inside the scheme', 'java\rscript:alert(1)'],
    ['a tab before the colon', 'javascript\t:alert(1)'],
    ['a control character in front', '\u0001javascript:alert(1)'],
    ['vbscript with a tab inside', 'vb\tscript:msgbox(1)'],
    ['a data URL with a newline inside the scheme', 'da\nta:text/html,<script>alert(1)</script>'],
];

describe('isSafeUrl', () => {
    it('refuses a plain javascript: URL', () => {
        expect(isSafeUrl('javascript:alert(1)', relative)).toBe(false);
    });

    it.each(disguisedScripts)('refuses a script URL with %s', (_label, value) => {
        // Precondition: the URL parser reads the value as a scheme the editor refuses.
        expect(new URL(value, 'https://site.test/').protocol).toMatch(
            /^(javascript|vbscript|data):$/,
        );
        expect(isSafeUrl(value, relative)).toBe(false);
    });

    it('allows http, https, mailto, tel and a fragment', () => {
        for (const value of [
            'https://example.com/',
            'http://example.com/a?b=c',
            'mailto:someone@example.com',
            'tel:+15555550100',
            '#section',
        ]) {
            expect(isSafeUrl(value, relative), value).toBe(true);
        }
    });

    it('allows a relative URL only when relative URLs are allowed', () => {
        expect(isSafeUrl('/pages/about', relative)).toBe(true);
        expect(isSafeUrl('/pages/about', { allowRelative: false })).toBe(false);
    });

    it('allows a base64 image data URL only where images are allowed', () => {
        const image = 'data:image/png;base64,AAAA';
        expect(isSafeUrl(image, { allowRelative: true, allowDataImage: true })).toBe(true);
        expect(isSafeUrl(image, relative)).toBe(false);
    });
});
