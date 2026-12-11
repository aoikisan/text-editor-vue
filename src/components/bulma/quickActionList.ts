import { LEAD_CLASS } from '../../doc/bulmaClasses';
import { LIST_STYLES } from '../../doc/schema';

/** The kinds of element quick actions are offered for. */
export type QuickKind = 'title' | 'paragraph' | 'list' | 'link';
export type LinkAction = 'open' | 'newTab' | 'button' | 'unlink';
export type ElementAction = 'size' | 'lead';

/**
 * One quick action: an editor command, a dialog, an action on a link, or the link dialog
 * for the address. `pressed` names what shows it as on.
 */
export interface QuickAction {
    id: string;
    text: string;
    label: string;
    command?: string;
    value?: string;
    dialog?: string;
    link?: LinkAction;
    editAddress?: true;
    /** A change to the element's own Bulma class: its title size, or lead on or off. */
    element?: ElementAction;
    /** Shown as a select of these options instead of a button. */
    options?: { label: string; value: string }[];
    /** An active command, a heading level, or the kind of list. */
    pressed?:
        | { active: string }
        | { level: string }
        | { list: 'bulleted' | 'numbered' }
        | { target: '_blank' }
        | { className: string };
}

const bold: QuickAction = {
    id: 'bold',
    text: 'B',
    label: 'Bold',
    command: 'bold',
    pressed: { active: 'bold' },
};
const italic: QuickAction = {
    id: 'italic',
    text: 'I',
    label: 'Italic',
    command: 'italic',
    pressed: { active: 'italic' },
};
const left: QuickAction = {
    id: 'alignleft',
    text: 'Left',
    label: 'Align left',
    command: 'alignleft',
    pressed: { active: 'alignleft' },
};
const center: QuickAction = {
    id: 'aligncenter',
    text: 'Center',
    label: 'Align center',
    command: 'aligncenter',
    pressed: { active: 'aligncenter' },
};
const addLink: QuickAction = { id: 'link', text: 'Link', label: 'Add link', dialog: 'link' };
const heading = (level: 1 | 2 | 3): QuickAction => ({
    id: `formatBlock:h${level}`,
    text: `H${level}`,
    label: `Heading ${level}`,
    command: 'formatBlock',
    value: `h${level}`,
    pressed: { level: `h${level}` },
});

/** The actions of each kind of element, in the order the bar shows them. */
export const QUICK_ACTIONS: Record<QuickKind, QuickAction[]> = {
    title: [
        heading(1),
        heading(2),
        heading(3),
        {
            id: 'size',
            text: 'Aa',
            label: 'Title size',
            element: 'size',
            options: [
                { label: 'Default size', value: '' },
                ...[1, 2, 3, 4, 5, 6].map((size) => ({
                    label: `Size ${size}`,
                    value: String(size),
                })),
            ],
        },
        bold,
        left,
        center,
        { id: 'forecolor', text: 'Color', label: 'Text color', dialog: 'forecolor' },
        addLink,
    ],
    paragraph: [
        bold,
        italic,
        {
            id: 'underline',
            text: 'U',
            label: 'Underline',
            command: 'underline',
            pressed: { active: 'underline' },
        },
        {
            id: 'lead',
            text: 'Lead',
            label: 'Lead size',
            element: 'lead',
            pressed: { className: LEAD_CLASS },
        },
        left,
        center,
        addLink,
    ],
    list: [
        {
            id: 'bullist',
            text: 'Bullets',
            label: 'Bulleted list',
            command: 'bullist',
            pressed: { list: 'bulleted' },
        },
        {
            id: 'numlist',
            text: '1. 2.',
            label: 'Numbered list',
            command: 'numlist',
            pressed: { list: 'numbered' },
        },
        { id: 'outdent', text: 'Outdent', label: 'Decrease indent', command: 'outdent' },
        { id: 'indent', text: 'Indent', label: 'Increase indent', command: 'indent' },
        bold,
        italic,
    ],
    link: [
        { id: 'editAddress', text: 'Address', label: 'Edit address', editAddress: true },
        { id: 'open', text: 'Open', label: 'Open link', link: 'open' },
        {
            id: 'newTab',
            text: 'New tab',
            label: 'Open in a new tab',
            link: 'newTab',
            pressed: { target: '_blank' },
        },
        { id: 'button', text: 'Button', label: 'Make a Bulma button', link: 'button' },
        { id: 'unlink', text: 'Unlink', label: 'Remove link', link: 'unlink' },
    ],
};

/** What a paragraph can be turned into: a block format, or a list command. */
export const TURN_INTO: { label: string; value: string }[] = [
    { label: 'Heading 1', value: 'h1' },
    { label: 'Heading 2', value: 'h2' },
    { label: 'Heading 3', value: 'h3' },
    { label: 'Bulleted list', value: 'bullist' },
    { label: 'Numbered list', value: 'numlist' },
];

/** The marker styles of a list item's list, by its kind. */
export const MARKER_STYLES = LIST_STYLES;
