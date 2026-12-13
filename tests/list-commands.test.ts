// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, nextTick, type App } from 'vue';
import Editor from '../src/components/Editor.vue';
import { insertChecklist } from '../src/commands/checklistCommands';
import {
    isListActive,
    moveListItems,
    setListStyle,
    toggleList,
} from '../src/commands/listCommands';

// Fewer native commands, the frontend plan's step 7, third group: lists are written by
// the editor. The expected values are what the browser's list command gave once the
// editor had cleaned up after it in 1.10.0, measured in Chrome on 2026-12-13, unless a
// test says otherwise. Every call below passes a command that throws, so a test passes
// only when no browser command is called.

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

function toggled(html: string, type: 'ul' | 'ol', from: string, to?: string): string {
    const root = content(html);
    select(root, from, to);
    expect(toggleList(root, type, noNative)).toBe(true);
    return root.innerHTML;
}

describe('making a list', () => {
    it('makes a paragraph an item, as the recorded control cases', () => {
        expect(toggled('<p>alpha beta gamma</p>', 'ul', 'beta')).toBe(
            '<ul><li>alpha beta gamma</li></ul>',
        );
        expect(toggled('<p>alpha beta gamma</p>', 'ol', 'beta')).toBe(
            '<ol><li>alpha beta gamma</li></ol>',
        );
    });

    it('puts blocks that follow each other in one list, and drops the blocks', () => {
        expect(toggled('<p>one</p><h2>two</h2>', 'ul', 'one', 'two')).toBe(
            '<ul><li>one</li><li>two</li></ul>',
        );
    });

    it('keeps what the block held', () => {
        expect(toggled('<p>a <b>bb</b> c</p>', 'ul', 'a')).toBe('<ul><li>a <b>bb</b> c</li></ul>');
    });

    it('joins a plain list of its kind right before or after', () => {
        expect(toggled('<ul><li>one</li></ul><p>two</p>', 'ul', 'two')).toBe(
            '<ul><li>one</li><li>two</li></ul>',
        );
        expect(toggled('<p>one</p><ul><li>two</li></ul>', 'ul', 'one')).toBe(
            '<ul><li>one</li><li>two</li></ul>',
        );
    });

    it('takes a paragraph and the items after it into one list', () => {
        expect(toggled('<p>one</p><ul><li>two</li></ul>', 'ul', 'one', 'two')).toBe(
            '<ul><li>one</li><li>two</li></ul>',
        );
    });

    it('makes the list where the text is: in a cell, in a quote', () => {
        expect(toggled('<table><tbody><tr><td>a1</td></tr></tbody></table>', 'ul', 'a1')).toBe(
            '<table><tbody><tr><td><ul><li>a1</li></ul></td></tr></tbody></table>',
        );
        expect(toggled('<blockquote><p>q</p></blockquote>', 'ul', 'q')).toBe(
            '<blockquote><ul><li>q</li></ul></blockquote>',
        );
    });

    it('makes an empty list in an empty editor, with the caret in its item', () => {
        const root = content('');
        root.focus();
        const range = document.createRange();
        range.setStart(root, 0);
        window.getSelection()?.removeAllRanges();
        window.getSelection()?.addRange(range);
        toggleList(root, 'ol', noNative);
        expect(root.innerHTML).toBe('<ol><li><br></li></ol>');
        expect(root.querySelector('li')?.contains(window.getSelection()?.anchorNode ?? null)).toBe(
            true,
        );
    });

    it('puts the caret in the new item when the block it was on is gone', () => {
        const root = content('<p><br></p>');
        const range = document.createRange();
        range.setStart(root.querySelector('p') as HTMLElement, 0);
        window.getSelection()?.removeAllRanges();
        window.getSelection()?.addRange(range);
        toggleList(root, 'ul', noNative);
        expect(root.innerHTML).toBe('<ul><li><br></li></ul>');
        expect(root.querySelector('li')?.contains(window.getSelection()?.anchorNode ?? null)).toBe(
            true,
        );
    });

    it('keeps the caret in the text it moved', () => {
        const root = content('<p>one</p>');
        select(root, 'one');
        toggleList(root, 'ul', noNative);
        expect(window.getSelection()?.anchorNode?.textContent).toBe('one');
        expect(window.getSelection()?.anchorOffset).toBe(1);
    });

    it('gives a new list its style', () => {
        const root = content('<p>alpha</p>');
        select(root, 'alpha');
        setListStyle(root, 'ol', 'lower-roman', noNative);
        expect(root.innerHTML).toBe(
            '<ol style="list-style-type: lower-roman;"><li>alpha</li></ol>',
        );
    });
});

