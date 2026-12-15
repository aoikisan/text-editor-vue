// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, nextTick, type App } from 'vue';
import Editor from '../src/components/Editor.vue';
import type { EditorInit } from '../src/types';

// Keyboard and screen readers, step 9 of the frontend plan: the toolbar is one tab stop
// with the arrow keys inside it, and every popin and popout has a name.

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
    Reflect.deleteProperty(HTMLElement.prototype, 'getBoundingClientRect');
    Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth');
});

async function settle(): Promise<void> {
    await nextTick();
    await nextTick();
    // Long enough for a dialog that is loaded on first open, and for an animation frame.
    await new Promise((resolve) => setTimeout(resolve, 60));
}

async function mountEditor(init?: EditorInit): Promise<HTMLElement> {
    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp(Editor, { modelValue: '<p>Hello world</p>', init });
    app.mount(host);
    apps.push(app);
    await settle();
    const shell = host.querySelector<HTMLElement>('.erag-editor');
    if (!shell) throw new Error('the editor did not render its shell');
    return shell;
}

function toolbar(root: ParentNode): HTMLElement {
    const found = root.querySelector<HTMLElement>('.erag-toolbar');
    if (!found) throw new Error('no toolbar is drawn');
    return found;
}

function content(shell: HTMLElement): HTMLElement {
    const found = shell.querySelector<HTMLElement>('[role="textbox"]');
    if (!found) throw new Error('the editor did not render its content');
    return found;
}

/** The buttons and selects of the toolbar itself, without those of an open menu. */
function controls(bar: HTMLElement): HTMLElement[] {
    const found = [...bar.querySelectorAll<HTMLElement>('button, select')].filter(
        (control) => !control.closest('.erag-toolbar__popover'),
    );
    if (!found.length) throw new Error('the toolbar has no controls');
    return found;
}

const enabled = (control: HTMLElement): boolean => !(control as HTMLButtonElement).disabled;
const name = (control: Element | null): string => control?.getAttribute('aria-label') ?? '';

/** The controls of the toolbar that the Tab key stops at. */
function stops(bar: HTMLElement): HTMLElement[] {
    return controls(bar).filter(
        (control) => enabled(control) && control.getAttribute('tabindex') !== '-1',
    );
}

/** What the Tab key stops at inside `root`, in document order. */
function tabOrder(root: ParentNode): string[] {
    const all = [
        ...root.querySelectorAll<HTMLElement>(
            'button, select, input, textarea, [contenteditable="true"], [tabindex]',
        ),
    ];
    if (!all.length) throw new Error('nothing in the editor takes focus');
    return all
        .filter((one) => enabled(one) && one.getAttribute('tabindex') !== '-1')
        .map((one) => {
            if (one.closest('.erag-toolbar')) return 'toolbar';
            if (one.closest('[role="menubar"]')) return 'menubar';
            if (one.getAttribute('role') === 'textbox') return 'content';
            return 'other';
        });
}

