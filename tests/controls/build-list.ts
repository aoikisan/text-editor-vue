import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { defaultEditorConfig } from '../../src/config/defaultConfig';
import { MENU_DEFINITIONS } from '../../src/config/menuConfig';
import { TOOLBAR_ITEMS, parseToolbar } from '../../src/config/toolbarConfig';
import {
    DEFAULT_BLOCKS,
    DEFAULT_COLORS,
    DEFAULT_FONT_FAMILIES,
    DEFAULT_FONT_SIZES,
    DEFAULT_LINE_HEIGHTS,
} from '../../src/constants/editorDefaults';
import {
    MARKER_STYLES,
    QUICK_ACTIONS,
    TURN_INTO,
    type QuickKind,
} from '../../src/components/bulma/quickActionList';
import { BULMA_COLORS, BULMA_PARTS, BULMA_SIZES, COLUMNS_FROM, TAG_SIZES } from '../../src/doc';
import type { MenuItemDefinition } from '../../src/types';
import { mergeDateTimeFormats } from '../../src/utils/dateTime';

/**
 * The list of the editor's controls, read from the package's own configuration and from
 * the templates of its dialogs. Nothing in it is typed by hand: an option added to a
 * select, an item added to a menu or a field added to a dialog shows up here, and the
 * test that compares this with `controls.json` fails until the file is written again.
 */

/** How the page script reaches a control. */
export type Drive =
    | { type: 'toolbar-button'; label: string }
    | { type: 'toolbar-select'; label: string; value: string }
    | { type: 'toolbar-dropdown'; label: string; option: string }
    | { type: 'toolbar-color'; label: string; color: string }
    | { type: 'menu'; path: string[]; index?: number }
    | { type: 'field'; open: Drive; field: string; input: string }
    | { type: 'option'; open: Drive; field: string; value: string }
    | { type: 'button'; open: Drive; button: string }
    | { type: 'each'; open: Drive; each: string }
    | { type: 'bulma-insert'; part: string }
    | { type: 'bulma-panel'; control: string; value?: string }
    | { type: 'quick'; action: string }
    | { type: 'quick-select'; field: string; value: string };

export interface ControlEntry {
    id: string;
    /** Where the control is, in words: "Toolbar", "Format menu", "Link dialog". */
    where: string;
    label: string;
    drive: Drive;
    /** True when the control is only enabled with the caret in a table. */
    table?: true;
    /** The edge cases a free-text field must have, by tag. */
    edges?: string[];
}

export interface ControlList {
    entries: ControlEntry[];
    /** What the list leaves out, and why. */
    excluded: { what: string; why: string }[];
}

/** The edges of a field that takes a size. */
export const DIMENSION_EDGES = ['no-unit', 'other-unit', 'empty', 'negative', 'over-limit'];
/** The edges of a field that takes text or an address. */
export const TEXT_EDGES = ['empty', 'over-limit'];

const root = resolve(import.meta.dirname, '../..');
const read = (path: string): string => readFileSync(resolve(root, path), 'utf8');
const slug = (value: string): string =>
    value
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
const clean = (value: string | null | undefined): string =>
    (value ?? '').replace(/\s+/g, ' ').trim();

