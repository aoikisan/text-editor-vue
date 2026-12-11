import {
    buttonClasses,
    columnClasses,
    columnsClasses,
    messageClasses,
    notificationClasses,
    tagClasses,
    tagsClasses,
} from '../doc/bulmaClasses';
import { readBulmaPart, readButton, type PartReader } from '../doc/fromHtmlBulma';
import {
    BULMA_PARTS,
    MAX_CARD_FOOTER_LINKS,
    MAX_COLUMNS,
    MAX_TAGS,
    type BulmaBlock,
    type BulmaPart,
    type ButtonNode,
} from '../doc/schema';
import { docToHtml } from '../doc/toHtml';
import type { ResolvedEditorInit } from '../types';

/** A Bulma part as the panel sees it: its node, with its settings and no content. */
export type PartNode = BulmaBlock | ButtonNode;

/** The name and the line of help of each part in the insert menu. */
export const PART_LABELS: Record<BulmaPart, { label: string; hint: string }> = {
    box: { label: 'Box', hint: 'A white panel with a shadow' },
    notification: { label: 'Notification', hint: 'A colored note with a close button' },
    message: { label: 'Message', hint: 'A note with a title bar' },
    button: { label: 'Button', hint: 'A link styled as a button' },
    tags: { label: 'Tags', hint: 'Small labels in a row' },
    columns: { label: 'Columns', hint: 'Two or more side by side' },
    card: { label: 'Card', hint: 'Image, title, text, footer' },
};

/** The parts the insert menu offers, in the order of `BULMA_PARTS`. */
export function offeredParts(config: Pick<ResolvedEditorInit, 'bulmaParts'>): BulmaPart[] {
    const value = config.bulmaParts;
    if (value === true) return [...BULMA_PARTS];
    if (!Array.isArray(value)) return [];
    return BULMA_PARTS.filter((part) => value.includes(part));
}

export function isBulmaPart(value: unknown): value is BulmaPart {
    return typeof value === 'string' && (BULMA_PARTS as readonly string[]).includes(value);
}

const text = (value: string) => [{ type: 'text' as const, text: value }];
const paragraph = (value: string) => ({ type: 'paragraph' as const, content: text(value) });

/** A part as the insert menu makes it: the default of every setting, the catalog's text. */
export function defaultPart(part: BulmaPart): PartNode {
    switch (part) {
        case 'box':
            return { type: 'box', content: [paragraph('A box.')] };
        case 'notification':
            return {
                type: 'notification',
                color: 'default',
                light: false,
                close: false,
                content: [paragraph('A notification.')],
            };
        case 'message':
            return {
                type: 'message',
                color: 'default',
                size: 'normal',
                close: false,
                title: text('Message title'),
                content: [paragraph('The body of the message.')],
            };
        case 'button':
            return {
                type: 'button',
                href: '#',
                newTab: false,
                color: 'default',
                size: 'normal',
                light: false,
                outlined: false,
                rounded: false,
                content: text('Button'),
            };
        case 'tags':
            return {
                type: 'tags',
                size: 'normal',
                items: [{ text: 'Tag', color: 'default', light: false, rounded: false }],
            };
        case 'columns':
            return {
                type: 'columns',
                vcentered: false,
                centered: false,
                from: 'tablet',
                columns: [
                    { type: 'column', content: [paragraph('First column')] },
                    { type: 'column', content: [paragraph('Second column')] },
                ],
            };
        case 'card':
            return {
                type: 'card',
                title: text('Card title'),
                content: [paragraph("The card's content.")],
                footer: [],
            };
    }
}

/** The close button as it is inside the editor: not a place to type. */
function lockCloseButtons(container: ParentNode): void {
    container
        .querySelectorAll('button.delete')
        .forEach((button) => button.setAttribute('contenteditable', 'false'));
}

function fragmentOf(html: string): DocumentFragment {
    const template = document.createElement('template');
    template.innerHTML = html;
    return template.content;
}

function htmlOf(fragment: DocumentFragment): string {
    const holder = document.createElement('div');
    holder.append(fragment);
    return holder.innerHTML;
}

/**
 * The HTML the editor inserts for a part, written by `docToHtml` from the part's default
 * node, so the editor and a stored document hold the same markup. A block part is
 * followed by an empty paragraph, so typing can go on after it.
 */
export function partHtml(part: BulmaPart): string {
    const node = defaultPart(part);
    if (node.type === 'button') {
        const html = docToHtml({ version: 3, content: [{ type: 'paragraph', content: [node] }] });
        const fragment = fragmentOf(html);
        return fragment.firstElementChild?.innerHTML ?? '';
    }
    const fragment = fragmentOf(docToHtml({ version: 3, content: [node] }));
    lockCloseButtons(fragment);
    return `${htmlOf(fragment)}<p><br></p>`;
}

const PART_CLASSES = ['box', 'notification', 'message', 'tags', 'columns', 'card'];

