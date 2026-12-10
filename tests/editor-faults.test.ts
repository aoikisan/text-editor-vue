// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, nextTick, type App, type Component } from 'vue';
import { handleChecklistKeydown } from '../src/commands/checklistCommands';
import { executeClipboardCommand, PASTE_BLOCKED_MESSAGE } from '../src/commands/clipboardCommands';
import { executeFormatCommand } from '../src/commands/formatCommands';
import {
    applyTableProperties,
    changedTableProperties,
    executeTableCommand,
    getTableProperties,
    navigateTableCell,
} from '../src/commands/tableCommands';
import Editor from '../src/components/Editor.vue';
import FindReplaceDialog from '../src/components/dialogs/FindReplaceDialog.vue';
import InfoDialog from '../src/components/dialogs/InfoDialog.vue';
import LinkDialog from '../src/components/dialogs/LinkDialog.vue';
import MediaDialog from '../src/components/dialogs/MediaDialog.vue';
import { MAX_TEXT_LENGTH, MAX_URL_LENGTH } from '../src/constants/docLimits';
import { KEYBOARD_SHORTCUTS } from '../src/constants/keyboardShortcuts';
import { DEFAULT_DOC_LIMITS, htmlToDoc } from '../src/doc';
import { getDetailedTextCounts, getTextCounts } from '../src/utils/html';

// The faults of the audit of 2026-12-08, one group for each. Every test here failed on
// the code before the fix it names.

// jsdom has no ResizeObserver, and the editor makes one when it mounts.
class NoResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
}
globalThis.ResizeObserver ??= NoResizeObserver as unknown as typeof ResizeObserver;
// jsdom does not scroll.
Element.prototype.scrollIntoView ??= function scrollIntoView(): void {};

/** The no-break space the editor puts after the checkbox of a checklist item. */
const SPACER = String.fromCharCode(160);

const apps: App[] = [];

afterEach(() => {
    while (apps.length) apps.pop()?.unmount();
    document.body.innerHTML = '';
    Reflect.deleteProperty(navigator, 'clipboard');
});

function mountComponent(component: Component, props: Record<string, unknown>): HTMLElement {
    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp(component, props);
    app.mount(host);
    apps.push(app);
    return host;
}

async function mountEditor(html: string): Promise<HTMLElement> {
    const host = mountComponent(Editor, { modelValue: html });
    await nextTick();
    const content = host.querySelector<HTMLElement>('[role="textbox"]');
    if (!content) throw new Error('the editor has no element with role textbox');
    // jsdom collapses the selection when an element that was not focused takes the
    // focus. A browser does not. The root is focused first, so a later focus is none.
    content.focus();
    return content;
}

function rootWith(html: string): HTMLElement {
    document.body.innerHTML = `<div contenteditable="true" tabindex="0">${html}</div>`;
    const root = document.body.firstElementChild as HTMLElement;
    // See mountEditor: focused before anything is selected.
    root.focus();
    return root;
}

function must<T>(value: T | null | undefined, what: string): T {
    if (value === null || value === undefined) throw new Error(`not found: ${what}`);
    return value;
}

function select(start: Node, startOffset: number, end: Node, endOffset: number): void {
    const range = document.createRange();
    range.setStart(start, startOffset);
    range.setEnd(end, endOffset);
    const selection = must(window.getSelection(), 'a selection in this DOM');
    selection.removeAllRanges();
    selection.addRange(range);
}

function caretIn(element: Element): void {
    const range = document.createRange();
    range.selectNodeContents(element);
    range.collapse(true);
    const selection = must(window.getSelection(), 'a selection in this DOM');
    selection.removeAllRanges();
    selection.addRange(range);
}

/** A button of the page by the text it shows. Throws when there is none. */
function button(label: string, within: ParentNode = document): HTMLElement {
    const found = [...within.querySelectorAll<HTMLElement>('button')].find(
        (one) =>
            one.textContent?.trim() === label ||
            one.querySelector('.erag-menu__label,.erag-menubar__label')?.textContent?.trim() ===
                label,
    );
    return must(found, `a button "${label}"`);
}

