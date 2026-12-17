// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createApp, h, nextTick, ref, type App } from 'vue';
import Editor from '../src/components/Editor.vue';
import EditorDrawer from '../src/components/dialogs/EditorDrawer.vue';
import type { EditorInit } from '../src/types';

// The popouts of the frontend plan, step 5: the large tasks open in a drawer beside the
// content, which stays editable, and Escape gives the focus back.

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
    shell: HTMLElement;
    content: HTMLElement;
    wrap: HTMLElement;
}

async function mountEditor(html: string, init?: EditorInit): Promise<Mounted> {
    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp(Editor, { modelValue: html, init });
    app.mount(host);
    apps.push(app);
    await settle();
    const shell = host.querySelector<HTMLElement>('.erag-editor');
    const content = host.querySelector<HTMLElement>('[role="textbox"]');
    const wrap = host.querySelector<HTMLElement>('.erag-editor__content-wrap');
    if (!shell || !content || !wrap) throw new Error('the editor did not render');
    return { shell, content, wrap };
}

async function caretIn(content: HTMLElement, element: Element): Promise<void> {
    const text = [...element.childNodes].find((node) => node.nodeType === Node.TEXT_NODE);
    content.focus();
    const range = document.createRange();
    range.setStart(text ?? element, 0);
    range.collapse(true);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    content.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    document.dispatchEvent(new Event('selectionchange'));
    await settle();
}

function button(root: ParentNode, label: string): HTMLButtonElement {
    const found = root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
    if (!found) throw new Error(`no button labeled ${label}`);
    return found;
}

function drawer(title: string): HTMLElement | null {
    return document.querySelector<HTMLElement>(`[data-erag-drawer][aria-label="${title}"]`);
}

/**
 * Waits for a drawer that leaves through a transition, which takes it out a frame later.
 * Throws if it is still there after a second, so a drawer that stays open fails.
 */