/** The part an element is, or null. */
export function partOf(element: Element): BulmaPart | null {
    const tag = element.tagName.toLowerCase();
    if (tag === 'a') return element.classList.contains('button') ? 'button' : null;
    if (tag !== 'div' && tag !== 'article') return null;
    const found = PART_CLASSES.find((name) => element.classList.contains(name));
    return found && isBulmaPart(found) ? found : null;
}

/** The innermost part that holds the node, inside the root. */
export function partElementAt(root: HTMLElement, node: Node | null): HTMLElement | null {
    let current: Node | null = node;
    while (current && current !== root) {
        if (current instanceof HTMLElement && partOf(current)) return current;
        current = current.parentNode;
    }
    return null;
}

const SETTINGS_ONLY: PartReader = { blocks: () => [], title: () => undefined, image: () => null };

/** The node of a part's element, with its settings and none of its content. */
export function readPart(element: Element): PartNode | null {
    const part = partOf(element);
    if (!part) return null;
    if (part === 'button') return readButton(element, []);
    const read = readBulmaPart(element, SETTINGS_ONLY);
    const node = read?.[0];
    return node && node.type === part ? (node as PartNode) : null;
}

function closeButton(): HTMLButtonElement {
    const button = document.createElement('button');
    button.className = 'delete';
    button.type = 'button';
    button.setAttribute('aria-label', 'Close');
    button.setAttribute('contenteditable', 'false');
    return button;
}

function ownChild(element: Element, selector: string): Element | null {
    return Array.from(element.children).find((child) => child.matches(selector)) ?? null;
}

function setClose(holder: Element, close: boolean): void {
    const current = ownChild(holder, 'button.delete');
    if (close && !current) holder.append(closeButton());
    if (!close) current?.remove();
}

/**
 * Writes a node's settings onto its element: its classes from `bulmaClasses`, and the
 * close button of a notification or a message. The content is not touched.
 */
export function applySettings(element: HTMLElement, node: PartNode): void {
    switch (node.type) {
        case 'box':
        case 'card':
            return;
        case 'button':
            element.className = buttonClasses(node);
            return;
        case 'notification': {
            element.className = notificationClasses(node);
            const current = ownChild(element, 'button.delete');
            if (node.close && !current) element.prepend(closeButton());
            if (!node.close) current?.remove();
            return;
        }
        case 'message': {
            element.className = messageClasses(node);
            let header = ownChild(element, '.message-header');
            if (node.close && !header) {
                header = document.createElement('div');
                header.className = 'message-header';
                element.prepend(header);
            }
            if (header) setClose(header, node.close);
            if (header && !header.textContent?.trim() && !node.close) header.remove();
            return;
        }
        case 'tags': {
            element.className = tagsClasses(node);
            const spans = Array.from(element.children).filter((child) =>
                child.classList.contains('tag'),
            );
            node.items.forEach((item, index) => {
                const span = spans[index];
                if (span) span.className = tagClasses(item);
            });
            return;
        }
        case 'columns': {
            element.className = columnsClasses(node);
            const columns = Array.from(element.children).filter((child) =>
                child.classList.contains('column'),
            );
            node.columns.forEach((column, index) => {
                const child = columns[index];
                if (child) child.className = columnClasses(column);
            });
            return;
        }
    }
}

function emptyParagraph(): HTMLParagraphElement {
    const p = document.createElement('p');
    p.append(document.createElement('br'));
    return p;
}

/** Adds a column at the end. Nothing past twelve. */
export function addColumn(element: HTMLElement): boolean {
    const columns = element.querySelectorAll(':scope > .column');
    if (columns.length >= MAX_COLUMNS) return false;
    const column = document.createElement('div');
    column.className = 'column';
    column.append(emptyParagraph());
    element.append(column);
    return true;
}

/** Takes the last column away; its content moves to the column before it. Never the last. */
export function removeColumn(element: HTMLElement): boolean {
    const columns = Array.from(element.querySelectorAll(':scope > .column'));
    const last = columns[columns.length - 1];
    const before = columns[columns.length - 2];
    if (!last || !before) return false;
    before.append(...Array.from(last.childNodes));
    last.remove();
    return true;
}

/** Adds a tag at the end. Nothing past fifty. */
export function addTag(element: HTMLElement): boolean {
    const tags = element.querySelectorAll(':scope > .tag');
    if (tags.length >= MAX_TAGS) return false;
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = 'Tag';
    element.append(tag);
    return true;
}

/** Takes a tag away. Never the last one. */
export function removeTag(element: HTMLElement, index: number): boolean {
    const tags = Array.from(element.querySelectorAll(':scope > .tag'));
    if (tags.length <= 1 || !tags[index]) return false;
    tags[index].remove();
    return true;
}