function field(label: string): HTMLInputElement {
    const found = [...document.querySelectorAll<HTMLElement>('label')].find(
        (one) => one.querySelector('.erag-field__label')?.textContent?.trim() === label,
    );
    return must(
        must(found, `a field "${label}"`).querySelector<HTMLInputElement>('input,select'),
        `the input of "${label}"`,
    );
}

async function type(input: HTMLInputElement, value: string): Promise<void> {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await nextTick();
}

async function frames(): Promise<void> {
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 40));
    await nextTick();
}

/**
 * What Chrome's foreColor does, as far as the editor's code relies on it: the selected
 * text gets the color, and a color already inside the selection is overwritten.
 */
function fakeForeColor(calls: string[]) {
    return (command: string, value?: string): boolean => {
        if (command !== 'foreColor') return true;
        calls.push(value ?? '');
        const range = must(window.getSelection(), 'a selection').getRangeAt(0);
        const span = document.createElement('span');
        span.style.color = value ?? '';
        span.append(range.extractContents());
        for (const inner of span.querySelectorAll<HTMLElement>('[style]'))
            if (inner.style.color) inner.style.color = value ?? '';
        range.insertNode(span);
        range.selectNodeContents(span);
        return true;
    };
}

describe('N9: Remove color in the Text color panel', () => {
    it('leaves plain text with no color, and does not write black', () => {
        const root = rootWith('<p>alpha beta gamma</p>');
        const text = must(root.querySelector('p')?.firstChild, 'the text');
        select(text, 6, text, 10);
        const calls: string[] = [];
        executeFormatCommand(root, 'forecolor', '', fakeForeColor(calls));
        // The marker color was written, so the command ran; a run that did nothing
        // would leave the same HTML.
        expect(calls).toEqual(['#010203']);
        expect(root.innerHTML).toBe('<p>alpha beta gamma</p>');
    });

    it('takes the color off red text', () => {
        const root = rootWith(
            '<p>alpha <span style="color: rgb(255, 0, 0);">beta</span> gamma</p>',
        );
        const paragraph = must(root.querySelector('p'), 'the paragraph');
        select(paragraph, 0, paragraph, paragraph.childNodes.length);
        executeFormatCommand(root, 'forecolor', '', fakeForeColor([]));
        expect(root.innerHTML).not.toMatch(/color/);
        expect(root.textContent).toBe('alpha beta gamma');
    });

    it('keeps what else a colored element holds', () => {
        const root = rootWith(
            '<p><span style="color: rgb(255, 0, 0); font-size: 18pt;">beta</span></p>',
        );
        const paragraph = must(root.querySelector('p'), 'the paragraph');
        select(paragraph, 0, paragraph, paragraph.childNodes.length);
        executeFormatCommand(root, 'forecolor', '', fakeForeColor([]));
        expect(root.innerHTML).toBe('<p><span style="font-size: 18pt;">beta</span></p>');
    });

    it('still writes a color that was chosen', () => {
        const root = rootWith('<p>alpha</p>');
        const text = must(root.querySelector('p')?.firstChild, 'the text');
        select(text, 0, text, 5);
        const calls: string[] = [];
        executeFormatCommand(root, 'forecolor', '#ff0000', fakeForeColor(calls));
        expect(calls).toEqual(['#ff0000']);
        expect(root.innerHTML).toContain('color: rgb(255, 0, 0)');
    });
});

const TABLE =
    '<table><tbody><tr><td>a1</td><td>b1</td></tr><tr><td>a2</td><td>b2</td></tr></tbody></table>';

