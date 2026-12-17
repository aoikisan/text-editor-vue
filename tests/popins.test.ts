// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createApp, h, nextTick, ref, type App } from 'vue';
import Editor from '../src/components/Editor.vue';
import EditorPopin from '../src/components/dialogs/EditorPopin.vue';
import type { EditorInit } from '../src/types';

// The popins of the frontend plan, step 4: the small edits open at what they edit, not
// as a modal, and Escape closes each one with the focus back in the content.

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
    // Long enough for an animation frame, which places the image overlay.
    await new Promise((resolve) => setTimeout(resolve, 40));
}

async function mountEditor(
    html: string,
    init?: EditorInit,
): Promise<{ shell: HTMLElement; content: HTMLElement }> {
    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp(Editor, { modelValue: html, init });
    app.mount(host);
    apps.push(app);
    await settle();
    const shell = host.querySelector<HTMLElement>('.erag-editor');
    const content = host.querySelector<HTMLElement>('[role="textbox"]');
    if (!shell || !content) throw new Error('the editor did not render');
    return { shell, content };
}

/** Puts the caret inside the text of the first element matching `selector`. */
async function caretIn(content: HTMLElement, selector: string): Promise<void> {
    const text = content.querySelector(selector)?.firstChild;
    if (!text) throw new Error(`no text in ${selector}`);
    content.focus();
    const range = document.createRange();
    range.setStart(text, 1);
    range.collapse(true);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
    await settle();
}

function button(root: ParentNode, label: string): HTMLButtonElement {
    const found = root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
    if (!found) throw new Error(`no button labeled ${label}`);
    return found;
}

function popin(title: string): HTMLElement | null {
    return document.querySelector<HTMLElement>(`[data-erag-popin][aria-label="${title}"]`);
}

async function escapeFrom(element: Element): Promise<void> {
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settle();
}

describe('the link popin', () => {
    it('opens at the link, not as a modal, with the focus in its first field', async () => {
        const { shell, content } = await mountEditor(
            '<p><a href="https://a.test/">Link</a> text</p>',
        );
        await caretIn(content, 'a');
        button(shell, 'Insert link').click();
        await settle();
        const opened = popin('Insert/edit link');
        expect(opened).not.toBeNull();
        expect(document.querySelector('.erag-dialog-backdrop')).toBeNull();
        const url = opened?.querySelector('input');
        expect(url?.value).toBe('https://a.test/');
        expect(document.activeElement).toBe(url);
    });

    it('closes on Escape and gives the focus back to the content', async () => {
        const { shell, content } = await mountEditor('<p><a href="https://a.test/">Link</a></p>');
        await caretIn(content, 'a');
        button(shell, 'Insert link').click();
        await settle();
        const opened = popin('Insert/edit link');
        if (!opened) throw new Error('the link popin did not open');
        await escapeFrom(opened.querySelector('input') ?? opened);
        expect(popin('Insert/edit link')).toBeNull();
        expect(document.activeElement).toBe(content);
    });

    it('saves into the link it was opened at', async () => {
        const { shell, content } = await mountEditor('<p><a href="https://a.test/">Link</a></p>');
        await caretIn(content, 'a');
        button(shell, 'Insert link').click();
        await settle();
        const opened = popin('Insert/edit link');
        const url = opened?.querySelector('input');
        if (!opened || !url) throw new Error('the link popin did not open');
        url.value = 'https://b.test/';
        url.dispatchEvent(new Event('input'));
        [...opened.querySelectorAll('button')]
            .find((b) => b.textContent?.trim() === 'Save')
            ?.click();
        await settle();
        expect(content.querySelector('a')?.getAttribute('href')).toBe('https://b.test/');
        expect(popin('Insert/edit link')).toBeNull();
    });

    it('closes on a press outside it', async () => {
        const { shell, content } = await mountEditor('<p><a href="https://a.test/">Link</a></p>');
        await caretIn(content, 'a');
        button(shell, 'Insert link').click();
        await settle();
        document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        await settle();
        expect(popin('Insert/edit link')).toBeNull();
    });
});

describe("the toolbar's More row and a popin opened from it", () => {
    // Found by the full control run of 2026-12-15: the row closed on a press in the link
    // popin, where it stayed open for a press in the dialog the popin replaced.
    afterEach(() => {
        Reflect.deleteProperty(HTMLElement.prototype, 'getBoundingClientRect');
        Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth');
    });

    /** Gives each toolbar group a width and the toolbar room for two, so the rest overflow. */
    function narrowToolbar(): void {
        Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', {
            configurable: true,
            value(this: HTMLElement) {
                const width = this.hasAttribute('data-erag-toolbar-group-index') ? 100 : 0;
                return { width, height: 0, top: 0, left: 0, right: width, bottom: 0, x: 0, y: 0 };
            },
        });
        Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
            configurable: true,
            get(this: HTMLElement) {
                return this.classList.contains('erag-toolbar') ? 250 : 0;
            },
        });
    }

    const row = (): Element | null => document.querySelector('.erag-toolbar__overflow-row');

    it('stays open for a press in the popin, and closes for a press outside both', async () => {
        narrowToolbar();
        const { shell, content } = await mountEditor('<p><a href="https://a.test/">Link</a></p>');
        await caretIn(content, 'a');
        button(shell, 'More').click();
        await settle();
        expect(row()).not.toBeNull();
        button(row() as Element, 'Insert link').click();
        await settle();
        const opened = popin('Insert/edit link');
        const url = opened?.querySelector('input');
        if (!opened || !url) throw new Error('the link popin did not open');
        url.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        await settle();
        expect(row()).not.toBeNull();
        document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        await settle();
        expect(row()).toBeNull();
    });
});

