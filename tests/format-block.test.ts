// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { formatBlocks } from '../src/commands/blockCommands';
import { executeEditorCommand } from '../src/commands/commandRegistry';
import { FORMAT_COMMANDS } from '../src/constants/editorCommands';

// Fewer native commands, the frontend plan's step 7, group 4a: the block format is
// written by the editor. Unless a test says otherwise, the expected values are what
// Chrome's formatBlock wrote, measured on 2026-12-13; in 1.10.0 the editor kept that
// as it was. Every call passes a command that throws, so a test passes only when no
// browser command is called.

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

function formatted(html: string, tag: string, from: string, to?: string): string {
    const root = content(html);
    select(root, from, to);
    formatBlocks(root, tag);
    return root.innerHTML;
}

describe('one block', () => {
    it('gives a block the tag, as the recorded control cases', () => {
        expect(formatted('<h2>alpha beta gamma</h2>', 'p', 'beta')).toBe('<p>alpha beta gamma</p>');
        expect(formatted('<p>alpha beta gamma</p>', 'h1', 'beta')).toBe(
            '<h1>alpha beta gamma</h1>',
        );
        expect(formatted('<p>alpha beta gamma</p>', 'pre', 'beta')).toBe(
            '<pre>alpha beta gamma</pre>',
        );
        expect(formatted('<p>alpha beta gamma</p>', 'blockquote', 'beta')).toBe(
            '<blockquote>alpha beta gamma</blockquote>',
        );
    });

    it('keeps what the block held, and only its style', () => {
        expect(formatted('<p>a <b>bb</b> c</p>', 'h3', 'a')).toBe('<h3>a <b>bb</b> c</h3>');
        expect(
            formatted(
                '<p id="a" class="x" data-k="v" style="color: red;" title="t">one</p>',
                'h2',
                'one',
            ),
        ).toBe('<h2 style="color: red;">one</h2>');
    });

    it('takes the tag with or without its brackets, in either case', () => {
        expect(formatted('<p>one</p>', '<h2>', 'one')).toBe('<h2>one</h2>');
        expect(formatted('<p>one</p>', 'H2', 'one')).toBe('<h2>one</h2>');
    });

    it('changes nothing for a tag that is not a block format', () => {
        const root = content('<p>one</p>');
        select(root, 'one');
        expect(formatBlocks(root, 'span')).toBe(false);
        expect(root.innerHTML).toBe('<p>one</p>');
    });

    it('leaves a block that has the tag already', () => {
        const root = content('<h2>one</h2>');
        select(root, 'one');
        expect(formatBlocks(root, 'h2')).toBe(false);
        expect(root.innerHTML).toBe('<h2>one</h2>');
    });

    it('changes the block where it is: in a cell, in a quote, in a section', () => {
        expect(formatted('<table><tbody><tr><td>a1</td></tr></tbody></table>', 'h2', 'a1')).toBe(
            '<table><tbody><tr><td><h2>a1</h2></td></tr></tbody></table>',
        );
        expect(formatted('<blockquote><p>q</p></blockquote>', 'h2', 'q')).toBe(
            '<blockquote><h2>q</h2></blockquote>',
        );
        expect(formatted('<blockquote>q</blockquote>', 'p', 'q')).toBe('<p>q</p>');
        expect(formatted('<section><p>one</p></section>', 'h2', 'one')).toBe(
            '<section><h2>one</h2></section>',
        );
    });

    it('puts text in the content itself in a block', () => {
        expect(formatted('loose', 'h2', 'loose')).toBe('<h2>loose</h2>');
    });

    it('changes only the block with the caret', () => {
        expect(formatted('<p>one</p><p>two</p><p>three</p>', 'h2', 'two')).toBe(
            '<p>one</p><h2>two</h2><p>three</p>',
        );
    });

    it('gives an empty block the tag', () => {
        const root = content('<p><br></p>');
        const range = document.createRange();
        range.setStart(root.querySelector('p') as HTMLElement, 0);
        window.getSelection()?.removeAllRanges();
        window.getSelection()?.addRange(range);
        formatBlocks(root, 'h2');
        expect(root.innerHTML).toBe('<h2><br></h2>');
    });
});