describe('N10: Apply in Table properties', () => {
    it('names only the properties that were changed in the dialog', () => {
        const root = rootWith(TABLE);
        const initial = getTableProperties(root, null);
        expect(changedTableProperties(initial, { ...initial })).toEqual({});
        expect(changedTableProperties(initial, { ...initial, alignment: 'center' })).toEqual({
            alignment: 'center',
        });
    });

    it('writes no background and no border color when only the alignment was changed', () => {
        const root = rootWith(TABLE);
        caretIn(must(root.querySelector('td'), 'a cell'));
        const initial = getTableProperties(root, null);
        expect(
            applyTableProperties(
                root,
                changedTableProperties(initial, { ...initial, alignment: 'center' }),
            ),
        ).toBe(true);
        const table = must(root.querySelector('table'), 'the table');
        expect(table.style.marginLeft).toBe('auto');
        expect(table.style.backgroundColor).toBe('');
        expect(table.style.borderColor).toBe('');
        expect(must(root.querySelector('td'), 'a cell').style.padding).toBe('');
        const node = htmlToDoc(root.innerHTML).content[0];
        if (node?.type !== 'table') throw new Error('the document has no table');
        expect(node.align).toBe('center');
        expect(node.background).toBeUndefined();
        expect(node.border).toBeUndefined();
    });

    it('writes a background that was chosen', () => {
        const root = rootWith(TABLE);
        caretIn(must(root.querySelector('td'), 'a cell'));
        applyTableProperties(root, { backgroundColor: '#ff0000' });
        expect(must(root.querySelector('table'), 'the table').style.backgroundColor).toBe(
            'rgb(255, 0, 0)',
        );
    });
});

describe('N13: the count in Find and replace', () => {
    it('is counted again after Replace all', async () => {
        const root = rootWith('<p>beta one beta two</p><p>beta three beta</p>');
        mountComponent(FindReplaceDialog, { root });
        await nextTick();
        await type(field('Find'), 'beta');
        const count = must(document.querySelector('.erag-find__count'), 'the count');
        expect(count.textContent?.trim()).toBe('0 of 4');
        await type(field('Replace with'), 'x');
        button('Replace all').click();
        await nextTick();
        expect(root.textContent).not.toContain('beta');
        expect(count.textContent?.trim()).toBe('No matches');
    });

    it('is one less after Replace', async () => {
        const root = rootWith('<p>beta one beta two</p>');
        mountComponent(FindReplaceDialog, { root });
        await nextTick();
        await type(field('Find'), 'beta');
        button('Replace').click();
        await nextTick();
        expect(
            must(document.querySelector('.erag-find__count'), 'the count').textContent?.trim(),
        ).toBe('0 of 1');
    });
});

describe('N14: characters in the Word count dialog', () => {
    it('does not count the break between two paragraphs', () => {
        // What innerText gives for two paragraphs with 17 characters of text.
        const text = 'alpha bet\n\ngamma de';
        expect(text.length).toBe(19);
        expect(getDetailedTextCounts(text, true).characters).toBe(17);
    });

    it('gives the number the status bar gives', () => {
        const root = rootWith('<p>alpha bet</p><p>gamma de</p>');
        expect(getTextCounts(root).characters).toBe(17);
        expect(getDetailedTextCounts('alpha bet\n\ngamma de\n', true).characters).toBe(
            getTextCounts(root).characters,
        );
    });

    it('still counts two words on two lines as two', () => {
        expect(getDetailedTextCounts('alpha\n\nbeta', true).words).toBe(2);
    });
});