/** Adds a footer link to a card, and the footer when it has none. Nothing past three. */
export function addFooterLink(element: HTMLElement): boolean {
    let footer = ownChild(element, '.card-footer');
    const count = footer ? footer.querySelectorAll(':scope > .card-footer-item').length : 0;
    if (count >= MAX_CARD_FOOTER_LINKS) return false;
    if (!footer) {
        footer = document.createElement('footer');
        footer.className = 'card-footer';
        element.append(footer);
    }
    const link = document.createElement('a');
    link.className = 'card-footer-item';
    link.setAttribute('href', '#');
    link.textContent = 'Link';
    footer.append(link);
    return true;
}

/** Takes a card's last footer link away, and the footer with its last link. */
export function removeFooterLink(element: HTMLElement): boolean {
    const footer = ownChild(element, '.card-footer');
    const links = footer ? Array.from(footer.querySelectorAll(':scope > .card-footer-item')) : [];
    const last = links[links.length - 1];
    if (!footer || !last) return false;
    last.remove();
    if (links.length === 1) footer.remove();
    return true;
}

/** Takes a card's image away. */
export function removeCardImage(element: HTMLElement): boolean {
    const image = ownChild(element, '.card-image');
    image?.remove();
    return Boolean(image);
}

/**
 * Gives a card an empty image frame at its top, for the editor's image upload to fill, and
 * returns the frame. A card that has one keeps it.
 */
export function cardImageFrame(element: HTMLElement): HTMLElement {
    const current = element.querySelector<HTMLElement>(':scope > .card-image > figure.image');
    if (current) return current;
    const holder = document.createElement('div');
    holder.className = 'card-image';
    const figure = document.createElement('figure');
    figure.className = 'image';
    holder.append(figure);
    element.prepend(holder);
    return figure;
}

function paragraphsOf(texts: string[]): string {
    const holder = document.createElement('div');
    for (const value of texts.map((entry) => entry.trim()).filter(Boolean)) {
        const p = document.createElement('p');
        p.textContent = value;
        holder.append(p);
    }
    return holder.innerHTML;
}

function innerBlocks(element: Element | null): string {
    if (!element) return '';
    const clone = element.cloneNode(true) as Element;
    clone.querySelectorAll(':scope > button.delete').forEach((button) => button.remove());
    return clone.innerHTML;
}

/**
 * What stays of a part that is taken out: its text, as the blocks it held or as
 * paragraphs, with none of its own markup. A button leaves its text.
 */
export function unwrappedHtml(element: HTMLElement): string {
    switch (partOf(element)) {
        case 'button':
            return paragraphsOf([element.textContent ?? '']).replace(/^<p>|<\/p>$/g, '');
        case 'box':
        case 'notification':
            return innerBlocks(element);
        case 'message':
            return (
                paragraphsOf([ownChild(element, '.message-header')?.textContent ?? '']) +
                innerBlocks(ownChild(element, '.message-body'))
            );
        case 'tags':
            return paragraphsOf(
                Array.from(element.querySelectorAll(':scope > .tag')).map(
                    (tag) => tag.textContent ?? '',
                ),
            );
        case 'columns':
            return Array.from(element.querySelectorAll(':scope > .column'))
                .map((column) => innerBlocks(column))
                .join('');
        case 'card': {
            const body = ownChild(element, '.card-content');
            return (
                paragraphsOf([element.querySelector('.card-header-title')?.textContent ?? '']) +
                innerBlocks(body ? (ownChild(body, '.content') ?? body) : null) +
                paragraphsOf(
                    Array.from(element.querySelectorAll('.card-footer-item')).map(
                        (item) => item.textContent ?? '',
                    ),
                )
            );
        }
        default:
            return element.outerHTML;
    }
}

/** A change to a part's structure from the settings panel. */
export type PartChange =
    | {
          kind:
              | 'addColumn'
              | 'removeColumn'
              | 'addTag'
              | 'addFooterLink'
              | 'removeFooterLink'
              | 'removeImage';
      }
    | { kind: 'removeTag'; index: number };

/** Makes a structural change on a part's element; false when the limits allow none. */
export function changeStructure(element: HTMLElement, change: PartChange): boolean {
    switch (change.kind) {
        case 'addColumn':
            return addColumn(element);
        case 'removeColumn':
            return removeColumn(element);
        case 'addTag':
            return addTag(element);
        case 'removeTag':
            return removeTag(element, change.index);
        case 'addFooterLink':
            return addFooterLink(element);
        case 'removeFooterLink':
            return removeFooterLink(element);
        case 'removeImage':
            return removeCardImage(element);
    }
}

export type NativeInsert = (commandId: string, value?: string) => boolean;

/**
 * Puts HTML in the place of an element through the browser's own insert, so the change
 * is one step of its undo. Where the browser has no such command, the element is
 * replaced directly.
 */
export function replaceElement(element: HTMLElement, html: string, execute: NativeInsert): void {
    const selection = element.ownerDocument.defaultView?.getSelection();
    if (selection) {
        const range = element.ownerDocument.createRange();
        range.selectNode(element);
        selection.removeAllRanges();
        selection.addRange(range);
        if (execute('insertHTML', html)) return;
    }
    const fragment = fragmentOf(html);
    element.replaceWith(fragment);
}