describe('several blocks', () => {
    it('joins blocks that change into one, with a break between them', () => {
        expect(formatted('<p>one</p><p>two</p>', 'h2', 'one', 'two')).toBe('<h2>one<br>two</h2>');
        expect(formatted('<h2>one</h2><h2>two</h2>', 'p', 'one', 'two')).toBe('<p>one<br>two</p>');
        expect(formatted('<p>one</p><p>two</p>', 'pre', 'one', 'two')).toBe(
            '<pre>one<br>two</pre>',
        );
        expect(formatted('<p>one</p><p>two</p><p>three</p>', 'h2', 'one', 'three')).toBe(
            '<h2>one<br>two<br>three</h2>',
        );
    });

    it('does not join a block that has the tag already', () => {
        expect(formatted('<p>one</p><h2>two</h2>', 'p', 'one', 'two')).toBe('<p>one</p><p>two</p>');
        expect(formatted('<p>one</p><pre>two</pre>', 'pre', 'one', 'two')).toBe(
            '<pre>one</pre><pre>two</pre>',
        );
    });

    it('leaves the empty blocks out, and a closing break', () => {
        expect(formatted('<p>one</p><p><br></p><p>two</p>', 'h2', 'one', 'two')).toBe(
            '<h2>one<br>two</h2>',
        );
        expect(formatted('<p>one<br></p><p>two</p>', 'h2', 'one', 'two')).toBe(
            '<h2>one<br>two</h2>',
        );
    });

    it('keeps the style of the last block that has one', () => {
        expect(
            formatted(
                '<p style="color: red;">one</p><p style="text-align: center;">two</p>',
                'h2',
                'one',
                'two',
            ),
        ).toBe('<h2 style="text-align: center;">one<br>two</h2>');
        expect(
            formatted('<p style="text-align: center;">one</p><p>two</p>', 'h2', 'one', 'two'),
        ).toBe('<h2 style="text-align: center;">one<br>two</h2>');
    });

    it('formats each cell in its own cell', () => {
        expect(
            formatted(
                '<table><tbody><tr><td>a1</td><td>b1</td></tr></tbody></table>',
                'h2',
                'a1',
                'b1',
            ),
        ).toBe('<table><tbody><tr><td><h2>a1</h2></td><td><h2>b1</h2></td></tr></tbody></table>');
    });

    it('joins lines of text in the content itself', () => {
        expect(formatted('one<br>two', 'h2', 'one', 'two')).toBe('<h2>one<br>two</h2>');
        expect(formatted('one<p>two</p>', 'h2', 'one', 'two')).toBe('<h2>one<br>two</h2>');
    });

    it('turns the line ends of a pre into breaks', () => {
        expect(formatted('<pre>one</pre><pre>two</pre>', 'p', 'one', 'two')).toBe(
            '<p>one<br>two</p>',
        );
    });

    it('keeps the selection on the text it moved', () => {
        const root = content('<p>one</p><p>two</p>');
        select(root, 'one', 'two');
        formatBlocks(root, 'h2');
        const range = window.getSelection()?.getRangeAt(0);
        expect(range?.toString()).toBe('net');
        expect(root.querySelector('h2')?.contains(range?.startContainer ?? null)).toBe(true);
    });
});

// Where Chrome's formatBlock wrote HTML that no parser keeps, the editor writes a valid
// block in the same place. These differ from 1.10.0 on purpose.
describe('where the browser wrote broken HTML', () => {
    it('formats the text of a list item in the item, and keeps the list', () => {
        // Chrome wrote <h2><ul><li>one</li></ul></h2><ul><li>two</li></ul>.
        expect(formatted('<ul><li>one</li><li>two</li></ul>', 'h2', 'one')).toBe(
            '<ul><li><h2>one</h2></li><li>two</li></ul>',
        );
    });

    it('turns a whole pre into the block, its line ends into breaks', () => {
        // Chrome wrote <pre><p>one</p>two</pre>.
        expect(formatted('<pre>one\ntwo</pre>', 'p', 'one')).toBe('<p>one<br>two</p>');
    });

    it('formats the whole block when its lines are split by a break', () => {
        // Chrome wrote <p>one<br><h2>two</h2></p>.
        expect(formatted('<p>one<br>two</p>', 'h2', 'two')).toBe('<h2>one<br>two</h2>');
    });

    it('puts the caret at the start of the new block when its text was split', () => {
        const root = content('<pre>one\ntwo</pre>');
        select(root, 'two');
        formatBlocks(root, 'p');
        const selection = window.getSelection();
        expect(root.querySelector('p')?.contains(selection?.anchorNode ?? null)).toBe(true);
    });
});

describe('the commands that use it', () => {
    it('the block format command writes the block without the browser', () => {
        const root = content('<p>one</p>');
        select(root, 'one');
        expect(executeEditorCommand(root, 'formatBlock', 'h3', noNative)).toBe(true);
        expect(root.innerHTML).toBe('<h3>one</h3>');
    });

    it('the cleanup after outdent puts loose text in a paragraph without the browser', () => {
        const root = content(
            '<blockquote style="margin: 0 0 0 40px; border: none; padding: 0px;">one</blockquote>',
        );
        select(root, 'one');
        root.focus();
        expect(executeEditorCommand(root, 'outdent', undefined, noNative)).toBe(true);
        expect(root.innerHTML).toBe('<p>one</p>');
    });

    it('Clear formatting puts the block back to a paragraph itself', () => {
        const root = content('<h2>one</h2>');
        select(root, 'one');
        expect(executeEditorCommand(root, 'removeformat', undefined, noNative)).toBe(true);
        expect(root.innerHTML).toBe('<p>one</p>');
    });

    it('a paragraph is not put in a list item', () => {
        // Chrome wrote <p><ul><li>one</li></ul></p>, which a parser splits back into the list.
        const root = content('<ul><li><b>one</b></li></ul>');
        select(root, 'one');
        expect(formatBlocks(root, 'p')).toBe(false);
        expect(root.innerHTML).toBe('<ul><li><b>one</b></li></ul>');
    });

    it('the browser no longer runs undo or redo from the command table', () => {
        expect(Object.keys(FORMAT_COMMANDS)).not.toContain('undo');
        expect(Object.keys(FORMAT_COMMANDS)).not.toContain('redo');
    });
});