describe('N15: keyboard and focus', () => {
    it('1 and 3: a menu takes the focus when it opens, and Escape gives it back to its button', async () => {
        await mountEditor('<p>alpha</p>');
        const trigger = button(
            'Edit',
            must(document.querySelector('.erag-menubar'), 'the menu bar'),
        );
        trigger.click();
        await frames();
        const active = must(document.activeElement, 'an element with the focus');
        expect(active.classList.contains('erag-menu__item')).toBe(true);
        active.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await frames();
        expect(document.querySelector('.erag-menu')).toBeNull();
        expect(document.activeElement).toBe(trigger);
    });

    it('2: a dialog puts the focus on its first field, not on Close', async () => {
        mountComponent(LinkDialog, {
            initial: { url: '', text: '', title: '', target: '_self' },
            allowRelative: false,
            canUnlink: false,
        });
        await frames();
        expect(document.activeElement).toBe(field('URL'));
    });

    it('2: a dialog with no field puts the focus on a button', async () => {
        mountComponent(InfoDialog, { kind: 'shortcuts' });
        await frames();
        expect(document.activeElement?.tagName).toBe('BUTTON');
    });

    const CHECKLIST =
        '<ul data-erag-checklist="true">' +
        '<li data-erag-checklist-item="true"><input type="checkbox" data-erag-checklist-checkbox="true">' +
        SPACER +
        'one</li>' +
        '<li data-erag-checklist-item="true"><input type="checkbox" data-erag-checklist-checkbox="true">' +
        SPACER +
        'two</li>' +
        '</ul>';

    function backspace(): KeyboardEvent {
        return new KeyboardEvent('keydown', { key: 'Backspace', cancelable: true });
    }

    it('4: Backspace at the start of a checklist item joins it to the item before', () => {
        const root = rootWith(CHECKLIST);
        const second = must(root.querySelectorAll('li')[1], 'the second item');
        const text = must(second.lastChild, 'the text of the second item');
        select(text, 1, text, 1);
        const event = backspace();
        expect(handleChecklistKeydown(root, event)).toBe(true);
        expect(event.defaultPrevented).toBe(true);
        const items = root.querySelectorAll('li');
        expect(items).toHaveLength(1);
        expect(items[0]?.textContent?.replace(/\s/g, ' ')).toBe(' onetwo');
        expect(root.querySelectorAll('input')).toHaveLength(1);
    });

    it('4: Backspace in the middle of an item is left to the browser', () => {
        const root = rootWith(CHECKLIST);
        const text = must(root.querySelectorAll('li')[1]?.lastChild, 'the text of the second item');
        select(text, 3, text, 3);
        const event = backspace();
        expect(handleChecklistKeydown(root, event)).toBe(false);
        expect(event.defaultPrevented).toBe(false);
        expect(root.querySelectorAll('li')).toHaveLength(2);
    });

    it('4: the first item has none before it and stays', () => {
        const root = rootWith(CHECKLIST);
        const text = must(root.querySelectorAll('li')[0]?.lastChild, 'the text of the first item');
        select(text, 1, text, 1);
        expect(handleChecklistKeydown(root, backspace())).toBe(false);
        expect(root.querySelectorAll('li')).toHaveLength(2);
    });

    it('5: Tab in the last cell adds a row and goes into it', () => {
        const root = rootWith(TABLE);
        const cells = root.querySelectorAll('td');
        caretIn(must(cells[3], 'the last cell'));
        expect(navigateTableCell(root, false)).toBe(true);
        const rows = root.querySelectorAll('tr');
        expect(rows).toHaveLength(3);
        expect(rows[2]?.querySelectorAll('td')).toHaveLength(2);
        const anchor = must(window.getSelection()?.anchorNode, 'the caret');
        expect(rows[2]?.firstElementChild?.contains(anchor)).toBe(true);
    });

    it('5: Shift+Tab in the first cell stays in the table and changes nothing', () => {
        const root = rootWith(TABLE);
        const first = must(root.querySelector('td'), 'the first cell');
        caretIn(first);
        const before = root.innerHTML;
        expect(navigateTableCell(root, true)).toBe(true);
        expect(root.innerHTML).toBe(before);
        expect(first.contains(must(window.getSelection()?.anchorNode, 'the caret'))).toBe(true);
    });

    it('5: Tab between two cells still moves to the next one', () => {
        const root = rootWith(TABLE);
        const cells = root.querySelectorAll('td');
        caretIn(must(cells[0], 'the first cell'));
        expect(navigateTableCell(root, false)).toBe(true);
        expect(root.querySelectorAll('tr')).toHaveLength(2);
        expect(cells[1]?.contains(must(window.getSelection()?.anchorNode, 'the caret'))).toBe(true);
    });

    it('5: outside a table the key is not taken', () => {
        const root = rootWith('<p>alpha</p>');
        caretIn(must(root.querySelector('p'), 'the paragraph'));
        expect(navigateTableCell(root, false)).toBe(false);
    });

    it('6: the Shortcuts dialog lists a key for every shortcut the editor has', async () => {
        mountComponent(InfoDialog, { kind: 'shortcuts' });
        await nextTick();
        const listed =
            must(document.querySelector('.erag-shortcuts'), 'the list').textContent ?? '';
        const keys = Object.keys(KEYBOARD_SHORTCUTS);
        expect(keys.length).toBeGreaterThan(0);
        const missing = keys.filter((key) => {
            const parts = key.replace('mod+', '').split('+');
            const shown = parts.map((part) => (part === 'shift' ? 'Shift' : part.toUpperCase()));
            return !listed.includes(shown.join(' '));
        });
        expect(missing).toEqual([]);
    });
});

