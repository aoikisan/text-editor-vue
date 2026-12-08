// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { DEFAULT_ALLOWED_ATTRIBUTES, DEFAULT_ALLOWED_TAGS } from '../src/constants/editorDefaults';
import { canSanitizeHtml, sanitizeHtml } from '../src/utils/sanitizer';

const options = {
    allowedTags: DEFAULT_ALLOWED_TAGS,
    allowedAttributes: DEFAULT_ALLOWED_ATTRIBUTES,
    allowRelativeUrls: true,
};

function linkFrom(html: string): HTMLAnchorElement {
    const output = sanitizeHtml(html, options);
    const link = new DOMParser().parseFromString(output, 'text/html').querySelector('a');
    if (!link) throw new Error(`no <a> in the sanitizer output: ${JSON.stringify(output)}`);
    return link;
}

describe('sanitizeHtml on a link', () => {
    it('runs in an environment where it can sanitize', () => {
        // Without a DOM, sanitizeHtml returns an empty string and every test below
        // that looks for a missing attribute would pass without checking anything.
        expect(canSanitizeHtml()).toBe(true);
    });

    it('keeps an https href', () => {
        expect(linkFrom('<a href="https://example.com/">x</a>').getAttribute('href')).toBe(
            'https://example.com/',
        );
    });

    it('removes a plain javascript: href', () => {
        expect(linkFrom('<a href="javascript:alert(1)">x</a>').hasAttribute('href')).toBe(false);
    });

    it.each([
        ['a tab written as an entity', '<a href="java&#9;script:alert(1)">x</a>'],
        ['a newline written as an entity', '<a href="java&#10;script:alert(1)">x</a>'],
        ['a control character in front', '<a href="&#1;javascript:alert(1)">x</a>'],
    ])('removes a javascript: href with %s', (_label, html) => {
        expect(linkFrom(html).hasAttribute('href')).toBe(false);
    });
});
