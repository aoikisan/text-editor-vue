// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createApp, h, nextTick, shallowRef, type App } from 'vue';
import Editor from '../src/components/Editor.vue';
import {
    HISTORY_LIMIT,
    TYPING_PAUSE_MS,
    useEditorHistory,
} from '../src/composables/useEditorHistory';
import type { EditorInit } from '../src/types';

// One undo history, the frontend plan's step 6: a quick action, the settings panel and a
// popin change the DOM directly, and Ctrl+Z takes them back in order with typed text.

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
// Each dialog is its own file, loaded the first time it opens, and the first load can
// take longer than settle() waits on a busy machine. Loading them all once here leaves
// the tests to wait for the editor, not for the module loader.
beforeAll(async () => {
    const dialogs = import.meta.glob('../src/components/dialogs/*.vue');
    if (!Object.keys(dialogs).length) throw new Error('no dialog files were found to load');
    await Promise.all(Object.values(dialogs).map((load) => load()));
});

async function settle(): Promise<void> {
    await nextTick();
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 40));
}

interface Mounted {
    host: HTMLElement;
    shell: HTMLElement;
    content: HTMLElement;
    published: string[];
}

async function mountEditor(html: string, init?: EditorInit): Promise<Mounted> {
    const host = document.createElement('div');
    document.body.append(host);
    const published: string[] = [];
    const app = createApp(Editor, {
        modelValue: html,
        init,
        'onUpdate:modelValue': (value: string) => published.push(value),
    });
    app.mount(host);
    apps.push(app);
    await settle();
    const shell = host.querySelector<HTMLElement>('.erag-editor');
    const content = host.querySelector<HTMLElement>('[role="textbox"]');
    if (!shell || !content) throw new Error('the editor did not render');
    return { host, shell, content, published };
}

async function caretIn(content: HTMLElement, element: Element, offset = 0): Promise<void> {
    const text = [...element.childNodes].find((node) => node.nodeType === Node.TEXT_NODE);
    content.focus();
    const range = document.createRange();
    range.setStart(text ?? element, offset);
    range.collapse(true);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    content.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    document.dispatchEvent(new Event('selectionchange'));
    await settle();
}

/** Types as the browser does: the text changes, then an input event says how. */
async function typeInto(content: HTMLElement, element: Element, text: string): Promise<void> {
    element.append(text);
    content.dispatchEvent(
        new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }),
    );
    await settle();
}

async function press(content: HTMLElement, key: string, shift = false): Promise<void> {
    content.dispatchEvent(
        new KeyboardEvent('keydown', {
            key,
            ctrlKey: true,
            shiftKey: shift,
            bubbles: true,
            cancelable: true,
        }),
    );
    await settle();
}

function click(element: Element | null, what: string): void {
    if (!element) throw new Error(`no ${what}`);
    element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    (element as HTMLElement).click();
}