describe('N17: Merge cells in the Table menu', () => {
    it('joins the two selected cells of a column, not the cell with the one to its right', async () => {
        const content = await mountEditor(`${TABLE}<p>after</p>`);
        const cells = content.querySelectorAll('td');
        const a1 = must(cells[0], 'a1');
        const a2 = must(cells[2], 'a2');
        a1.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 }));
        a2.dispatchEvent(
            new MouseEvent('pointerdown', { bubbles: true, button: 0, shiftKey: true }),
        );
        caretIn(a1);
        document.dispatchEvent(new Event('selectionchange'));
        await frames();
        button('Table', must(document.querySelector('.erag-menubar'), 'the menu bar')).click();
        await frames();
        // The menu took the focus, and jsdom moved the selection with it. A browser
        // leaves the selection in the editor, so it is put back as it was.
        caretIn(a1);
        document.dispatchEvent(new Event('selectionchange'));
        await frames();
        const merge = button('Merge cells');
        expect(merge.getAttribute('aria-disabled')).toBe('false');
        merge.click();
        await frames();
        const first = must(content.querySelector('td'), 'the first cell');
        expect(first.rowSpan).toBe(2);
        expect(first.colSpan).toBe(1);
        expect(first.textContent).toBe('a1a2');
        expect([...content.querySelectorAll('td')].map((cell) => cell.textContent)).toEqual([
            'a1a2',
            'b1',
            'b2',
        ]);
    });
});

describe('N18: Split cell', () => {
    it('splits a cell that spans two rows', () => {
        const root = rootWith(
            '<table><tbody><tr><td rowspan="2">a</td><td>b1</td></tr><tr><td>b2</td></tr></tbody></table>',
        );
        caretIn(must(root.querySelector('td'), 'the cell'));
        expect(executeTableCommand(root, 'splitCell')).toBe(true);
        const rows = root.querySelectorAll('tr');
        expect(must(rows[0]?.firstElementChild, 'the cell').getAttribute('rowspan')).toBe('1');
        expect([...must(rows[1], 'the second row').cells].map((cell) => cell.textContent)).toEqual([
            '',
            'b2',
        ]);
    });

    it('puts the new cell under the split one when it is not in the first column', () => {
        const root = rootWith(
            '<table><tbody><tr><td>a1</td><td rowspan="2">b</td><td>c1</td></tr><tr><td>a2</td><td>c2</td></tr></tbody></table>',
        );
        caretIn(must(root.querySelectorAll('td')[1], 'the cell'));
        expect(executeTableCommand(root, 'splitCell')).toBe(true);
        expect(
            [...must(root.querySelectorAll('tr')[1], 'the second row').cells].map(
                (cell) => cell.textContent,
            ),
        ).toEqual(['a2', '', 'c2']);
    });

    it('still splits a cell that spans columns', () => {
        const root = rootWith('<table><tbody><tr><td colspan="2">a</td></tr></tbody></table>');
        caretIn(must(root.querySelector('td'), 'the cell'));
        expect(executeTableCommand(root, 'splitCell')).toBe(true);
        expect(root.querySelectorAll('td')).toHaveLength(2);
    });
});

