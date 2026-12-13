import type { EditorLayout, EditorMenuName, EditorPluginName, EditorPreset } from '../types';

// The purpose presets. Only type imports here: scripts/presets-table.mjs reads this file
// with Node's type stripping to write the README table, so it must load on its own.

export interface EditorPresetDefinition {
    /** What the preset is for, one sentence. It is the README table's first column. */
    purpose: string;
    /** The layout it starts in. `init.layout` wins. */
    layout?: EditorLayout;
    /** The toolbar, as `init.toolbar` takes it. `init.toolbar` wins. */
    toolbar: true | string;
    /** The menus, as `init.menubar` takes them. `init.menubar` wins. */
    menubar: boolean | EditorMenuName[];
    /** The plugins; absent is the default list. `init.plugins` wins. */
    plugins?: EditorPluginName[];
}

export const EDITOR_PRESETS: Readonly<Record<EditorPreset, EditorPresetDefinition>> = {
    comment: {
        purpose: 'A reply or a comment: a few marks, lists and a link.',
        layout: 'inline',
        toolbar: 'bold italic | bullist numlist | link',
        menubar: false,
        plugins: ['history', 'formatting', 'lists', 'link'],
    },
    post: {
        purpose: 'A blog post or an article: headings, lists, links, images and media.',
        toolbar:
            'undo redo | blocks | bold italic underline strikethrough | bullist numlist | link image media | hr removeformat | preview fullscreen',
        menubar: ['edit', 'view', 'insert', 'format'],
        plugins: [
            'history',
            'formatting',
            'lists',
            'link',
            'image',
            'media',
            'horizontal-rule',
            'preview',
            'fullscreen',
            'find-replace',
            'special-character',
            'emoji',
        ],
    },
    page: {
        purpose: 'A page of a site: every tool and menu, the source view included.',
        toolbar: true,
        menubar: true,
    },
    email: {
        purpose: 'An email: fonts, colors, alignment, links, images, tables and merge tags.',
        toolbar:
            'undo redo | blocks fontfamily fontsize | bold italic underline | forecolor backcolor | alignment | bullist numlist | link image table | removeformat | preview',
        menubar: ['edit', 'insert', 'merge-tags', 'format', 'table'],
        plugins: [
            'history',
            'formatting',
            'lists',
            'link',
            'image',
            'table',
            'preview',
            'merge-tags',
            'templates',
            'special-character',
        ],
    },
};

/** The preset init asks for, or `null` when it names none or a name that is not one. */
export function resolvePreset(value: unknown): EditorPresetDefinition | null {
    return typeof value === 'string' && Object.hasOwn(EDITOR_PRESETS, value)
        ? EDITOR_PRESETS[value as EditorPreset]
        : null;
}