describe('taking a list away and changing its kind', () => {
    it('makes the item a paragraph when it is the list', () => {
        expect(toggled('<ul><li>one</li></ul>', 'ul', 'one')).toBe('<p>one</p>');
        expect(toggled('<ul><li>a <b>bb</b></li></ul>', 'ul', 'a')).toBe('<p>a <b>bb</b></p>');
    });

    it('splits the list around the item taken out', () => {
        expect(toggled('<ul><li>one</li><li>two</li><li>three</li></ul>', 'ul', 'two')).toBe(
            '<ul><li>one</li></ul><p>two</p><ul><li>three</li></ul>',
        );
    });

    it('takes every selected item out', () => {
        expect(toggled('<ul><li>one</li><li>two</li></ul>', 'ul', 'one', 'two')).toBe(
            '<p>one</p><p>two</p>',
        );
    });

    it('changes the kind of a whole list, as the recorded control cases', () => {
        expect(toggled('<ol><li>alpha beta gamma</li></ol>', 'ul', 'beta')).toBe(
            '<ul><li>alpha beta gamma</li></ul>',
        );
        expect(toggled('<ul><li>alpha beta gamma</li></ul>', 'ol', 'beta')).toBe(
            '<ol><li>alpha beta gamma</li></ol>',
        );
    });

    it('changes the kind of the selected items only, splitting the list', () => {
        expect(toggled('<ul><li>one</li><li>two</li><li>three</li></ul>', 'ol', 'two')).toBe(
            '<ul><li>one</li></ul><ol><li>two</li></ol><ul><li>three</li></ul>',
        );
    });

    it('takes out an item that holds blocks as those blocks', () => {
        expect(toggled('<ul><li><h2>head</h2></li></ul>', 'ul', 'head')).toBe('<h2>head</h2>');
    });

    it('answers which kind of list the caret is in', () => {
        const root = content('<ul><li>one</li></ul><p>two</p>');
        select(root, 'one');
        expect([isListActive(root, 'ul'), isListActive(root, 'ol')]).toEqual([true, false]);
        select(root, 'two');
        expect(isListActive(root, 'ul')).toBe(false);
    });
});

