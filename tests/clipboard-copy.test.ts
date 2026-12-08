// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, nextTick, type App } from 'vue';
import Editor from '../src/components/Editor.vue';

// Left to itself, the browser copies the selection with the computed style of the page:
// its color, its background and its size on every run. The editor puts the selection's
// own HTML on the clipboard instead, so a paste inside the editor adds nothing.
let app: App | null = null;

// jsdom has no ResizeObserver, and the editor makes one when it mounts.
class NoResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
}
globalThis.ResizeObserver ??= NoResizeObserver as unknown as typeof ResizeObserver;

afterEach(() => {
    app?.unmount();
    app = null;
    document.body.innerHTML = '';
});

async function mount(html: string): Promise<HTMLElement> {
    const host = document.createElement('div');
    document.body.append(host);
    app = createApp(Editor, { modelValue: html });
    app.mount(host);
    await nextTick();
    const content = host.querySelector<HTMLElement>('[role="textbox"]');
    if (!content) throw new Error('the editor has no element with role textbox');
    return content;
}

function select(start: Node, startOffset: number, end: Node, endOffset: number): void {
    const range = document.createRange();
    range.setStart(start, startOffset);
    range.setEnd(end, endOffset);
    const selection = window.getSelection();
    if (!selection) throw new Error('no selection in this DOM');
    selection.removeAllRanges();
    selection.addRange(range);
}

interface Sent {
    event: Event;
    data: Record<string, string>;
}

function send(content: HTMLElement, type: 'copy' | 'cut'): Sent {
    const data: Record<string, string> = {};
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', {
        value: { setData: (format: string, value: string) => (data[format] = value) },
    });
    content.dispatchEvent(event);
    return { event, data };
}

describe.each(['copy', 'cut'] as const)('%s inside the editor', (type) => {
    it('puts the HTML of the selected blocks on the clipboard, with no style added', async () => {
        const content = await mount('<p>alpha <strong>beta</strong> gamma</p>');
        select(content, 0, content, content.childNodes.length);
        const { event, data } = send(content, type);
        expect(event.defaultPrevented).toBe(true);
        expect(data['text/html']).toBe('<p>alpha <strong>beta</strong> gamma</p>');
        expect(data['text/plain']).toBe('alpha beta gamma');
        expect(data['text/html']).not.toMatch(/style=|color|font-size|background/);
    });

    it('keeps the formatting of text selected inside a formatted run', async () => {
        const content = await mount('<p>alpha <strong><em>beta delta</em></strong> gamma</p>');
        const text = content.querySelector('em')?.firstChild;
        if (!text) throw new Error('the editor did not keep the em element');
        select(text, 0, text, 4);
        const { data } = send(content, type);
        expect(data['text/html']).toBe('<strong><em>beta</em></strong>');
        expect(data['text/plain']).toBe('beta');
    });

    it('leaves the clipboard alone when nothing is selected', async () => {
        const content = await mount('<p>alpha</p>');
        const text = content.querySelector('p')?.firstChild;
        if (!text) throw new Error('the editor has no paragraph text');
        select(text, 2, text, 2);
        const { event, data } = send(content, type);
        expect(event.defaultPrevented).toBe(false);
        expect(data).toEqual({});
    });
});

describe('paste inside the editor', () => {
    // What Chrome on Windows hands a paste for HTML that a copy event set, measured.
    const wrapped = (html: string): string =>
        `<html>\r\n<body>\r\n<!--StartFragment-->${html}<!--EndFragment-->\r\n</body>\r\n</html>`;

    function paste(content: HTMLElement, html: string): void {
        const event = new Event('paste', { bubbles: true, cancelable: true });
        Object.defineProperty(event, 'clipboardData', {
            value: { files: [], getData: (format: string) => (format === 'text/html' ? html : '') },
        });
        content.dispatchEvent(event);
    }

    function textNodes(content: HTMLElement): string[] {
        const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
        const texts: string[] = [];
        while (walker.nextNode()) texts.push(walker.currentNode.textContent ?? '');
        return texts;
    }

    it('stores what is between the fragment marks, and no line break around them', async () => {
        const content = await mount('<p>alpha</p>');
        const text = content.querySelector('p')?.firstChild;
        if (!text) throw new Error('the editor has no paragraph text');
        select(text, 5, text, 5);
        paste(content, wrapped('<strong>beta</strong>'));
        expect(content.innerHTML).toBe('<p>alpha<strong>beta</strong></p>');
        const texts = textNodes(content);
        expect(texts.length).toBeGreaterThan(0);
        expect(texts.filter((value) => value.trim() === '' && /[\r\n]/.test(value))).toEqual([]);
    });

    it('stores HTML that has no fragment marks as it is', async () => {
        const content = await mount('<p>alpha</p>');
        const text = content.querySelector('p')?.firstChild;
        if (!text) throw new Error('the editor has no paragraph text');
        select(text, 5, text, 5);
        paste(content, '<em>beta</em>');
        expect(content.innerHTML).toBe('<p>alpha<em>beta</em></p>');
    });
});

describe('cut inside the editor', () => {
    it('takes the selected text out of a locked editor nowhere', async () => {
        const host = document.createElement('div');
        document.body.append(host);
        app = createApp(Editor, { modelValue: '<p>alpha beta</p>', readonly: true });
        app.mount(host);
        await nextTick();
        const content = host.querySelector<HTMLElement>('[role="textbox"]');
        const text = content?.querySelector('p')?.firstChild;
        if (!content || !text) throw new Error('the editor has no paragraph text');
        select(text, 0, text, 5);
        const { event } = send(content, 'cut');
        expect(event.defaultPrevented).toBe(true);
        expect(content.textContent).toBe('alpha beta');
    });
});