describe("a quick action's color popin", () => {
    it('opens at the text and closes on Escape with the focus back', async () => {
        const { shell, content } = await mountEditor('<h2>Colored title</h2>', {
            quickActions: 'static',
        });
        await caretIn(content, 'h2');
        const bar = shell.querySelector('[aria-label$="quick actions"]');
        if (!bar) throw new Error('no quick actions bar');
        button(bar, 'Text color').click();
        await settle();
        const opened = popin('Text color');
        if (!opened) throw new Error('the color popin did not open');
        expect(document.querySelector('.erag-dialog-backdrop')).toBeNull();
        await escapeFrom(opened);
        expect(popin('Text color')).toBeNull();
        expect(document.activeElement).toBe(content);
    });
});

describe("a quick action's link popin", () => {
    it('opens from Add link and closes on Escape with the focus back', async () => {
        const { shell, content } = await mountEditor('<p>Plain text</p>', {
            quickActions: 'static',
        });
        await caretIn(content, 'p');
        const bar = shell.querySelector('[aria-label$="quick actions"]');
        if (!bar) throw new Error('no quick actions bar');
        button(bar, 'Add link').click();
        await settle();
        const opened = popin('Insert/edit link');
        if (!opened) throw new Error('the link popin did not open');
        expect(document.querySelector('.erag-dialog-backdrop')).toBeNull();
        await escapeFrom(opened);
        expect(popin('Insert/edit link')).toBeNull();
        expect(document.activeElement).toBe(content);
    });
});

describe('the cell popin', () => {
    it('opens from the table menu at the cell and closes on Escape', async () => {
        const { content } = await mountEditor(
            '<table><tbody><tr><td>One</td><td>Two</td></tr></tbody></table>',
        );
        await caretIn(content, 'td');
        content
            .querySelector('td')
            ?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
        await settle();
        const item = [...document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')].find(
            (element) => element.textContent?.trim() === 'Cell properties',
        );
        if (!item) throw new Error('the table menu has no Cell properties');
        item.click();
        await settle();
        const opened = popin('Cell properties');
        if (!opened) throw new Error('the cell popin did not open');
        await escapeFrom(opened);
        expect(popin('Cell properties')).toBeNull();
        expect(document.activeElement).toBe(content);
    });
});

describe('the image popin', () => {
    it('sets the alt text and size, and takes off a size left empty', async () => {
        const { content } = await mountEditor(
            '<p><img src="https://a.test/i.png" alt="old" width="10" height="20"></p>',
        );
        const image = content.querySelector('img');
        if (!image) throw new Error('no image');
        image.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await settle();
        button(document, 'Alternative text and size').click();
        await settle();
        const opened = popin('Image');
        if (!opened) throw new Error('the image popin did not open');
        const [alt, width, height] = [...opened.querySelectorAll('input')];
        if (!alt || !width || !height) throw new Error('the image popin has no fields');
        expect([alt.value, width.value, height.value]).toEqual(['old', '10', '20']);
        alt.value = 'A cat';
        alt.dispatchEvent(new Event('input'));
        width.value = '300';
        width.dispatchEvent(new Event('input'));
        height.value = '';
        height.dispatchEvent(new Event('input'));
        [...opened.querySelectorAll('button')]
            .find((b) => b.textContent?.trim() === 'Apply')
            ?.click();
        await settle();
        expect(image.getAttribute('alt')).toBe('A cat');
        expect(image.getAttribute('width')).toBe('300');
        expect(image.hasAttribute('height')).toBe(false);
    });

    it('refuses a size that is not whole pixels', async () => {
        const { content } = await mountEditor('<p><img src="https://a.test/i.png" alt=""></p>');
        content.querySelector('img')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await settle();
        button(document, 'Alternative text and size').click();
        await settle();
        const opened = popin('Image');
        const width = opened?.querySelectorAll('input')[1];
        if (!opened || !width) throw new Error('the image popin did not open');
        width.value = '12em';
        width.dispatchEvent(new Event('input'));
        [...opened.querySelectorAll('button')]
            .find((b) => b.textContent?.trim() === 'Apply')
            ?.click();
        await settle();
        expect(opened.querySelector('[role="alert"]')?.textContent).toContain('whole pixels');
        expect(content.querySelector('img')?.hasAttribute('width')).toBe(false);
    });
});

describe('the popin on its own', () => {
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
                          EditorPopin,
                          { title: 'Alone', anchor: opener, onClose: () => (open.value = false) },
                          { default: () => h('input') },
                      )
                    : null,
        });
        app.mount(host);
        apps.push(app);
        await settle();
        const opened = popin('Alone');
        if (!opened) throw new Error('the popin did not open');
        expect(document.activeElement).toBe(opened.querySelector('input'));
        await escapeFrom(opened);
        expect(popin('Alone')).toBeNull();
        expect(document.activeElement).toBe(opener);
    });
});

describe('a dialog that is not a small edit', () => {
    it('still opens as a modal', async () => {
        const { shell } = await mountEditor('<p>Text</p>');
        button(shell, 'Insert media').click();
        await settle();
        expect(document.querySelector('.erag-dialog-backdrop')).not.toBeNull();
        expect(document.querySelector('[data-erag-popin]')).toBeNull();
    });
});