describe('indent and outdent in a list', () => {
    function moved(html: string, id: 'indent' | 'outdent', word: string): string {
        const root = content(html);
        select(root, word);
        expect(moveListItems(root, id)).toBe(true);
        return root.innerHTML;
    }

    it('indent puts the item in a list of its kind inside the list, as the recorded cases', () => {
        expect(moved('<ul><li>alpha</li><li>beta gamma</li></ul>', 'indent', 'beta')).toBe(
            '<ul><li>alpha</li><ul><li>beta gamma</li></ul></ul>',
        );
        expect(moved('<ul><li>alpha beta</li><li>gamma</li></ul>', 'indent', 'beta')).toBe(
            '<ul><ul><li>alpha beta</li></ul><li>gamma</li></ul>',
        );
    });

    it('indent joins the nested list right before', () => {
        expect(moved('<ol><ol><li>one</li></ol><li>two</li></ol>', 'indent', 'two')).toBe(
            '<ol><ol><li>one</li><li>two</li></ol></ol>',
        );
    });

    it('outdent takes an item out of a list nested in a list', () => {
        expect(moved('<ul><li>alpha</li><ul><li>beta</li></ul></ul>', 'outdent', 'beta')).toBe(
            '<ul><li>alpha</li><li>beta</li></ul>',
        );
    });

    // The browser wrote an item inside an item here, <li>one<li>alpha beta</li></li>,
    // which no parser keeps. The editor puts the item after the one it was under.
    it('outdent takes an item out of a list inside an item, after that item', () => {
        expect(
            moved(
                '<ul><li>one<ul><li>alpha beta</li></ul></li><li>gamma</li></ul>',
                'outdent',
                'beta',
            ),
        ).toBe('<ul><li>one</li><li>alpha beta</li><li>gamma</li></ul>');
        expect(
            moved('<ul><li>one<ul><li>two</li><li>three</li></ul></li></ul>', 'outdent', 'two'),
        ).toBe('<ul><li>one</li><li>two<ul><li>three</li></ul></li></ul>');
    });

    it('outdent of an item at the top makes it a paragraph', () => {
        expect(moved('<ul><li>one</li><li>two</li></ul>', 'outdent', 'two')).toBe(
            '<ul><li>one</li></ul><p>two</p>',
        );
    });

    it('answers null outside a list item', () => {
        const root = content('<p>one</p>');
        select(root, 'one');
        expect(moveListItems(root, 'indent')).toBeNull();
    });
});

describe('the checklist', () => {
    // jsdom writes the checkbox apart from Chromium (no contenteditable attribute, the
    // space as an entity), so the structure is read here; the control run in Chromium
    // holds the HTML against the recorded case.
    it('is made and taken away without the browser', () => {
        const root = content('<p>alpha beta gamma</p>');
        root.focus();
        select(root, 'beta');
        expect(insertChecklist(root, noNative)).toBe(true);
        const item = root.querySelector(
            ':scope > ul[data-erag-checklist="true"]:only-child > li[data-erag-checklist-item="true"]:only-child',
        );
        expect(
            item?.firstElementChild?.matches(
                'input[type="checkbox"][data-erag-checklist-checkbox]',
            ),
        ).toBe(true);
        expect(item?.textContent).toBe(`${String.fromCharCode(160)}alpha beta gamma`);
        select(root, 'beta');
        insertChecklist(root, noNative);
        expect(root.innerHTML).toBe('<p>alpha beta gamma</p>');
    });
});

async function settle(): Promise<void> {
    await nextTick();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 40));
}

describe('the lists in the editor', () => {
    it('the toolbar makes a list, shows it and indents it, and Ctrl+Z takes both back', async () => {
        const host = document.createElement('div');
        document.body.append(host);
        const app = createApp(Editor, {
            modelValue: '<p>alpha</p>',
            init: { toolbar: 'bullist indent' },
        });
        app.mount(host);
        apps.push(app);
        await settle();
        const root = host.querySelector<HTMLElement>('[role="textbox"]');
        const button = host.querySelector<HTMLButtonElement>(
            '.erag-toolbar button[aria-label="Bulleted list"]',
        );
        if (!root || !button) throw new Error('the editor or its list button did not render');
        root.focus();
        select(root, 'alpha');
        root.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        await settle();
        button.click();
        await settle();
        expect(root.innerHTML).toBe('<ul><li>alpha</li></ul>');
        expect(button.getAttribute('aria-pressed')).toBe('true');
        host.querySelector<HTMLButtonElement>('button[aria-label="Increase indent"]')?.click();
        await settle();
        expect(root.innerHTML).toBe('<ul><ul><li>alpha</li></ul></ul>');
        const undo = (): void => {
            root.dispatchEvent(
                new KeyboardEvent('keydown', {
                    key: 'z',
                    ctrlKey: true,
                    bubbles: true,
                    cancelable: true,
                }),
            );
        };
        undo();
        await settle();
        expect(root.innerHTML).toBe('<ul><li>alpha</li></ul>');
        undo();
        await settle();
        expect(root.innerHTML).toBe('<p>alpha</p>');
    });
});
