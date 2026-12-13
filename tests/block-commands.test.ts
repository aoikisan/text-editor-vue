// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, nextTick, type App } from 'vue';
import Editor from '../src/components/Editor.vue';
import {
    alignBlocks,
    INDENT_STYLE,
    isAlignmentActive,
    moveBlocks,
} from '../src/commands/blockCommands';

// Fewer native commands, the frontend plan's step 7, second group: alignment, indent and
// outdent are written by the editor. Each expected value below is what Chrome's own
// command wrote, measured on 2026-12-13, unless the test says otherwise. jsdom has no
// formatting command of its own, so every change seen here was written by the editor.

class NoResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
}
globalThis.ResizeObserver ??= NoResizeObserver as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= function scrollIntoView(): void {};

const Q = `<blockquote style="${INDENT_STYLE}">`;
const apps: App[] = [];

afterEach(() => {
    while (apps.length) apps.pop()?.unmount();
    document.body.innerHTML = '';
});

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

/** A caret in the word, or a selection from one word to another. */
function select(root: HTMLElement, from: string, to?: string): void {
    const start = textWith(root, from);
    const range = document.createRange();
    range.setStart(start, start.data.indexOf(from) + 1);
    if (to) {
        const end = textWith(root, to);
        range.setEnd(end, end.data.indexOf(to) + 1);
    } else range.collapse(true);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
}

describe('alignment', () => {
    it.each([
        ['aligncenter', 'center'],
        ['alignright', 'right'],
        ['alignjustify', 'justify'],
    ])('%s sets text-align on the block, as the recorded control case', (id, value) => {
        const root = content('<p>alpha beta gamma</p>');
        select(root, 'beta');
        expect(alignBlocks(root, id)).toBe(true);
        expect(root.innerHTML).toBe(`<p style="text-align: ${value};">alpha beta gamma</p>`);
        expect(isAlignmentActive(root, id)).toBe(true);
        expect(isAlignmentActive(root, 'alignleft')).toBe(false);
    });

    it('left writes left over another alignment, and nothing on a block drawn left', () => {
        const root = content('<p style="text-align: center;">abc</p>');
        select(root, 'abc');
        alignBlocks(root, 'alignleft');
        expect(root.innerHTML).toBe('<p style="text-align: left;">abc</p>');
        const plain = content('<p>abc</p>');
        select(plain, 'abc');
        expect(alignBlocks(plain, 'alignleft')).toBe(false);
        expect(plain.innerHTML).toBe('<p>abc</p>');
        expect(isAlignmentActive(plain, 'alignleft')).toBe(true);
    });

    it('aligns every block of the selection', () => {
        const root = content('<p>one</p><p>two</p>');
        select(root, 'one', 'two');
        alignBlocks(root, 'aligncenter');
        expect(root.innerHTML).toBe(
            '<p style="text-align: center;">one</p><p style="text-align: center;">two</p>',
        );
    });

    it('aligns the innermost block: a cell, an item, a paragraph in a quote', () => {
        for (const [html, word, expected] of [
            [
                '<table><tbody><tr><td>a1</td></tr></tbody></table>',
                'a1',
                '<table><tbody><tr><td style="text-align: center;">a1</td></tr></tbody></table>',
            ],
            ['<ul><li>one</li></ul>', 'one', '<ul><li style="text-align: center;">one</li></ul>'],
            [
                '<blockquote><p>q</p></blockquote>',
                'q',
                '<blockquote><p style="text-align: center;">q</p></blockquote>',
            ],
            [
                '<div><h2>head</h2></div>',
                'head',
                '<div><h2 style="text-align: center;">head</h2></div>',
            ],
        ]) {
            const root = content(html);
            select(root, word);
            alignBlocks(root, 'aligncenter');
            expect(root.innerHTML).toBe(expected);
        }
    });

    it('puts text that sits in the content itself in a div', () => {
        const root = content('loose');
        select(root, 'loose');
        alignBlocks(root, 'aligncenter');
        expect(root.innerHTML).toBe('<div style="text-align: center;">loose</div>');
    });

    it('keeps the selection where it was', () => {
        const root = content('<p>alpha beta gamma</p>');
        select(root, 'alpha', 'gamma');
        alignBlocks(root, 'alignright');
        expect(window.getSelection()?.toString()).toBe('lpha beta g');
    });
});