async function leftBy(title: string): Promise<void> {
    for (let waited = 0; waited < 1000; waited += 20) {
        if (!drawer(title)) return;
        await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error(`the ${title} drawer is still open after a second`);
}

async function escapeFrom(element: Element): Promise<void> {
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settle();
}

describe.each([
    ['Source code', 'Source code'],
    ['Preview', 'Preview'],
])('the %s popout', (label, title) => {
    it('opens beside the content, not as a modal, and makes room for itself', async () => {
        const { shell, content, wrap } = await mountEditor('<p>Some text</p>');
        await caretIn(content, content.querySelector('p') as Element);
        button(shell, label).click();
        await settle();
        const opened = drawer(title);
        expect(opened).not.toBeNull();
        expect(opened?.parentElement).toBe(wrap);
        expect(document.querySelector('.erag-dialog-backdrop')).toBeNull();
        expect(wrap.classList.contains('erag-editor__content-wrap--drawer')).toBe(true);
        expect(content.getAttribute('contenteditable')).toBe('true');
    });

    it('closes on Escape and gives the focus back to the content', async () => {
        const { shell, content, wrap } = await mountEditor('<p>Some text</p>');
        await caretIn(content, content.querySelector('p') as Element);
        button(shell, label).click();
        await settle();
        const opened = drawer(title);
        if (!opened) throw new Error(`the ${title} drawer did not open`);
        await escapeFrom(opened.querySelector('textarea, button') ?? opened);
        expect(drawer(title)).toBeNull();
        expect(wrap.classList.contains('erag-editor__content-wrap--drawer')).toBe(false);
        expect(document.activeElement).toBe(content);
    });
});

describe('the source popout', () => {
    it('takes the focus in its text and still applies the source', async () => {
        const { shell, content } = await mountEditor('<p>Some text</p>');
        await caretIn(content, content.querySelector('p') as Element);
        button(shell, 'Source code').click();
        await settle();
        const opened = drawer('Source code');
        const source = opened?.querySelector('textarea');
        if (!opened || !source) throw new Error('the source drawer did not open');
        expect(document.activeElement).toBe(source);
        source.value = '<p>New <b>text</b></p>';
        source.dispatchEvent(new Event('input'));
        [...opened.querySelectorAll('button')]
            .find((b) => b.textContent?.trim() === 'Apply')
            ?.click();
        await settle();
        expect(content.innerHTML).toBe('<p>New <b>text</b></p>');
        expect(drawer('Source code')).toBeNull();
    });
});

describe('the find and replace popout', () => {
    it('opens beside the content and replaces in it', async () => {
        const { content, wrap } = await mountEditor('<p>alpha beta alpha</p>');
        await caretIn(content, content.querySelector('p') as Element);
        content.dispatchEvent(
            new KeyboardEvent('keydown', {
                key: 'f',
                ctrlKey: true,
                bubbles: true,
                cancelable: true,
            }),
        );
        await settle();
        const opened = drawer('Find and replace');
        if (!opened) throw new Error('the find and replace drawer did not open');
        expect(opened.parentElement).toBe(wrap);
        const [find, replace] = [
            ...opened.querySelectorAll<HTMLInputElement>('input[type="text"], input:not([type])'),
        ];
        if (!find || !replace) throw new Error('the find and replace drawer has no fields');
        expect(document.activeElement).toBe(find);
        find.value = 'alpha';
        find.dispatchEvent(new Event('input'));
        replace.value = 'gamma';
        replace.dispatchEvent(new Event('input'));
        await settle();
        [...opened.querySelectorAll('button')]
            .find((b) => b.textContent?.trim() === 'Replace all')
            ?.click();
        await settle();
        expect(content.textContent).toBe('gamma beta gamma');
        await escapeFrom(find);
        expect(drawer('Find and replace')).toBeNull();
        expect(document.activeElement).toBe(content);
    });
});

describe('the merge tags popout', () => {
    it('is the drawer, and Escape in it gives the focus back to where it opened', async () => {
        const { shell, content, wrap } = await mountEditor('<p>Dear</p>', {
            mergeTags: { items: [{ value: 'first_name', name: 'First name' }] },
        });
        await caretIn(content, content.querySelector('p') as Element);
        button(shell, 'Merge tag').click();
        await settle();
        const opened = drawer('Merge tags');
        if (!opened) throw new Error('the merge tags drawer did not open');
        expect(opened.parentElement).toBe(wrap);
        expect(opened.querySelector('.erag-drawer__title')?.textContent).toBe('Merge tag');
        // The caret stays in the content, where a tag is put.
        expect(document.activeElement).toBe(content);
        const tag = opened.querySelector<HTMLButtonElement>('.erag-merge-tag-sidebar__item-value');
        if (!tag) throw new Error('no merge tag in the drawer');
        tag.focus();
        await escapeFrom(tag);
        await leftBy('Merge tags');
        expect(document.activeElement).toBe(content);
    });

    it('closes from its close button', async () => {
        const { shell, content } = await mountEditor('<p>Dear</p>', {
            mergeTags: { items: [{ value: 'first_name' }] },
        });
        await caretIn(content, content.querySelector('p') as Element);
        button(shell, 'Merge tag').click();
        await settle();
        button(document, 'Close merge tags').click();
        await leftBy('Merge tags');
    });
});

describe('the Bulma settings popout', () => {
    it('is the drawer, and Escape in it puts the caret back in the part', async () => {
        const { content, wrap } = await mountEditor(
            '<div class="notification"><p>Note</p></div><p>After</p>',
            { bulmaParts: true },
        );
        const note = content.querySelector('.notification p') as Element;
        await caretIn(content, note);
        const panel = wrap.querySelector<HTMLElement>('[data-erag-drawer][data-erag-bulma-panel]');
        if (!panel) throw new Error('the settings drawer did not show');
        expect(panel.getAttribute('aria-label')).toBe('Notification settings');
        expect(panel.querySelector('.erag-drawer__header')).toBeNull();
        const first = panel.querySelector<HTMLElement>('select, input, button');
        if (!first) throw new Error('the settings drawer has no control');
        first.focus();
        await escapeFrom(first);
        expect(document.activeElement).toBe(content);
        const selection = window.getSelection();
        const anchor = selection?.anchorNode;
        const part = content.querySelector('.notification') as Element;
        expect(anchor && part.contains(anchor)).toBe(true);
        expect(selection?.isCollapsed).toBe(true);
    });
});

describe('the drawer on its own', () => {
    it('gives the focus back to where it was when it opened', async () => {
        const opener = document.createElement('button');
        document.body.append(opener);
        opener.focus();
        const open = ref(true);
        const host = document.createElement('div');
        document.body.append(host);
        const app = createApp({
            render: () =>
                open.value
                    ? h(
                          EditorDrawer,
                          { title: 'Alone', onClose: () => (open.value = false) },
                          { default: () => h('input') },
                      )
                    : null,
        });
        app.mount(host);
        apps.push(app);
        await settle();
        const opened = drawer('Alone');
        if (!opened) throw new Error('the drawer did not open');
        expect(document.activeElement).toBe(opened.querySelector('input'));
        await escapeFrom(opened);
        expect(drawer('Alone')).toBeNull();
        expect(document.activeElement).toBe(opener);
    });
});