async function key(target: HTMLElement, pressed: string): Promise<KeyboardEvent> {
    const event = new KeyboardEvent('keydown', { key: pressed, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    await nextTick();
    return event;
}

function button(root: ParentNode, label: string): HTMLButtonElement {
    const found = root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
    if (!found) throw new Error(`no button labeled ${label}`);
    return found;
}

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

describe('the toolbar as one tab stop', () => {
    it('lets Tab stop at its first enabled control and at no other', async () => {
        const bar = toolbar(await mountEditor());
        const first = controls(bar).find(enabled);
        expect(controls(bar).length).toBeGreaterThan(10);
        expect(stops(bar)).toEqual([first]);
        expect(first?.getAttribute('tabindex')).toBe('0');
    });

    it('moves the focus and the tab stop with the right and left arrows', async () => {
        const bar = toolbar(await mountEditor());
        const live = controls(bar).filter(enabled);
        live[0].focus();
        const right = await key(live[0], 'ArrowRight');
        expect(right.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(live[1]);
        expect(stops(bar)).toEqual([live[1]]);
        await key(live[1], 'ArrowLeft');
        expect(document.activeElement).toBe(live[0]);
        expect(stops(bar)).toEqual([live[0]]);
    });

    it('goes to the ends with Home and End, and around them with the arrows', async () => {
        const bar = toolbar(await mountEditor());
        const live = controls(bar).filter(enabled);
        const last = live[live.length - 1];
        live[0].focus();
        await key(live[0], 'End');
        expect(document.activeElement).toBe(last);
        await key(last, 'ArrowRight');
        expect(document.activeElement).toBe(live[0]);
        await key(live[0], 'ArrowLeft');
        expect(document.activeElement).toBe(last);
        await key(last, 'Home');
        expect(document.activeElement).toBe(live[0]);
        expect(stops(bar)).toEqual([live[0]]);
    });

    it('skips a control that is disabled', async () => {
        const bar = toolbar(await mountEditor());
        const all = controls(bar);
        const undo = button(bar, 'Undo');
        expect(undo.disabled).toBe(true);
        const live = all.filter(enabled);
        const last = live[live.length - 1];
        last.focus();
        await key(last, 'ArrowRight');
        expect(document.activeElement).not.toBe(undo);
        expect(document.activeElement).toBe(live[0]);
    });

    it('leaves a key pressed with Alt or Ctrl to the control', async () => {
        const bar = toolbar(await mountEditor());
        const live = controls(bar).filter(enabled);
        live[0].focus();
        const event = new KeyboardEvent('keydown', {
            key: 'ArrowRight',
            altKey: true,
            bubbles: true,
            cancelable: true,
        });
        live[0].dispatchEvent(event);
        await nextTick();
        expect(event.defaultPrevented).toBe(false);
        expect(document.activeElement).toBe(live[0]);
    });

    it('leaves the arrow keys of an open menu to that menu', async () => {
        const bar = toolbar(await mountEditor());
        const lineHeight = button(bar, 'Line height');
        lineHeight.focus();
        await nextTick();
        expect(stops(bar)).toEqual([lineHeight]);
        lineHeight.click();
        await settle();
        const item = bar.querySelector<HTMLElement>(
            '.erag-toolbar__popover [role="menuitemradio"]',
        );
        if (!item) throw new Error('the line height menu did not open');
        await key(item, 'ArrowRight');
        expect(stops(bar)).toEqual([lineHeight]);
    });

    it('keeps one tab stop with the More row open, and reaches the row with the arrows', async () => {
        narrowToolbar();
        const bar = toolbar(await mountEditor());
        const more = button(bar, 'More');
        more.click();
        await settle();
        const row = bar.querySelector<HTMLElement>('.erag-toolbar__overflow-row');
        if (!row) throw new Error('the More row did not open');
        expect(stops(bar)).toHaveLength(1);
        more.focus();
        await key(more, 'ArrowRight');
        expect(row.contains(document.activeElement)).toBe(true);
        expect(stops(bar)).toEqual([document.activeElement]);
    });
});

describe('the focus order of each layout', () => {
    it('classic: every menu, then the toolbar once, then the content', async () => {
        const order = tabOrder(await mountEditor());
        const menus = order.filter((one) => one === 'menubar').length;
        expect(menus).toBeGreaterThan(0);
        expect(order.slice(0, menus + 2)).toEqual([
            ...Array<string>(menus).fill('menubar'),
            'toolbar',
            'content',
        ]);
        expect(order.filter((one) => one === 'toolbar')).toHaveLength(1);
    });

    it('compact: the toolbar once, then the content', async () => {
        const order = tabOrder(await mountEditor({ layout: 'compact' }));
        expect(order.slice(0, 2)).toEqual(['toolbar', 'content']);
        expect(order.filter((one) => one === 'toolbar')).toHaveLength(1);
    });

    it('panel: the toolbar once, before the content', async () => {
        const order = tabOrder(await mountEditor({ layout: 'panel' }));
        expect(order.filter((one) => one === 'toolbar')).toHaveLength(1);
        expect(order.indexOf('toolbar')).toBeLessThan(order.indexOf('content'));
        expect(order.indexOf('toolbar')).toBeGreaterThan(-1);
    });

    it('inline: the content alone, and the toolbar once when a selection shows it', async () => {
        const shell = await mountEditor({ layout: 'inline' });
        expect(tabOrder(shell)).toEqual(['content']);
        const text = content(shell).querySelector('p')?.firstChild;
        if (!text) throw new Error('the content has no text to select');
        content(shell).focus();
        const range = document.createRange();
        range.setStart(text, 0);
        range.setEnd(text, 5);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        document.dispatchEvent(new Event('selectionchange'));
        await settle();
        const bar = toolbar(shell);
        expect(bar.closest('[data-erag-inline-toolbar]')).not.toBeNull();
        expect(stops(bar)).toHaveLength(1);
    });
});

describe('the name of each popin and popout', () => {
    it('names the link popin as a dialog', async () => {
        const shell = await mountEditor();
        content(shell).focus();
        button(shell, 'Insert link').click();
        await settle();
        const popin = document.querySelector('[data-erag-popin]');
        if (!popin) throw new Error('the link popin did not open');
        expect(popin.getAttribute('role')).toBe('dialog');
        expect(name(popin)).toBe('Insert/edit link');
    });

    it.each([
        ['Source code', 'Source code'],
        ['Preview', 'Preview'],
    ])('names the popout that %s opens', async (label, title) => {
        const shell = await mountEditor();
        button(shell, label).click();
        await settle();
        const drawer = shell.querySelector('[data-erag-drawer]');
        if (!drawer) throw new Error(`${label} opened no popout`);
        expect(drawer.tagName).toBe('ASIDE');
        expect(name(drawer)).toBe(title);
    });

    it('names the settings panel of the panel layout', async () => {
        const shell = await mountEditor({ layout: 'panel' });
        const panel = shell.querySelector('.erag-bulma-panel');
        if (!panel) throw new Error('the panel layout drew no panel');
        expect(name(panel)).toBe('Settings');
    });

    it('names the inline toolbar by the toolbar inside it', async () => {
        const shell = await mountEditor({ layout: 'inline' });
        const text = content(shell).querySelector('p')?.firstChild;
        if (!text) throw new Error('the content has no text to select');
        content(shell).focus();
        const range = document.createRange();
        range.setStart(text, 0);
        range.setEnd(text, 5);
        window.getSelection()?.removeAllRanges();
        window.getSelection()?.addRange(range);
        document.dispatchEvent(new Event('selectionchange'));
        await settle();
        const bar = toolbar(shell);
        expect(bar.getAttribute('role')).toBe('toolbar');
        expect(name(bar)).toBe('Text formatting toolbar');
    });
});