describe('indent and outdent', () => {
    it('indent puts the block in a quote with a start margin, as the recorded case', () => {
        const root = content('<p>alpha beta gamma</p>');
        select(root, 'beta');
        expect(moveBlocks(root, 'indent')).toBe(true);
        expect(root.innerHTML).toBe(`${Q}<p>alpha beta gamma</p></blockquote>`);
        moveBlocks(root, 'indent');
        expect(root.innerHTML).toBe(`${Q}${Q}<p>alpha beta gamma</p></blockquote></blockquote>`);
    });

    it('indent puts blocks that follow each other in one quote', () => {
        const root = content('<p>one</p><p>two</p><p>three</p>');
        select(root, 'one', 'two');
        moveBlocks(root, 'indent');
        expect(root.innerHTML).toBe(`${Q}<p>one</p><p>two</p></blockquote><p>three</p>`);
    });

    it('indent keeps the block as it is, its alignment and its kind', () => {
        const root = content('<h2 style="text-align: center;">head</h2>');
        select(root, 'head');
        moveBlocks(root, 'indent');
        expect(root.innerHTML).toBe(`${Q}<h2 style="text-align: center;">head</h2></blockquote>`);
    });

    it('indent in a cell holding text indents the text inside the cell', () => {
        const root = content(
            '<table><tbody><tr><td>a1</td><td>b1</td></tr></tbody></table><p>after</p>',
        );
        select(root, 'a1');
        moveBlocks(root, 'indent');
        expect(root.innerHTML).toBe(
            `<table><tbody><tr><td>${Q}a1</blockquote></td><td>b1</td></tr></tbody></table><p>after</p>`,
        );
    });

    it('indent puts text that sits in the content itself in a quote', () => {
        const root = content('loose');
        select(root, 'loose');
        moveBlocks(root, 'indent');
        expect(root.innerHTML).toBe(`${Q}loose</blockquote>`);
    });

    it('outdent takes the block out of its quote, one level at a time', () => {
        const root = content(`${Q}${Q}<p>abc</p></blockquote></blockquote>`);
        select(root, 'abc');
        expect(moveBlocks(root, 'outdent')).toBe(true);
        expect(root.innerHTML).toBe(`${Q}<p>abc</p></blockquote>`);
        moveBlocks(root, 'outdent');
        expect(root.innerHTML).toBe('<p>abc</p>');
    });

    it('outdent takes a plain quote off too, and does nothing outside one', () => {
        const root = content('<blockquote><p>abc</p></blockquote>');
        select(root, 'abc');
        moveBlocks(root, 'outdent');
        expect(root.innerHTML).toBe('<p>abc</p>');
        expect(moveBlocks(root, 'outdent')).toBe(false);
        expect(root.innerHTML).toBe('<p>abc</p>');
    });

    // The browser wrote "one<br>" here, losing the paragraph. The editor keeps it.
    it('outdent of one block of a quote splits the quote and keeps the paragraph', () => {
        const root = content(`${Q}<p>one</p><p>two</p><p>three</p></blockquote>`);
        select(root, 'two');
        moveBlocks(root, 'outdent');
        expect(root.innerHTML).toBe(
            `${Q}<p>one</p></blockquote><p>two</p>${Q}<p>three</p></blockquote>`,
        );
    });

    it('outdent of text in a quote in a cell takes the text out whole', () => {
        const root = content(`<table><tbody><tr><td>${Q}a1</blockquote></td></tr></tbody></table>`);
        select(root, 'a1');
        moveBlocks(root, 'outdent');
        expect(root.innerHTML).toBe('<table><tbody><tr><td>a1</td></tr></tbody></table>');
    });

    it('keeps the caret in the text it moved', () => {
        const root = content('<p>one</p><p>two</p>');
        select(root, 'two');
        moveBlocks(root, 'indent');
        const selection = window.getSelection();
        expect(selection?.anchorNode?.textContent).toBe('two');
        expect(selection?.anchorOffset).toBe(1);
    });

    it('leaves a list item to the browser', () => {
        const root = content('<ul><li>alpha</li><li>beta</li></ul>');
        select(root, 'beta');
        expect(moveBlocks(root, 'indent')).toBeNull();
        expect(root.innerHTML).toBe('<ul><li>alpha</li><li>beta</li></ul>');
    });
});

async function settle(): Promise<void> {
    await nextTick();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 40));
}

describe('the block commands in the editor', () => {
    it('the toolbar centers and indents the paragraph, and Ctrl+Z takes the indent back', async () => {
        const host = document.createElement('div');
        document.body.append(host);
        const app = createApp(Editor, {
            modelValue: '<p>alpha beta</p>',
            init: { toolbar: 'aligncenter indent outdent' },
        });
        app.mount(host);
        apps.push(app);
        await settle();
        const root = host.querySelector<HTMLElement>('[role="textbox"]');
        if (!root) throw new Error('the editor did not render');
        root.focus();
        select(root, 'beta');
        root.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        await settle();
        const button = (label: string): HTMLButtonElement => {
            const found = host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
            if (!found) throw new Error(`no ${label} button`);
            return found;
        };
        button('Align center').click();
        await settle();
        expect(root.innerHTML).toBe('<p style="text-align: center;">alpha beta</p>');
        expect(button('Align center').getAttribute('aria-pressed')).toBe('true');
        button('Increase indent').click();
        await settle();
        expect(root.innerHTML).toBe(
            `${Q}<p style="text-align: center;">alpha beta</p></blockquote>`,
        );
        root.dispatchEvent(
            new KeyboardEvent('keydown', {
                key: 'z',
                ctrlKey: true,
                bubbles: true,
                cancelable: true,
            }),
        );
        await settle();
        expect(root.innerHTML).toBe('<p style="text-align: center;">alpha beta</p>');
    });
});