describe('N19: a dialog refuses a value over the limit of the document', () => {
    it('has the limits the document has', () => {
        expect(MAX_URL_LENGTH).toBe(DEFAULT_DOC_LIMITS.maxUrlLength);
        expect(MAX_TEXT_LENGTH).toBe(DEFAULT_DOC_LIMITS.maxTextLength);
    });

    async function saveLink(
        url: string,
        text: string,
    ): Promise<{ saved: unknown[]; alert: string }> {
        const saved: unknown[] = [];
        mountComponent(LinkDialog, {
            initial: { url: '', text: '', title: '', target: '_self' },
            allowRelative: false,
            canUnlink: false,
            onSave: (value: unknown) => saved.push(value),
        });
        await nextTick();
        await type(field('URL'), url);
        await type(field('Text to display'), text);
        button('Save').click();
        await nextTick();
        return {
            saved,
            alert: document.querySelector('[role="alert"]')?.textContent?.trim() ?? '',
        };
    }

    it('Link: an address of 2100 characters is refused with the limit named', async () => {
        const { saved, alert } = await saveLink(`https://example.com/${'a'.repeat(2080)}`, 'link');
        expect(saved).toEqual([]);
        expect(alert).toContain('The URL');
        expect(alert).toContain('2048');
    });

    it('Link: a text over 100000 characters is refused with the limit named', async () => {
        const { saved, alert } = await saveLink('https://example.com/', 'a'.repeat(100001));
        expect(saved).toEqual([]);
        expect(alert).toContain('The text to display');
        expect(alert).toContain('100000');
    });

    it('Link: an address and a text at the limit are saved', async () => {
        const url = `https://example.com/${'a'.repeat(2048 - 20)}`;
        expect(url.length).toBe(2048);
        const { saved, alert } = await saveLink(url, 'a'.repeat(100000));
        expect(alert).toBe('');
        expect(saved).toHaveLength(1);
    });
});

describe('N19 and N20: the Media dialog', () => {
    async function saveMedia(
        fill: Record<string, string>,
    ): Promise<{ saved: unknown[]; error: string }> {
        const saved: unknown[] = [];
        mountComponent(MediaDialog, {
            allowRelative: true,
            onSave: (value: unknown) => saved.push(value),
        });
        await nextTick();
        for (const [label, value] of Object.entries(fill)) await type(field(label), value);
        button('Save').click();
        await nextTick();
        return {
            saved,
            error: document.querySelector('.erag-field__error')?.textContent?.trim() ?? '',
        };
    }

    it('offers video and audio, and no embedded frame', async () => {
        mountComponent(MediaDialog, { allowRelative: true });
        await nextTick();
        const offered = [...field('Media type').querySelectorAll('option')].map((one) => one.value);
        expect(offered).toEqual(['video', 'audio']);
    });

    it('refuses an http address, which the document does not keep', async () => {
        const { saved, error } = await saveMedia({ 'Source URL': 'http://example.com/a.mp4' });
        expect(saved).toEqual([]);
        expect(error).toContain('Source URL');
        expect(error).toContain('HTTPS');
    });

    it('refuses an http poster', async () => {
        const { saved, error } = await saveMedia({
            'Source URL': 'https://example.com/a.mp4',
            'Poster image': 'http://example.com/a.jpg',
        });
        expect(saved).toEqual([]);
        expect(error).toContain('Poster image');
    });

    it('refuses an address over the limit with the limit named', async () => {
        const { saved, error } = await saveMedia({
            'Source URL': `https://example.com/${'a'.repeat(2080)}.mp4`,
        });
        expect(saved).toEqual([]);
        expect(error).toContain('2048');
    });

    it('saves an https address and a relative one', async () => {
        expect((await saveMedia({ 'Source URL': 'https://example.com/a.mp4' })).saved).toHaveLength(
            1,
        );
        document.body.innerHTML = '';
        expect((await saveMedia({ 'Source URL': '/media/a.mp4' })).saved).toHaveLength(1);
    });
});

