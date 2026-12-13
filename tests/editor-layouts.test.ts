// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, nextTick, type App } from 'vue';
import Editor from '../src/components/Editor.vue';
import { resolveLayout } from '../src/composables/useEditorCore';
import type { EditorInit } from '../src/types';

// The four layouts of the frontend plan, step 2: frames over the same core.

class NoResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
}
globalThis.ResizeObserver ??= NoResizeObserver as unknown as typeof ResizeObserver;

const apps: App[] = [];

afterEach(() => {
    while (apps.length) apps.pop()?.unmount();
    document.body.innerHTML = '';
});

async function mountEditor(
    init: EditorInit | undefined,
    extra: Record<string, unknown> = {},
): Promise<HTMLElement> {
    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp(Editor, { modelValue: '<p>Hello world</p>', init, ...extra });
    app.mount(host);
    apps.push(app);
    await nextTick();
    const shell = host.querySelector<HTMLElement>('.erag-editor');
    if (!shell) throw new Error('the editor did not render its shell');
    return shell;
}

function content(shell: HTMLElement): HTMLElement {
    const element = shell.querySelector<HTMLElement>('[role="textbox"]');
    if (!element) throw new Error('the editor did not render its content');
    return element;
}

function parts(shell: HTMLElement) {
    return {
        menubar: shell.querySelector('[role="menubar"]') !== null,
        toolbar: shell.querySelector('.erag-toolbar') !== null,
        statusbar: shell.querySelector('.erag-statusbar') !== null,
        inlineToolbar: shell.querySelector('[data-erag-inline-toolbar] .erag-toolbar') !== null,
        panel: shell.querySelector('.erag-bulma-panel') !== null,
    };
}

/** Selects the text of the first paragraph, or puts the caret in it when `collapsed`. */
async function select(shell: HTMLElement, collapsed = false): Promise<void> {
    const text = content(shell).querySelector('p')?.firstChild;
    if (!text) throw new Error('the content has no text to select');
    const range = document.createRange();
    range.setStart(text, 0);
    range.setEnd(text, collapsed ? 0 : 5);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
    await nextTick();
}

describe('layout', () => {
    it('is classic when init names none, and draws what 1.10.0 drew', async () => {
        const shell = await mountEditor(undefined);
        expect(parts(shell)).toEqual({
            menubar: true,
            toolbar: true,
            statusbar: true,
            inlineToolbar: false,
            panel: false,
        });
        expect(shell.className).not.toContain('erag-editor--layout-');
    });

    it('treats a value that is not a layout as classic', () => {
        expect(resolveLayout('wide')).toBe('classic');
        expect(resolveLayout(undefined)).toBe('classic');
        expect(resolveLayout('inline')).toBe('inline');
    });

    it('compact draws the toolbar only, even with the menubar and status bar asked for', async () => {
        const shell = await mountEditor({ layout: 'compact', menubar: true, statusbar: true });
        expect(parts(shell)).toEqual({
            menubar: false,
            toolbar: true,
            statusbar: false,
            inlineToolbar: false,
            panel: false,
        });
        expect(shell.classList).toContain('erag-editor--layout-compact');
        expect(shell.classList).toContain('erag-editor--toolbar-first');
    });

    it('panel keeps the settings panel beside the content with nothing selected', async () => {
        const shell = await mountEditor({ layout: 'panel' });
        expect(parts(shell)).toMatchObject({ menubar: true, toolbar: true, panel: true });
        expect(shell.querySelector('aside[aria-label="Settings"]')?.textContent).toContain(
            'Bulma part',
        );
        expect(shell.querySelector('.erag-editor__content-wrap--bulma-panel')).not.toBeNull();
    });
});

describe('the inline layout', () => {
    it('draws no frame until text is selected', async () => {
        const shell = await mountEditor({ layout: 'inline' });
        expect(parts(shell)).toEqual({
            menubar: false,
            toolbar: false,
            statusbar: false,
            inlineToolbar: false,
            panel: false,
        });
        expect(shell.classList).not.toContain('erag-editor--toolbar-first');
    });

    it('pops the toolbar in at a selection and hides it when the selection collapses', async () => {
        const shell = await mountEditor({ layout: 'inline' });
        await select(shell);
        expect(parts(shell).inlineToolbar).toBe(true);
        await select(shell, true);
        expect(parts(shell).inlineToolbar).toBe(false);
    });

    it('hides the toolbar when the focus leaves the editor', async () => {
        const shell = await mountEditor({ layout: 'inline' });
        await select(shell);
        const outside = document.createElement('button');
        document.body.append(outside);
        content(shell).dispatchEvent(new FocusEvent('blur', { relatedTarget: outside }));
        await nextTick();
        expect(parts(shell).inlineToolbar).toBe(false);
    });

    it('keeps the toolbar while the focus moves into it', async () => {
        const shell = await mountEditor({ layout: 'inline' });
        await select(shell);
        const button = shell.querySelector<HTMLElement>('[data-erag-inline-toolbar] button');
        if (!button) throw new Error('the inline toolbar has no button');
        content(shell).dispatchEvent(new FocusEvent('blur', { relatedTarget: button }));
        await nextTick();
        expect(parts(shell).inlineToolbar).toBe(true);
    });

    it('closes on Escape', async () => {
        const shell = await mountEditor({ layout: 'inline' });
        await select(shell);
        shell
            .querySelector('[data-erag-inline-toolbar]')
            ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await nextTick();
        expect(parts(shell).inlineToolbar).toBe(false);
    });

    it('shows no toolbar on a read-only editor', async () => {
        const shell = await mountEditor({ layout: 'inline' }, { readonly: true });
        await select(shell);
        expect(parts(shell).inlineToolbar).toBe(false);
    });
});
