// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { unlinkSelection } from '../src/commands/clearFormatting';
import { executeEditorCommand } from '../src/commands/commandRegistry';
import { FORMAT_COMMANDS } from '../src/constants/editorCommands';

// Fewer native commands, the frontend plan's step 7, group 4b: Clear formatting is
// written by the editor. Unless a test says otherwise, the expected values are what
// Chrome's removeFormat and unlink wrote, measured on 2026-12-13, followed by the reset
// to a paragraph. Every call passes a command that throws, so a test passes only when
// no browser command is called.

afterEach(() => {
    document.body.innerHTML = '';
});

function noNative(command: string): boolean {
    throw new Error(`the browser command ${command} was called`);
}

function content(html: string): HTMLElement {
    const root = document.createElement('div');
    root.contentEditable = 'true';
    root.innerHTML = html;
    document.body.append(root);
    return root;
}

function textWith(root: HTMLElement, word: string): Text {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode())
        if (node.textContent?.includes(word)) return node as Text;
    throw new Error(`no text holds "${word}"`);
}

/** Selects a word, a caret in it, or everything. */
function select(root: HTMLElement, word: string | 'all', caret = false): void {
    const range = document.createRange();
    if (word === 'all') range.selectNodeContents(root);
    else {
        const text = textWith(root, word);
        const start = text.data.indexOf(word);
        range.setStart(text, caret ? start + 1 : start);
        if (caret) range.collapse(true);
        else range.setEnd(text, start + word.length);
    }
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
}

function cleared(html: string, word: string | 'all', caret = false): string {
    const root = content(html);
    select(root, word, caret);
    executeEditorCommand(root, 'removeformat', undefined, noNative);
    return root.innerHTML;
}

describe('formatting elements', () => {
    it('takes off the ones Chrome took off, as the recorded control cases', () => {
        expect(cleared('<p>alpha <b><i>beta</i></b> gamma</p>', 'beta')).toBe(
            '<p>alpha beta gamma</p>',
        );
        expect(
            cleared(
                '<p><u>alpha</u> <strike>beta</strike> <s>gamma</s> <del>delta</del> <ins>epsilon</ins></p>',
                'all',
            ),
        ).toBe('<p>alpha beta gamma <del>delta</del> epsilon</p>');
        expect(
            cleared(
                '<p>x<sub>one</sub>y<sup>two</sup> <code>three</code> <mark>four</mark> <abbr>five</abbr></p>',
                'all',
            ),
        ).toBe('<p>xoneytwo three <mark>four</mark> <abbr>five</abbr></p>');
    });

    it("takes off the rest of Chrome's list", () => {
        expect(
            cleared(
                '<p><strong>a</strong> <em>b</em> <kbd>c</kbd> <small>d</small> <big>e</big> <tt>f</tt> <var>g</var> <dfn>h</dfn> <cite>i</cite> <q>j</q></p>',
                'all',
            ),
        ).toBe('<p>a b c d e f g h i j</p>');
    });

    it('takes a formatting element off whole, its own style with it', () => {
        expect(cleared('<p><b class="x" style="color: red;">alpha</b></p>', 'alpha')).toBe(
            '<p>alpha</p>',
        );
    });

    it('splits a run around the selected part', () => {
        expect(cleared('<p><b>alpha beta gamma</b></p>', 'beta')).toBe(
            '<p><b>alpha </b>beta<b> gamma</b></p>',
        );
    });

    it('changes nothing at a caret', () => {
        expect(cleared('<p><b>alpha beta gamma</b></p>', 'beta', true)).toBe(
            '<p><b>alpha beta gamma</b></p>',
        );
        expect(cleared('<p>alpha <a href="https://example.com/">beta</a></p>', 'beta', true)).toBe(
            '<p>alpha <a href="https://example.com/">beta</a></p>',
        );
    });

    it('keeps an image in the run', () => {
        expect(cleared('<p><b>a<img src="data:," alt="i">b</b></p>', 'all')).toBe(
            '<p>a<img src="data:," alt="i">b</p>',
        );
    });
});

describe('spans and font', () => {
    it('takes off font and a span that only had text styles', () => {
        expect(
            cleared(
                '<p><font color="#ff0000" face="Arial">alpha</font> <span style="color: red; font-size: 20px;">beta</span> <span class="x">gamma</span></p>',
                'all',
            ),
        ).toBe('<p>alpha beta <span class="x">gamma</span></p>');
        expect(cleared('<p><span style="background-color: yellow;">a</span></p>', 'all')).toBe(
            '<p>a</p>',
        );
    });

    it('keeps a span that has more than text styles, without them', () => {
        expect(cleared('<p><span style="margin: 10px; color: red;">a</span></p>', 'all')).toBe(
            '<p><span style="margin: 10px;">a</span></p>',
        );
        expect(
            cleared('<p><span style="vertical-align: super; font-size: 10px;">a</span></p>', 'all'),
        ).toBe('<p><span style="vertical-align: super;">a</span></p>');
    });

    // Chrome left <span class="x" style="">; the empty attribute goes.
    it('drops the style of a span with a class, and keeps the span', () => {
        expect(cleared('<p><span class="x" style="color: red;">alpha</span></p>', 'alpha')).toBe(
            '<p><span class="x">alpha</span></p>',
        );
    });

    it('splits a styled span around the selected part', () => {
        expect(cleared('<p><span style="color: red;">alpha beta gamma</span></p>', 'beta')).toBe(
            '<p><span style="color: red;">alpha </span>beta<span style="color: red;"> gamma</span></p>',
        );
    });

    it('leaves a span with no style, and a merge tag', () => {
        expect(cleared('<p><span dir="rtl">alpha</span></p>', 'alpha')).toBe(
            '<p><span dir="rtl">alpha</span></p>',
        );
        expect(
            cleared(
                '<p><span class="erag-merge-tag" contenteditable="false">{{x}}</span> alpha</p>',
                'all',
            ),
        ).toBe('<p><span class="erag-merge-tag" contenteditable="false">{{x}}</span> alpha</p>');
    });
});