describe('N11: Paste and Paste as plain text in the Edit menu', () => {
    const noNative = (): boolean => false;

    function clipboard(value: unknown): void {
        Object.defineProperty(navigator, 'clipboard', { value, configurable: true });
    }

    function htmlItem(html: string, text: string): unknown {
        const blobs: Record<string, string> = { 'text/html': html, 'text/plain': text };
        return {
            types: Object.keys(blobs),
            getType: async (kind: string) => ({ text: async () => blobs[kind] ?? '' }),
        };
    }

    it('says so when the browser gives no clipboard and the editor copied nothing', async () => {
        clipboard({
            read: async () => Promise.reject(new DOMException('denied', 'NotAllowedError')),
            readText: async () => Promise.reject(new DOMException('denied', 'NotAllowedError')),
        });
        const root = rootWith('<p>alpha</p>');
        caretIn(must(root.querySelector('p'), 'the paragraph'));
        const blocked = vi.fn();
        const done = await executeClipboardCommand(root, 'paste', noNative, {
            clean: (html) => html,
            onBlocked: blocked,
        });
        expect(done).toBe(false);
        expect(blocked).toHaveBeenCalledTimes(1);
        expect(root.innerHTML).toBe('<p>alpha</p>');
    });

    it('Paste keeps the formatting when the clipboard can be read', async () => {
        clipboard({
            read: async () => [htmlItem('<strong>bold</strong> text', 'bold text')],
            readText: async () => 'bold text',
        });
        const root = rootWith('<p>alpha</p>');
        caretIn(must(root.querySelector('p'), 'the paragraph'));
        const blocked = vi.fn();
        await executeClipboardCommand(root, 'paste', noNative, {
            clean: (html) => html,
            onBlocked: blocked,
        });
        expect(blocked).not.toHaveBeenCalled();
        expect(root.innerHTML).toBe('<p><strong>bold</strong> textalpha</p>');
    });

    it('Paste as plain text pastes the text only', async () => {
        clipboard({
            read: async () => [htmlItem('<strong>bold</strong> text', 'bold text')],
            readText: async () => 'bold text',
        });
        const root = rootWith('<p>alpha</p>');
        caretIn(must(root.querySelector('p'), 'the paragraph'));
        await executeClipboardCommand(root, 'pasteText', noNative, { clean: (html) => html });
        expect(root.innerHTML).toBe('<p>bold textalpha</p>');
    });

    it('the editor shows the message, and takes it away at the next input', async () => {
        clipboard({
            read: async () => Promise.reject(new DOMException('denied', 'NotAllowedError')),
            readText: async () => Promise.reject(new DOMException('denied', 'NotAllowedError')),
        });
        const content = await mountEditor('<p>alpha</p>');
        caretIn(must(content.querySelector('p'), 'the paragraph'));
        document.dispatchEvent(new Event('selectionchange'));
        await frames();
        expect(document.querySelector('.erag-editor__notice')).toBeNull();
        button('Edit', must(document.querySelector('.erag-menubar'), 'the menu bar')).click();
        await frames();
        button('Paste').click();
        await frames();
        const notice = must(document.querySelector('.erag-editor__notice'), 'the notice');
        expect(notice.getAttribute('role')).toBe('alert');
        expect(notice.textContent).toContain(PASTE_BLOCKED_MESSAGE);
        expect(PASTE_BLOCKED_MESSAGE).toContain('Ctrl+V');
        content.dispatchEvent(new Event('input', { bubbles: true }));
        await nextTick();
        expect(document.querySelector('.erag-editor__notice')).toBeNull();
    });
});