/** The template of a single-file component, as a document that can be walked. */
const VOID_ELEMENTS = new Set(['input', 'br', 'hr', 'img', 'col', 'source', 'wbr', 'area']);
function template(path: string): Document {
    const source = read(path);
    const start = source.indexOf('<template>');
    const end = source.lastIndexOf('</template>');
    if (start < 0 || end < 0) throw new Error(`${path} has no template`);
    const html = source
        .slice(start + '<template>'.length, end)
        // A named slot is a <template> in Vue; in HTML its children would be hidden
        // in a fragment, so it becomes a plain element here.
        .replace(/<template\b/g, '<vue-slot')
        .replace(/<\/template>/g, '</vue-slot>')
        // HTML closes on "/>" only the elements that never have content. A component, a
        // textarea or a button written that way would take what follows as its content.
        .replace(
            /<([A-Za-z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)\/>/g,
            (whole: string, name: string, rest: string) =>
                VOID_ELEMENTS.has(name) ? whole : `<${name}${rest}></${name}>`,
        );
    return new JSDOM(`<body>${html}</body>`).window.document;
}

/** Object literals of an array in a component's script, read by their keys. */
function literals(path: string, name: string, keys: string[]): Record<string, string>[] {
    const source = read(path);
    const start = source.indexOf(`${name}`);
    const open = source.indexOf('[', source.indexOf('=', start));
    // The array's own closing bracket starts a line; the ones inside it do not.
    const close = source.indexOf('\n]', open);
    if (start < 0 || open < 0 || close < 0) throw new Error(`${path} has no array ${name}`);
    const found = [...source.slice(open, close).matchAll(/\{[^{}]*\}/g)].map((match) => {
        const item: Record<string, string> = {};
        for (const key of keys) {
            const value = new RegExp(`\\b${key}:\\s*'([^']*)'`).exec(match[0]);
            if (!value) throw new Error(`${path}: ${name} has an item with no ${key}`);
            item[key] = value[1] ?? '';
        }
        return item;
    });
    if (!found.length) throw new Error(`${path}: ${name} is empty`);
    return found;
}

function labelOf(element: Element): string {
    const own = element.getAttribute('aria-label');
    if (own) return clean(own);
    if (element.getAttribute('type') === 'file') return 'File input';
    // A button whose text is one of two, by a condition, is named by both.
    if (element.tagName === 'BUTTON')
        return clean(element.textContent).replace(
            /\{\{[^}]*\?\s*'([^']*)'\s*:\s*'([^']*)'\s*\}\}/,
            '$1 or $2',
        );
    const label = element.closest('label') ?? element.closest('form')?.querySelector('label');
    if (!label) return clean(element.getAttribute('placeholder'));
    const span = label.querySelector('[class$="label"]');
    return clean(span ? span.textContent : label.textContent);
}

interface Found {
    kind: 'field' | 'option' | 'button' | 'each';
    label: string;
    input?: string;
    value?: string;
    each?: string;
}

/** Every input, select, option and button of a template, in the order it is written. */
function controlsOf(path: string): Found[] {
    const found: Found[] = [];
    for (const element of template(path).body.querySelectorAll('input, select, textarea, button')) {
        const each = element.closest('[v-for]')?.getAttribute('v-for');
        if (each) {
            found.push({ kind: 'each', label: clean(each), each: clean(each) });
            continue;
        }
        const label = labelOf(element);
        if (!label) throw new Error(`${path}: a ${element.tagName} has no label to name it by`);
        if (element.tagName === 'BUTTON') {
            found.push({ kind: 'button', label });
        } else if (element.tagName === 'SELECT') {
            for (const option of element.querySelectorAll('option')) {
                const text = clean(option.textContent);
                found.push({
                    kind: 'option',
                    label,
                    value: option.getAttribute('value') ?? text,
                });
            }
        } else {
            found.push({
                kind: 'field',
                label,
                input:
                    element.tagName === 'TEXTAREA'
                        ? 'textarea'
                        : (element.getAttribute('type') ?? 'text'),
            });
        }
    }
    // One "each" per loop, not one per element inside it.
    return found.filter(
        (item, index) =>
            item.kind !== 'each' || found.findIndex((other) => other.each === item.each) === index,
    );
}

interface MenuLeaf {
    menu: string;
    path: string[];
    ids: string[];
    item: MenuItemDefinition;
}

function menuLeaves(): MenuLeaf[] {
    const leaves: MenuLeaf[] = [];
    const walk = (menu: string, items: MenuItemDefinition[], path: string[], ids: string[]) => {
        for (const item of items) {
            if (item.separator) continue;
            const here = { path: [...path, item.label], ids: [...ids, item.id] };
            if (item.children) walk(menu, item.children, here.path, here.ids);
            else leaves.push({ menu, ...here, item });
        }
    };
    for (const menu of MENU_DEFINITIONS) walk(menu.label, menu.items, [menu.label], [menu.name]);
    return leaves;
}

const toolbarNames = parseToolbar(true).flatMap((group) => group.items);

/** The control that opens a dialog: a toolbar button where there is one, else a menu item. */
function opener(match: (item: { dialog?: string; command?: string }) => boolean): Drive {
    for (const name of toolbarNames) {
        const item = TOOLBAR_ITEMS[name];
        if (match(item)) return { type: 'toolbar-button', label: item.label };
    }
    const leaf = menuLeaves().find((entry) => match(entry.item));
    if (!leaf) throw new Error('A dialog has no toolbar button and no menu item that opens it');
    return { type: 'menu', path: leaf.path };
}