describe('Remove link, in the link dialog and the quick actions', () => {
    function unlinked(
        html: string,
        word: string | 'all',
        caret = false,
    ): { html: string; changed: boolean } {
        const root = content(html);
        select(root, word, caret);
        const changed = unlinkSelection(root);
        return { html: root.innerHTML, changed };
    }

    it('takes a whole link away and keeps its formatting', () => {
        expect(
            unlinked('<p>alpha <a href="https://example.com/"><b>beta</b></a> gamma</p>', 'all'),
        ).toEqual({
            html: '<p>alpha <b>beta</b> gamma</p>',
            changed: true,
        });
    });

    it('splits a link around a part, as Chrome did', () => {
        expect(
            unlinked('<p><a href="https://example.com/">alpha beta gamma</a></p>', 'beta').html,
        ).toBe(
            '<p><a href="https://example.com/">alpha </a>beta<a href="https://example.com/"> gamma</a></p>',
        );
    });

    it('changes nothing at a caret or outside a link', () => {
        expect(unlinked('<p><a href="https://example.com/">beta</a></p>', 'beta', true)).toEqual({
            html: '<p><a href="https://example.com/">beta</a></p>',
            changed: false,
        });
        expect(unlinked('<p><a id="top"><b>beta</b></a></p>', 'beta')).toEqual({
            html: '<p><a id="top"><b>beta</b></a></p>',
            changed: false,
        });
    });

    it('keeps the text selected', () => {
        const root = content('<p><a href="https://example.com/">alpha beta</a></p>');
        select(root, 'beta');
        unlinkSelection(root);
        expect(window.getSelection()?.toString()).toBe('beta');
    });
});

describe('links', () => {
    it('takes the selected text out of its link', () => {
        expect(cleared('<p>alpha <a href="https://example.com/">beta</a> gamma</p>', 'beta')).toBe(
            '<p>alpha beta gamma</p>',
        );
        expect(
            cleared('<p><a class="button" href="https://example.com/"><b>beta</b></a></p>', 'beta'),
        ).toBe('<p>beta</p>');
    });

    it('splits a link around the selected part', () => {
        expect(cleared('<p><a href="https://example.com/">alpha beta gamma</a></p>', 'beta')).toBe(
            '<p><a href="https://example.com/">alpha </a>beta<a href="https://example.com/"> gamma</a></p>',
        );
    });
});

describe('blocks', () => {
    it('takes the text styles off the block and keeps its margin', () => {
        expect(
            cleared(
                '<p style="text-align: center; margin-left: 40px;">alpha <b>beta</b> gamma</p>',
                'beta',
            ),
        ).toBe('<p style="margin-left: 40px;">alpha beta gamma</p>');
        expect(
            cleared(
                '<p style="color: red; line-height: 2; background-color: yellow; direction: rtl;">alpha</p>',
                'alpha',
            ),
        ).toBe('<p style="line-height: 2; background-color: yellow; direction: rtl;">alpha</p>');
    });

    // Chrome left <p style="">; the empty attribute goes.
    it('drops a style left empty', () => {
        expect(cleared('<p style="text-align: center;">alpha <b>beta</b> gamma</p>', 'beta')).toBe(
            '<p>alpha beta gamma</p>',
        );
    });

    it('keeps the indent of a quote', () => {
        const quote =
            '<blockquote style="margin: 0 0 0 40px; border: none; padding: 0px;"><p>alpha</p></blockquote>';
        expect(cleared(quote, 'alpha')).toBe(quote);
    });

    it('puts a heading back to a paragraph, and joins two', () => {
        expect(cleared('<h2>alpha <b>beta</b> gamma</h2>', 'beta')).toBe('<p>alpha beta gamma</p>');
        expect(cleared('<h2><b>alpha</b></h2><h3>beta</h3>', 'all')).toBe('<p>alpha<br>beta</p>');
    });

    it('clears a cell and puts its text in a paragraph', () => {
        expect(
            cleared(
                '<table><tbody><tr><td style="text-align: center;"><b>alpha</b></td></tr></tbody></table>',
                'alpha',
            ),
        ).toBe('<table><tbody><tr><td><p>alpha</p></td></tr></tbody></table>');
    });

    // Chrome wrote <p><ul><li>...</li></ul></p>, which a parser splits back into the list.
    it('clears a list item and leaves it in its list', () => {
        expect(cleared('<ul><li><b>alpha beta</b></li></ul>', 'beta')).toBe(
            '<ul><li><b>alpha </b>beta</li></ul>',
        );
    });

    it('keeps the selection on the cleared text', () => {
        const root = content('<p><b>alpha beta gamma</b></p>');
        select(root, 'beta');
        executeEditorCommand(root, 'removeformat', undefined, noNative);
        expect(window.getSelection()?.toString()).toBe('beta');
    });

    it('removeFormat has left the table of browser commands', () => {
        expect(Object.keys(FORMAT_COMMANDS)).not.toContain('removeformat');
    });
});
