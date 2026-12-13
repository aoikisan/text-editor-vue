// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, nextTick, type App } from 'vue';
import { toggleList } from '../src/commands/listCommands';
import Editor from '../src/components/Editor.vue';

// Two faults measured on 1.8.0 in Chrome: the list buttons opened their style menu
// instead of making a list, and a paste right after a caret move went to the selection
// the editor saved before the move. Every test here failed before its fix.

class NoResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
}
globalThis.ResizeObserver ??= NoResizeObserver as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= function scrollIntoView(): void {};

const apps: App[] = [];
const nativeExecCommand = Reflect.get(document, 'execCommand');

afterEach(() => {
    while (apps.length) apps.pop()?.unmount();
    document.body.innerHTML = '';
    Reflect.set(document, 'execCommand', nativeExecCommand);
});

function must<T>(value: T | null | undefined, what: string): T {
    if (value === null || value === undefined) throw new Error(`not found: ${what}`);
    return value;
}

async function frames(): Promise<void> {
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 40));
    await nextTick();
}

async function mountEditor(html: string): Promise<HTMLElement> {
    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp(Editor, { modelValue: html });
    app.mount(host);
    apps.push(app);
    await nextTick();
    const content = must(host.querySelector<HTMLElement>('[role="textbox"]'), 'the textbox');
    // jsdom collapses the selection when an element that was not focused takes the
    // focus; a browser does not. Focused first, so a later focus changes nothing.
    content.focus();
    return content;
}

function toolbarButton(label: string): HTMLButtonElement {
    return must(
        document.querySelector<HTMLButtonElement>(`.erag-toolbar button[aria-label="${label}"]`),
        `the toolbar button "${label}"`,
    );
}

function caretAt(node: Node, offset: number): void {
    const range = document.createRange();
    range.setStart(node, offset);
    range.collapse(true);
    const selection = must(window.getSelection(), 'a selection');
    selection.removeAllRanges();
    selection.addRange(range);
}

/**
 * What Chrome does, measured on 2026-12-10 in an empty editor: insertUnorderedList and
 * insertOrderedList leave the list in the root with the caret on the root before it, and
 * formatBlock p then wraps what is at the caret, the list included, in a paragraph.
 */
function chromeCommands(root: HTMLElement, calls: string[]) {
    return (command: string): boolean => {
        calls.push(command);
        if (/^insert(Un)?orderedList$/.test(command)) {
            const tag = command === 'insertOrderedList' ? 'ol' : 'ul';
            root.innerHTML = `<${tag}><li><br></li></${tag}>`;
            caretAt(root, 0);
        } else if (command === 'formatBlock') {
            const paragraph = document.createElement('p');
            paragraph.append(...root.childNodes);
            root.append(paragraph);
        }
        return true;
    };
}

describe('N23: Bulleted list and Numbered list in the toolbar', () => {
    // Rewritten 2026-12-13, step 7 of the frontend plan: the editor writes the list itself,
    // so the test reads the list it made instead of the browser command it called.
    it.each([
        ['Bulleted list', 'ul'],
        ['Numbered list', 'ol'],
    ])('%s makes a list at once and leaves the focus in the editor', async (label, tag) => {
        const content = await mountEditor('');
        caretAt(content, 0);
        toolbarButton(label).click();
        await frames();
        expect(content.innerHTML).toBe(`<${tag}><li><br></li></${tag}>`);
        expect(document.querySelector('.erag-list-style-menu')).toBeNull();
        expect(document.activeElement).toBe(content);
    });

    it('a list made on an empty editor is not inside a paragraph, and the caret is in its item', async () => {
        const content = await mountEditor('');
        Reflect.set(document, 'execCommand', chromeCommands(content, []));
        caretAt(content, 0);
        toolbarButton('Bulleted list').click();
        await frames();
        expect(content.innerHTML).toBe('<ul><li><br></li></ul>');
        const anchor = must(window.getSelection()?.anchorNode, 'the caret');
        expect(must(content.querySelector('li'), 'the item').contains(anchor)).toBe(true);
    });

    it('the same, from toggleList itself', () => {
        document.body.innerHTML = '<div contenteditable="true" tabindex="0"></div>';
        const root = document.body.firstElementChild as HTMLElement;
        root.focus();
        caretAt(root, 0);
        toggleList(root, 'ul', chromeCommands(root, []));
        expect(root.innerHTML).toBe('<ul><li><br></li></ul>');
    });

    // Rewritten 2026-12-13, step 7 of the frontend plan: the editor writes the list itself,
    // so the loose text goes straight into the item and no browser command is called.
    it('loose text in the root goes into the item, with no browser command', () => {
        document.body.innerHTML = '<div contenteditable="true" tabindex="0">alpha</div>';
        const root = document.body.firstElementChild as HTMLElement;
        root.focus();
        caretAt(must(root.firstChild, 'the text'), 2);
        const calls: string[] = [];
        toggleList(root, 'ul', (command) => {
            calls.push(command);
            return true;
        });
        expect(root.innerHTML).toBe('<ul><li>alpha</li></ul>');
        expect(calls).toEqual([]);
    });

    it.each([
        ['Bulleted list styles', 'Circle bullets'],
        ['Numbered list styles', 'Lower roman'],
    ])('the arrow "%s" opens the styles', async (label, option) => {
        await mountEditor('<p>alpha</p>');
        const arrow = toolbarButton(label);
        expect(arrow.getAttribute('aria-expanded')).toBe('false');
        arrow.click();
        await frames();
        const menu = must(document.querySelector('.erag-list-style-menu'), 'the style menu');
        expect(menu.querySelector(`[aria-label="${option}"]`)).not.toBeNull();
        expect(arrow.getAttribute('aria-expanded')).toBe('true');
    });
});

describe('N22: a paste right after a caret move', () => {
    function paste(content: HTMLElement, text: string): Event {
        const event = new Event('paste', { bubbles: true, cancelable: true });
        Object.defineProperty(event, 'clipboardData', {
            value: { files: [], getData: (kind: string) => (kind === 'text/plain' ? text : '') },
        });
        content.dispatchEvent(event);
        return event;
    }

    it('goes where the caret is, not on the selection the editor saved before', async () => {
        const content = await mountEditor('<p>alpha beta gamma</p>');
        const text = must(content.querySelector('p')?.firstChild, 'the text');
        const range = document.createRange();
        range.selectNodeContents(content);
        const selection = must(window.getSelection(), 'a selection');
        selection.removeAllRanges();
        selection.addRange(range);
        document.dispatchEvent(new Event('selectionchange'));
        await frames();
        // End, and the paste before the next frame: the editor has not saved the caret.
        caretAt(text, 16);
        paste(content, 'X');
        await nextTick();
        expect(content.innerHTML).toBe('<p>alpha beta gammaX</p>');
    });

    it("uses the saved selection when the browser's selection is outside the editor", async () => {
        const content = await mountEditor('<p>alpha beta gamma</p>');
        const text = must(content.querySelector('p')?.firstChild, 'the text');
        caretAt(text, 5);
        document.dispatchEvent(new Event('selectionchange'));
        await frames();
        const outside = document.createElement('p');
        outside.textContent = 'outside';
        document.body.append(outside);
        caretAt(must(outside.firstChild, 'the outside text'), 3);
        paste(content, 'X');
        await nextTick();
        expect(content.innerHTML).toBe('<p>alphaX beta gamma</p>');
        expect(outside.textContent).toBe('outside');
    });
});