/** The dialogs and panels whose templates are read, each with what opens it. */
const SURFACES: { id: string; where: string; file: string; open: () => Drive }[] = [
    ['link', 'Link dialog', 'dialogs/LinkDialog.vue'],
    ['media', 'Media dialog', 'dialogs/MediaDialog.vue'],
    ['table', 'Insert table dialog', 'dialogs/TableDialog.vue'],
    ['table-properties', 'Table properties dialog', 'dialogs/TablePropertiesDialog.vue'],
    ['cell-properties', 'Cell properties dialog', 'dialogs/CellPropertiesDialog.vue'],
    ['find-replace', 'Find and replace dialog', 'dialogs/FindReplaceDialog.vue'],
    ['source', 'Source code dialog', 'dialogs/SourceDialog.vue'],
    ['special-character', 'Special character dialog', 'dialogs/SpecialCharacterDialog.vue'],
    ['emoji', 'Emoji dialog', 'dialogs/EmojiDialog.vue'],
    ['preview', 'Preview dialog', 'dialogs/PreviewDialog.vue'],
    ['shortcuts', 'Shortcuts dialog', 'dialogs/InfoDialog.vue'],
    ['about', 'About dialog', 'dialogs/InfoDialog.vue'],
].map(([id, where, file]) => ({
    id: id as string,
    where: where as string,
    file: `src/components/${file}`,
    open: () => opener((item) => item.dialog === id),
}));
SURFACES.push(
    {
        id: 'word-count',
        where: 'Word count dialog',
        file: 'src/components/dialogs/WordCountDialog.vue',
        open: () => opener((item) => item.command === 'wordCount'),
    },
    {
        id: 'image',
        where: 'Image panel',
        file: 'src/components/images/InlineImageUpload.vue',
        open: () => opener((item) => item.command === 'imageUpload'),
    },
);

/** The dialogs whose text fields end up in the content, so their edges are asked for. */
const CONTENT_SURFACES = new Set(['link', 'media', 'table-properties', 'image']);
/** Left out of the list, each with the plan's reason. */
const UPLOAD = /Upload from device|Drop files here/;

function edgesOf(surface: string, found: Found): string[] | undefined {
    if (found.kind !== 'field' || !CONTENT_SURFACES.has(surface)) return undefined;
    if (found.input === 'number' || /width|height|padding/i.test(found.label))
        return DIMENSION_EDGES;
    return found.input === 'text' ? TEXT_EDGES : undefined;
}

function toolbarEntries(): ControlEntry[] {
    const entries: ControlEntry[] = [];
    const where = 'Toolbar';
    const options = (name: string, label: string, values: { label: string; value: string }[]) => {
        for (const option of values)
            entries.push({
                id: `toolbar.${name}:${option.value || 'default'}`,
                where,
                label: `${label}: ${option.label}`,
                drive: TOOLBAR_ITEMS[name as keyof typeof TOOLBAR_ITEMS].select
                    ? { type: 'toolbar-select', label, value: option.value }
                    : {
                          type: 'toolbar-dropdown',
                          // The list styles open from the arrow beside the list button.
                          label:
                              name === 'bullist' || name === 'numlist' ? `${label} styles` : label,
                          option: option.label,
                      },
            });
    };
    const listStyles = (array: string) =>
        literals('src/components/toolbar/ListMenu.vue', array, ['label', 'style']).map((item) => ({
            label: item.label ?? '',
            value: item.style ?? '',
        }));
    const labeled = (path: string) =>
        literals(path, 'options', ['label', 'value']).map((item) => ({
            label: item.label ?? '',
            value: item.value ?? '',
        }));
    for (const name of toolbarNames) {
        const item = TOOLBAR_ITEMS[name];
        const { label } = item;
        if (item.select === 'blocks') options(name, label, [...DEFAULT_BLOCKS]);
        else if (item.select === 'fontfamily') options(name, label, DEFAULT_FONT_FAMILIES);
        else if (item.select === 'fontsize') options(name, label, DEFAULT_FONT_SIZES);
        else if (name === 'lineheight') options(name, label, DEFAULT_LINE_HEIGHTS);
        else if (name === 'alignment')
            options(name, label, labeled('src/components/toolbar/AlignmentMenu.vue'));
        else if (name === 'casechange')
            options(name, label, labeled('src/components/toolbar/CaseChangeMenu.vue'));
        else if (item.dialog === 'forecolor' || item.dialog === 'backcolor') {
            for (const found of controlsOf('src/components/toolbar/ColorPalette.vue')) {
                const colors =
                    found.kind === 'each'
                        ? DEFAULT_COLORS
                        : [found.kind === 'button' ? 'remove' : 'custom'];
                for (const color of colors)
                    entries.push({
                        id: `toolbar.${name}:${color}`,
                        where,
                        label: `${label}: ${color}`,
                        drive: { type: 'toolbar-color', label, color },
                    });
            }
        } else {
            entries.push({
                id: `toolbar.${name}`,
                where,
                label,
                drive: { type: 'toolbar-button', label },
            });
            if (name === 'bullist') options(name, label, listStyles('bulletOptions'));
            if (name === 'numlist') options(name, label, listStyles('numberedOptions'));
        }
    }
    return entries;
}

