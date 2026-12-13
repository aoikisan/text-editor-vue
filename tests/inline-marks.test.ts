// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, nextTick, type App } from 'vue';
import Editor from '../src/components/Editor.vue';
import {
    insertWithPendingMarks,
    isInlineMarkActive,
    toggleInlineMark,
} from '../src/commands/inlineMarks';

// Fewer native commands, the frontend plan's step 7, first group: the six inline marks
// are written by the editor on the range. jsdom has no formatting command of its own, so
// every mark seen here was written by the editor.

class NoResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
}
globalThis.ResizeObserver ??= NoResizeObserver as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= function scrollIntoView(): void {};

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

/** The text node that holds the word, inside the content. */
function textWith(root: HTMLElement, word: string): Text {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode())
        if (node.textContent?.includes(word)) return node as Text;
    throw new Error(`no text holds "${word}"`);
}

/** Selects from the start of one word to the end of another (or the same one). */
function select(root: HTMLElement, from: string, to = from): void {
    const start = textWith(root, from);
    const end = textWith(root, to);
    const range = document.createRange();
    range.setStart(start, start.data.indexOf(from));
    range.setEnd(end, end.data.indexOf(to) + to.length);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
}

function caret(root: HTMLElement, word: string, offset: number): void {
    const node = textWith(root, word);
    const range = document.createRange();
    range.setStart(node, node.data.indexOf(word) + offset);
    range.collapse(true);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
}

describe('an inline mark on a selection', () => {
    it.each([
        ['bold', '<p>alpha <b>beta</b> gamma</p>'],
        ['italic', '<p>alpha <i>beta</i> gamma</p>'],
        ['underline', '<p>alpha <u>beta</u> gamma</p>'],
        ['strikethrough', '<p>alpha <strike>beta</strike> gamma</p>'],
        ['superscript', '<p>alpha <sup>beta</sup> gamma</p>'],
        ['subscript', '<p>alpha <sub>beta</sub> gamma</p>'],
    ])('%s writes the element the browser wrote, and takes it off again', (id, html) => {
        const root = content('<p>alpha beta gamma</p>');
        select(root, 'beta');
        expect(toggleInlineMark(root, id)).toBe(true);
        expect(root.innerHTML).toBe(html);
        expect(window.getSelection()?.toString()).toBe('beta');
        expect(isInlineMarkActive(root, id)).toBe(true);
        expect(toggleInlineMark(root, id)).toBe(true);
        expect(root.textContent).toBe('alpha beta gamma');
        expect(root.querySelector('b,i,u,strike,sup,sub')).toBeNull();
        expect(isInlineMarkActive(root, id)).toBe(false);
    });

    it('goes inside a link and a styled span, as the recorded control case', () => {
        const root = content(
            '<p>alpha <a href="https://example.com/"><span style="font-family: Georgia;">beta</span></a> gamma</p>',
        );
        select(root, 'beta');
        toggleInlineMark(root, 'bold');
        expect(root.innerHTML).toBe(
            '<p>alpha <a href="https://example.com/"><span style="font-family: Georgia;"><b>beta</b></span></a> gamma</p>',
        );
    });

    it('covers a selection that is partly marked, joining the runs', () => {
        const root = content('<p>alpha <b>beta</b> gamma</p>');
        select(root, 'alpha', 'beta');
        expect(isInlineMarkActive(root, 'bold')).toBe(false);
        toggleInlineMark(root, 'bold');
        expect(root.innerHTML).toBe('<p><b>alpha beta</b> gamma</p>');
        const after = content('<p><b>alpha</b> beta gamma</p>');
        select(after, 'alpha', 'beta');
        toggleInlineMark(after, 'bold');
        expect(after.innerHTML).toBe('<p><b>alpha beta</b> gamma</p>');
    });

    it('takes a mark off part of a marked run, splitting it', () => {
        const root = content('<p><b>alpha beta gamma</b></p>');
        select(root, 'beta');
        toggleInlineMark(root, 'bold');
        expect(root.innerHTML).toBe('<p><b>alpha </b>beta<b> gamma</b></p>');
    });

    it('reads strong as bold, em as italic and s as strikethrough', () => {
        const root = content('<p><strong>one</strong> <em>two</em> <s>three</s></p>');
        for (const [word, id] of [
            ['one', 'bold'],
            ['two', 'italic'],
            ['three', 'strikethrough'],
        ] as const) {
            select(root, word);
            expect(isInlineMarkActive(root, id)).toBe(true);
            toggleInlineMark(root, id);
        }
        expect(root.innerHTML).toBe('<p>one two three</p>');
    });

    it('marks each block across blocks and leaves the space between them alone', () => {
        const root = content('<p>one</p>\n<p>two</p>');
        select(root, 'one', 'two');
        toggleInlineMark(root, 'italic');
        expect(root.innerHTML).toBe('<p><i>one</i></p>\n<p><i>two</i></p>');
    });

    it('puts superscript in place of subscript', () => {
        const root = content('<p>H<sub>2</sub>O</p>');
        select(root, '2');
        toggleInlineMark(root, 'superscript');
        expect(root.innerHTML).toBe('<p>H<sup>2</sup>O</p>');
    });

    it('does nothing outside the content', () => {
        const root = content('<p>inside</p>');
        const other = content('<p>outside</p>');
        select(other, 'outside');
        expect(toggleInlineMark(root, 'bold')).toBe(false);
        expect(other.innerHTML).toBe('<p>outside</p>');
    });
});

