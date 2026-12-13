// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, nextTick, type App } from 'vue';
import Editor from '../src/components/Editor.vue';
import { EDITOR_PRESETS } from '../src/config/presets';
import type { EditorInit } from '../src/types';
import { normalizeEditorConfig } from '../src/utils/config';
import { readmeWithTable } from '../scripts/presets-table.mjs';

// The purpose presets of the frontend plan, step 3.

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

async function mountEditor(init: EditorInit): Promise<HTMLElement> {
    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp(Editor, { modelValue: '<p>Text</p>', init });
    app.mount(host);
    apps.push(app);
    await nextTick();
    const shell = host.querySelector<HTMLElement>('.erag-editor');
    if (!shell) throw new Error('the editor did not render its shell');
    return shell;
}

function labels(shell: HTMLElement, selector: string): string[] {
    return [...shell.querySelectorAll<HTMLElement>(selector)].map(
        (element) => element.getAttribute('aria-label') ?? element.textContent?.trim() ?? '',
    );
}

describe('a preset in init', () => {
    it('gives its toolbar, menus and plugins', () => {
        const config = normalizeEditorConfig({ preset: 'post' });
        expect(config.toolbar).toBe(EDITOR_PRESETS.post.toolbar);
        expect(config.menubar).toEqual(EDITOR_PRESETS.post.menubar);
        expect(config.plugins).toEqual(EDITOR_PRESETS.post.plugins);
        expect(config.layout).toBe('classic');
    });

    it('gives the comment preset the inline layout', () => {
        expect(normalizeEditorConfig({ preset: 'comment' }).layout).toBe('inline');
    });

    it('loses to toolbar, menubar, plugins and layout given in init', () => {
        const config = normalizeEditorConfig({
            preset: 'comment',
            toolbar: 'bold',
            menubar: ['edit'],
            plugins: ['history'],
            layout: 'compact',
        });
        expect(config.toolbar).toBe('bold');
        expect(config.menubar).toEqual(['edit']);
        expect(config.plugins).toEqual(['history']);
        expect(config.layout).toBe('compact');
    });

    it('leaves the default plugins where the preset names none', () => {
        expect(normalizeEditorConfig({ preset: 'page' }).plugins).toEqual(
            normalizeEditorConfig({}).plugins,
        );
    });

    it('changes nothing when it names no preset', () => {
        const none = normalizeEditorConfig({});
        expect(normalizeEditorConfig({ preset: 'novel' as never })).toEqual({
            ...none,
            preset: 'novel',
        });
        expect(none.toolbar).toBe(true);
        expect(none.menubar).toBe(true);
    });

    it('does not let one editor change the preset list for the next', () => {
        const config = normalizeEditorConfig({ preset: 'email' });
        config.plugins.push('emoji');
        expect(EDITOR_PRESETS.email.plugins).not.toContain('emoji');
    });
});

describe('a preset on the screen', () => {
    it('post draws its four menus and its toolbar', async () => {
        const shell = await mountEditor({ preset: 'post' });
        expect(labels(shell, '[role="menubar"] [role="menuitem"]')).toEqual([
            'Edit',
            'View',
            'Insert',
            'Format',
        ]);
        const buttons = labels(shell, '.erag-toolbar button');
        expect(buttons).toContain('Bold');
        expect(buttons).toContain('Insert media');
        expect(buttons).not.toContain('Text color');
        expect(shell.querySelector('.erag-toolbar select[aria-label="Font family"]')).toBeNull();
    });

    it('page draws every menu and the default toolbar', async () => {
        const shell = await mountEditor({ preset: 'page' });
        expect(labels(shell, '[role="menubar"] [role="menuitem"]')).toHaveLength(8);
        expect(labels(shell, '.erag-toolbar button')).toContain('Text color');
        expect(
            shell.querySelector('.erag-toolbar select[aria-label="Font family"]'),
        ).not.toBeNull();
    });

    it('comment draws no menubar and no fixed toolbar', async () => {
        const shell = await mountEditor({ preset: 'comment' });
        expect(shell.querySelector('[role="menubar"]')).toBeNull();
        expect(shell.querySelector('.erag-toolbar')).toBeNull();
        expect(shell.classList).toContain('erag-editor--layout-inline');
    });
});

describe('the README preset table', () => {
    it('is the one the preset list writes', async () => {
        // The tests run from the package root, as the doc.schema.json test does.
        const path = resolve('README.md');
        const readme = readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
        expect(await readmeWithTable(readme, EDITOR_PRESETS, path)).toBe(readme);
    });
});