function menuEntries(): ControlEntry[] {
    const entries: ControlEntry[] = [];
    for (const leaf of menuLeaves()) {
        const base = {
            where: `${leaf.menu} menu`,
            ...(leaf.item.tableOnly ? { table: true as const } : {}),
        };
        if (leaf.item.id === 'line-height') {
            // The menu bar gives this item one child per line height of the configuration.
            for (const option of defaultEditorConfig.lineHeightFormats)
                entries.push({
                    ...base,
                    id: `menu.${leaf.ids.join('.')}.${option.value}`,
                    label: `${leaf.path.slice(1).join(' > ')} > ${option.label}`,
                    drive: { type: 'menu', path: [...leaf.path, option.label] },
                });
            continue;
        }
        if (leaf.item.id !== 'date-time') {
            entries.push({
                ...base,
                id: `menu.${leaf.ids.join('.')}`,
                label: leaf.path.slice(1).join(' > '),
                drive: { type: 'menu', path: leaf.path },
            });
            continue;
        }
        // The menu writes one item per date and time format of the configuration, and
        // its label is the date of the moment, so an item is named by its place.
        const formats = mergeDateTimeFormats(
            defaultEditorConfig.dateFormats,
            defaultEditorConfig.timeFormats,
        );
        formats.forEach((format, index) =>
            entries.push({
                ...base,
                id: `menu.${leaf.ids.join('.')}.${index}`,
                label: `${leaf.path.slice(1).join(' > ')} > ${format.label}`,
                drive: { type: 'menu', path: leaf.path, index },
            }),
        );
    }
    return entries;
}

function surfaceEntries(): ControlEntry[] {
    const entries: ControlEntry[] = [];
    for (const surface of SURFACES) {
        const open = surface.open();
        const table = surface.id === 'table-properties' || surface.id === 'cell-properties';
        const base = { where: surface.where, ...(table ? { table: true as const } : {}) };
        const found = controlsOf(surface.file).flatMap((item): Found[] =>
            item.kind === 'each' && /propertyFields/.test(item.each ?? '')
                ? literals(surface.file, 'propertyFields', ['label', 'type']).map((field) => ({
                      kind: 'field',
                      label: field.label ?? '',
                      input: field.type ?? 'text',
                  }))
                : [item],
        );
        if (surface.id !== 'image')
            found.unshift({ kind: 'button', label: 'Close, in the title bar' });
        for (const item of found) {
            if (UPLOAD.test(item.label) || item.input === 'file') continue;
            const id = `${surface.id}.${item.kind}.${slug(item.label)}`;
            if (item.kind === 'field') {
                const edges = edgesOf(surface.id, item);
                entries.push({
                    ...base,
                    id,
                    label: item.label,
                    drive: { type: 'field', open, field: item.label, input: item.input ?? 'text' },
                    ...(edges ? { edges } : {}),
                });
            } else if (item.kind === 'option') {
                entries.push({
                    ...base,
                    id: `${id}:${item.value || 'none'}`,
                    label: `${item.label}: ${item.value || 'none'}`,
                    drive: { type: 'option', open, field: item.label, value: item.value ?? '' },
                });
            } else if (item.kind === 'button') {
                entries.push({
                    ...base,
                    id,
                    label: item.label,
                    drive: { type: 'button', open, button: item.label },
                });
            } else {
                entries.push({
                    ...base,
                    id,
                    label: `each of: ${item.label}`,
                    drive: { type: 'each', open, each: item.each ?? '' },
                });
            }
        }
    }
    return entries;
}