describe('an inline mark at a caret', () => {
    it('waits for the text typed there', () => {
        const root = content('<p>abc</p>');
        caret(root, 'abc', 2);
        expect(toggleInlineMark(root, 'bold')).toBe(false);
        expect(root.innerHTML).toBe('<p>abc</p>');
        expect(isInlineMarkActive(root, 'bold')).toBe(true);
        expect(insertWithPendingMarks(root, 'x')).toBe(true);
        expect(root.innerHTML).toBe('<p>ab<b>x</b>c</p>');
        const selection = window.getSelection();
        expect(selection?.anchorNode?.textContent).toBe('x');
        expect(selection?.anchorOffset).toBe(1);
    });

    it('turned off inside a mark, types outside it and keeps the marks inside', () => {
        const root = content('<p><b><i>abcd</i></b></p>');
        caret(root, 'abcd', 2);
        toggleInlineMark(root, 'bold');
        expect(isInlineMarkActive(root, 'bold')).toBe(false);
        insertWithPendingMarks(root, 'x');
        expect(root.innerHTML).toBe('<p><b><i>ab</i></b><i>x</i><b><i>cd</i></b></p>');
    });

    it('is dropped when the caret moves', () => {
        const root = content('<p>abc</p>');
        caret(root, 'abc', 2);
        toggleInlineMark(root, 'bold');
        caret(root, 'abc', 1);
        expect(isInlineMarkActive(root, 'bold')).toBe(false);
        expect(insertWithPendingMarks(root, 'x')).toBe(false);
        expect(root.innerHTML).toBe('<p>abc</p>');
    });
});

async function settle(): Promise<void> {
    await nextTick();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 40));
}

async function mountEditor(html: string): Promise<{ shell: HTMLElement; root: HTMLElement }> {
    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp(Editor, { modelValue: html });
    app.mount(host);
    apps.push(app);
    await settle();
    const shell = host.querySelector<HTMLElement>('.erag-editor');
    const root = host.querySelector<HTMLElement>('[role="textbox"]');
    if (!shell || !root) throw new Error('the editor did not render');
    root.focus();
    return { shell, root };
}

function ctrl(root: HTMLElement, key: string): void {
    root.dispatchEvent(
        new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true, cancelable: true }),
    );
}

describe('the marks in the editor', () => {
    it('Ctrl+B then typing writes bold text, and the Bold button shows it waiting', async () => {
        const { shell, root } = await mountEditor('<p>abc</p>');
        caret(root, 'abc', 3);
        root.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        await settle();
        ctrl(root, 'b');
        await settle();
        const bold = shell.querySelector('button[aria-label="Bold"]');
        if (!bold) throw new Error('no Bold button');
        expect(bold.getAttribute('aria-pressed')).toBe('true');
        const typed = new InputEvent('beforeinput', {
            inputType: 'insertText',
            data: 'd',
            bubbles: true,
            cancelable: true,
        });
        root.dispatchEvent(typed);
        await settle();
        expect(typed.defaultPrevented).toBe(true);
        expect(root.innerHTML).toBe('<p>abc<b>d</b></p>');
    });

    it("takes the browser's own bold in place of it, and Ctrl+Z takes the mark back", async () => {
        const { root } = await mountEditor('<p>alpha beta</p>');
        select(root, 'beta');
        root.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        await settle();
        const event = new InputEvent('beforeinput', {
            inputType: 'formatBold',
            bubbles: true,
            cancelable: true,
        });
        root.dispatchEvent(event);
        await settle();
        expect(event.defaultPrevented).toBe(true);
        expect(root.innerHTML).toBe('<p>alpha <b>beta</b></p>');
        ctrl(root, 'z');
        await settle();
        expect(root.innerHTML).toBe('<p>alpha beta</p>');
    });

    it('typing with no mark waiting is left to the browser', async () => {
        const { root } = await mountEditor('<p>abc</p>');
        caret(root, 'abc', 1);
        const typed = new InputEvent('beforeinput', {
            inputType: 'insertText',
            data: 'x',
            bubbles: true,
            cancelable: true,
        });
        root.dispatchEvent(typed);
        expect(typed.defaultPrevented).toBe(false);
    });
});