describe('Ctrl+Z in the editor', () => {
    it('takes back a settings panel change, then the typing before it, in order', async () => {
        const { host, content, published } = await mountEditor(
            '<div class="notification"><p>Note</p></div>',
            { bulmaParts: true },
        );
        const note = content.querySelector('.notification p') as Element;
        await caretIn(content, note, 4);
        await typeInto(content, note, ' typed');
        click(host.querySelector('[data-erag-bulma-color="info"]'), 'the info swatch');
        await settle();
        expect(content.querySelector('.notification')?.className).toBe('notification is-info');

        await press(content, 'z');
        expect(content.innerHTML).toBe('<div class="notification"><p>Note typed</p></div>');
        await press(content, 'z');
        expect(content.innerHTML).toBe('<div class="notification"><p>Note</p></div>');
        expect(published.at(-1)).toBe('<div class="notification"><p>Note</p></div>');

        await press(content, 'z', true);
        expect(content.innerHTML).toBe('<div class="notification"><p>Note typed</p></div>');
        await press(content, 'y');
        expect(content.querySelector('.notification')?.className).toBe('notification is-info');
    });

    it('takes back a quick action that changes a class', async () => {
        const { content } = await mountEditor('<p>A paragraph</p>', { quickActions: 'static' });
        await caretIn(content, content.querySelector('p') as Element, 2);
        click(document.querySelector('[data-erag-quick="lead"]'), 'the Lead quick action');
        await settle();
        expect(content.querySelector('p')?.classList.contains('is-size-5')).toBe(true);
        await press(content, 'z');
        expect(content.innerHTML).toBe('<p>A paragraph</p>');
    });

    it('takes back a change made in a popin', async () => {
        const { content } = await mountEditor('<p><img src="https://a.test/i.png" alt="old"></p>');
        content.querySelector('img')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await settle();
        click(
            document.querySelector('button[aria-label="Alternative text and size"]'),
            'the Alt button',
        );
        await settle();
        const popin = document.querySelector('[data-erag-popin]');
        const alt = popin?.querySelector('input');
        if (!popin || !alt) throw new Error('the image popin did not open');
        alt.value = 'new';
        alt.dispatchEvent(new Event('input'));
        [...popin.querySelectorAll('button')]
            .find((b) => b.textContent?.trim() === 'Apply')
            ?.click();
        await settle();
        expect(content.querySelector('img')?.getAttribute('alt')).toBe('new');
        await press(content, 'z');
        expect(content.querySelector('img')?.getAttribute('alt')).toBe('old');
    });

    it('puts the caret back where the undone change was made', async () => {
        const { content } = await mountEditor('<p>One</p><p>Two</p>');
        const second = content.querySelectorAll('p')[1] as Element;
        await caretIn(content, second, 3);
        await typeInto(content, second, '!');
        await caretIn(content, content.querySelector('p') as Element, 0);
        await press(content, 'z');
        const anchor = window.getSelection()?.anchorNode;
        expect(content.innerHTML).toBe('<p>One</p><p>Two</p>');
        expect(anchor && content.querySelectorAll('p')[1]?.contains(anchor)).toBe(true);
    });

    it('is the history the toolbar shows: Undo is off until there is a change', async () => {
        const { shell, content } = await mountEditor('<p>Text</p>');
        const undo = shell.querySelector<HTMLButtonElement>('button[aria-label="Undo"]');
        const redo = shell.querySelector<HTMLButtonElement>('button[aria-label="Redo"]');
        if (!undo || !redo) throw new Error('no Undo or Redo button');
        expect([undo.disabled, redo.disabled]).toEqual([true, true]);
        await caretIn(content, content.querySelector('p') as Element, 4);
        await typeInto(content, content.querySelector('p') as Element, '!');
        expect([undo.disabled, redo.disabled]).toEqual([false, true]);
        undo.click();
        await settle();
        expect(content.innerHTML).toBe('<p>Text</p>');
        expect([undo.disabled, redo.disabled]).toEqual([true, false]);
    });

    it("takes the browser's own undo in place of it", async () => {
        const { content } = await mountEditor('<p>Text</p>');
        await caretIn(content, content.querySelector('p') as Element, 4);
        await typeInto(content, content.querySelector('p') as Element, '!');
        const event = new InputEvent('beforeinput', {
            inputType: 'historyUndo',
            bubbles: true,
            cancelable: true,
        });
        content.dispatchEvent(event);
        await settle();
        expect(event.defaultPrevented).toBe(true);
        expect(content.innerHTML).toBe('<p>Text</p>');
    });

    it('starts again when the value is set from outside', async () => {
        const host = document.createElement('div');
        document.body.append(host);
        const value = shallowRef('<p>First</p>');
        const app = createApp({
            setup: () => () =>
                h(Editor, {
                    modelValue: value.value,
                    'onUpdate:modelValue': (next: string) => (value.value = next),
                }),
        });
        app.mount(host);
        apps.push(app);
        await settle();
        const content = host.querySelector<HTMLElement>('[role="textbox"]') as HTMLElement;
        await caretIn(content, content.querySelector('p') as Element, 5);
        await typeInto(content, content.querySelector('p') as Element, '!');
        value.value = '<p>Second</p>';
        await settle();
        await press(content, 'z');
        expect(content.innerHTML).toBe('<p>Second</p>');
    });
});

describe('the history on its own', () => {
    function setup() {
        const root = document.createElement('div');
        document.body.append(root);
        let clock = 0;
        const history = useEditorHistory(shallowRef(root), () => clock);
        const tick = (ms: number): void => {
            clock += ms;
        };
        history.reset('<p>a</p>');
        return { root, history, tick };
    }

    it('keeps a run of typing as one step, and a pause starts the next', () => {
        const { root, history, tick } = setup();
        history.record('<p>ab</p>', 'insertText');
        tick(100);
        history.record('<p>abc</p>', 'insertText');
        tick(TYPING_PAUSE_MS + 1);
        history.record('<p>abcd</p>', 'insertText');
        expect(history.undo()).toBe(true);
        expect(root.innerHTML).toBe('<p>abc</p>');
        expect(history.undo()).toBe(true);
        expect(root.innerHTML).toBe('<p>a</p>');
        expect(history.undo()).toBe(false);
    });

    it('does not join typing to a change of another kind', () => {
        const { root, history } = setup();
        history.record('<p>ab</p>', 'insertText');
        history.record('<p class="x">ab</p>');
        history.record('<p class="x">abc</p>', 'insertText');
        history.undo();
        expect(root.innerHTML).toBe('<p class="x">ab</p>');
        history.undo();
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('drops what was undone when a new change is made', () => {
        const { root, history } = setup();
        history.record('<p>b</p>');
        history.undo();
        history.record('<p>c</p>');
        expect(history.redo()).toBe(false);
        expect(history.canRedo.value).toBe(false);
        history.undo();
        expect(root.innerHTML).toBe('<p>a</p>');
    });

    it('ignores a state that is the current one', () => {
        const { history } = setup();
        history.record('<p>a</p>');
        expect(history.canUndo.value).toBe(false);
    });

    it(`keeps the last ${HISTORY_LIMIT} states`, () => {
        const { root, history } = setup();
        for (let step = 1; step <= HISTORY_LIMIT + 5; step += 1) history.record(`<p>${step}</p>`);
        let undone = 0;
        while (history.undo()) undone += 1;
        expect(undone).toBe(HISTORY_LIMIT - 1);
        expect(root.innerHTML).toBe('<p>6</p>');
    });
});