/**
 * The Bulma insert menu, the settings panel and the quick actions. The panel's controls
 * are read from the data attributes of its template; the quick actions from the list the
 * bar itself shows.
 */
function bulmaEntries(): ControlEntry[] {
    const entries: ControlEntry[] = [];
    for (const part of BULMA_PARTS)
        entries.push({
            id: `bulma.insert:${part}`,
            where: 'Bulma menu',
            label: `Insert ${part}`,
            drive: { type: 'bulma-insert', part },
        });
    const panel = read('src/components/bulma/BulmaPartPanel.vue');
    const where = 'Bulma settings panel';
    const choices: Record<string, readonly string[]> = {
        color: BULMA_COLORS,
        size: [...new Set([...BULMA_SIZES, ...TAG_SIZES])],
        from: COLUMNS_FROM,
    };
    for (const [control, values] of Object.entries(choices)) {
        if (!panel.includes(`:data-erag-bulma-${control}=`))
            throw new Error(`BulmaPartPanel.vue has no ${control} buttons`);
        for (const value of values)
            entries.push({
                id: `bulma.panel:${control}:${value}`,
                where,
                label: `${control}: ${value}`,
                drive: { type: 'bulma-panel', control, value },
            });
    }
    const named = [...panel.matchAll(/data-erag-bulma-(?:setting|action)="(\w+)"/g)].map(
        (match) => match[1] ?? '',
    );
    if (!named.length) throw new Error('BulmaPartPanel.vue names no settings and no actions');
    for (const control of new Set(named))
        entries.push({
            id: `bulma.panel:${control}`,
            where,
            label: control,
            drive: { type: 'bulma-panel', control },
        });
    for (const [kind, actions] of Object.entries(QUICK_ACTIONS) as [QuickKind, typeof actions][]) {
        for (const action of actions)
            if (action.options)
                for (const option of action.options)
                    entries.push({
                        id: `quick.${kind}:${action.id}:${option.value || 'default'}`,
                        where: 'Quick actions',
                        label: `${kind}: ${action.label} ${option.label}`,
                        drive: { type: 'quick-select', field: action.id, value: option.value },
                    });
            else
                entries.push({
                    id: `quick.${kind}:${action.id}`,
                    where: 'Quick actions',
                    label: `${kind}: ${action.label}`,
                    drive: { type: 'quick', action: action.id },
                });
    }
    for (const option of TURN_INTO)
        entries.push({
            id: `quick.paragraph:turnInto:${option.value}`,
            where: 'Quick actions',
            label: `paragraph: Turn into ${option.label}`,
            drive: { type: 'quick-select', field: 'turnInto', value: option.value },
        });
    for (const style of new Set([...MARKER_STYLES.bulleted, ...MARKER_STYLES.numbered]))
        entries.push({
            id: `quick.list:marker:${style}`,
            where: 'Quick actions',
            label: `list: Marker ${style}`,
            drive: { type: 'quick-select', field: 'marker', value: style },
        });
    return entries;
}

export function buildControlList(): ControlList {
    const entries = [...toolbarEntries(), ...menuEntries(), ...surfaceEntries(), ...bulmaEntries()];
    const seen = new Set<string>();
    for (const entry of entries) {
        if (seen.has(entry.id)) throw new Error(`Two controls have the id ${entry.id}`);
        seen.add(entry.id);
    }
    return {
        entries,
        excluded: [
            {
                what: 'Templates menu and Templates dialog, mentions, the Merge tag menu',
                why: 'no site uses them yet; the default configuration gives them no items',
            },
            {
                what: 'Upload from device, the drop zone and the file input of the image panel',
                why: 'an upload needs a place to send the file',
            },
        ],
    };
}

/** The list as it is written to `controls.json`. */
export function serializeControlList(list: ControlList): string {
    return `${JSON.stringify(list, null, 2)}\n`;
}
