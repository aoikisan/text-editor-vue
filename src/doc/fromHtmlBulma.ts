import { isSafeUrl } from '../utils/url';
import { LEAD_CLASS } from './bulmaClasses';
import {
    BULMA_COLORS,
    BULMA_SIZES,
    COLUMN_SIZES,
    MAX_CARD_FOOTER_LINKS,
    MAX_COLUMN_GAP,
    MAX_COLUMNS,
    MAX_FOOTER_TEXT_LENGTH,
    MAX_TAG_LENGTH,
    MAX_TAGS,
    MAX_TITLE_SIZE,
    type Block,
    type BulmaColor,
    type BulmaSize,
    type ButtonNode,
    type CardFooterLink,
    type ColumnNode,
    type ImageNode,
    type Inline,
    type TagItem,
    type TextNode,
} from './schema';

/** What `htmlToDoc` lends this file to read the content inside a part. */
export interface PartReader {
    blocks(element: Element): Block[];
    /** The inline content of a title, or nothing when it holds no text. */
    title(element: Element | undefined): Inline[] | undefined;
    image(element: Element): ImageNode | null;
}

function hasClass(element: Element, name: string): boolean {
    return element.classList.contains(name);
}

/** A heading's Bulma title size: `title` with `is-1` to `is-6`. A bare `title` has none. */
export function titleSizeOf(element: Element): { size: number } | Record<string, never> {
    if (!hasClass(element, 'title')) return {};
    for (let size = 1; size <= MAX_TITLE_SIZE; size += 1)
        if (hasClass(element, `is-${size}`)) return { size };
    return {};
}

/** A lead paragraph: Bulma's `is-size-5`, as `docToHtml` writes it. */
export function leadOf(element: Element): { lead: true } | Record<string, never> {
    return hasClass(element, LEAD_CLASS) ? { lead: true } : {};
}

function tagOf(element: Element): string {
    return element.tagName.toLowerCase();
}

/** The Bulma color a part's classes give it; `default` when none of the list is there. */
function bulmaColorOf(element: Element): BulmaColor {
    return (
        BULMA_COLORS.find((color) => color !== 'default' && hasClass(element, `is-${color}`)) ??
        'default'
    );
}

function bulmaSizeOf(element: Element): BulmaSize {
    return (
        BULMA_SIZES.find((size) => size !== 'normal' && hasClass(element, `is-${size}`)) ?? 'normal'
    );
}

/** The element's own children that carry the class. */
function childrenWithClass(element: Element, name: string): Element[] {
    return Array.from(element.children).filter((child) => hasClass(child, name));
}

function isCloseButton(element: Element): boolean {
    return tagOf(element) === 'button' && hasClass(element, 'delete');
}

/** Whether an `a` element is drawn as a Bulma button. */
export function isBulmaButton(element: Element): boolean {
    return tagOf(element) === 'a' && hasClass(element, 'button');
}

/** A link with the class `button`, or nothing when its address is not one a link may have. */
export function readButton(element: Element, content: TextNode[]): ButtonNode | null {
    const href = element.getAttribute('href') ?? '';
    if (!isSafeUrl(href, { allowRelative: true })) return null;
    return {
        type: 'button',
        href,
        newTab: element.getAttribute('target') === '_blank',
        color: bulmaColorOf(element),
        size: bulmaSizeOf(element),
        light: hasClass(element, 'is-light'),
        outlined: hasClass(element, 'is-outlined'),
        rounded: hasClass(element, 'is-rounded'),
        content,
    };
}

function readTags(element: Element): Block[] | null {
    const items: TagItem[] = [];
    for (const child of childrenWithClass(element, 'tag')) {
        const text = (child.textContent ?? '').trim().slice(0, MAX_TAG_LENGTH);
        if (!text) continue;
        items.push({
            text,
            color: bulmaColorOf(child),
            light: hasClass(child, 'is-light'),
            rounded: hasClass(child, 'is-rounded'),
        });
    }
    if (items.length > MAX_TAGS) return null;
    if (items.length === 0) return [];
    const size = hasClass(element, 'are-large')
        ? 'large'
        : hasClass(element, 'are-medium')
          ? 'medium'
          : 'normal';
    return [{ type: 'tags', size, items }];
}

function readColumns(element: Element, read: PartReader): Block[] | null {
    const found = childrenWithClass(element, 'column');
    if (found.length === 0 || found.length > MAX_COLUMNS) return null;
    const columns: ColumnNode[] = found.map((child) => {
        const size = COLUMN_SIZES.find((name) => hasClass(child, `is-${name}`));
        return { type: 'column', ...(size ? { size } : {}), content: read.blocks(child) };
    });
    let gap: number | undefined;
    for (let step = 0; step <= MAX_COLUMN_GAP; step += 1)
        if (hasClass(element, `is-${step}`)) gap = step;
    const from = hasClass(element, 'is-mobile')
        ? 'mobile'
        : hasClass(element, 'is-desktop')
          ? 'desktop'
          : 'tablet';
    return [
        {
            type: 'columns',
            ...(gap !== undefined ? { gap } : {}),
            vcentered: hasClass(element, 'is-vcentered'),
            centered: hasClass(element, 'is-centered'),
            from,
            columns,
        },
    ];
}

function readCard(element: Element, read: PartReader): Block[] | null {
    const footer: CardFooterLink[] = [];
    for (const bar of childrenWithClass(element, 'card-footer')) {
        for (const item of childrenWithClass(bar, 'card-footer-item')) {
            const href = item.getAttribute('href') ?? '';
            const text = (item.textContent ?? '').trim().slice(0, MAX_FOOTER_TEXT_LENGTH);
            if (!text || tagOf(item) !== 'a' || !isSafeUrl(href, { allowRelative: true }))
                return null;
            footer.push({ href, text, newTab: item.getAttribute('target') === '_blank' });
        }
    }
    if (footer.length > MAX_CARD_FOOTER_LINKS) return null;
    const picture = childrenWithClass(element, 'card-image')[0]?.querySelector('img');
    const image = picture ? read.image(picture) : null;
    const header = childrenWithClass(element, 'card-header')[0];
    const title = read.title(
        header ? childrenWithClass(header, 'card-header-title')[0] : undefined,
    );
    const body = childrenWithClass(element, 'card-content')[0];
    const inner = body ? (childrenWithClass(body, 'content')[0] ?? body) : undefined;
    return [
        {
            type: 'card',
            ...(image
                ? { image: { src: image.src, ...(image.alt ? { alt: image.alt } : {}) } }
                : {}),
            ...(title ? { title } : {}),
            content: inner ? read.blocks(inner) : [],
            footer,
        },
    ];
}

/**
 * The Bulma part an element is, read into its node, or null when it is not one. A class
 * the part does not name is not kept, and a part over its limits is read as the blocks it
 * holds.
 */
export function readBulmaPart(element: Element, read: PartReader): Block[] | null {
    if (hasClass(element, 'box')) return [{ type: 'box', content: read.blocks(element) }];
    if (hasClass(element, 'notification'))
        return [
            {
                type: 'notification',
                color: bulmaColorOf(element),
                light: hasClass(element, 'is-light'),
                close: Array.from(element.children).some(isCloseButton),
                content: read.blocks(element),
            },
        ];
    if (hasClass(element, 'message')) {
        const header = childrenWithClass(element, 'message-header')[0];
        const body = childrenWithClass(element, 'message-body')[0];
        const title = read.title(
            header ? Array.from(header.children).find((child) => tagOf(child) === 'p') : undefined,
        );
        return [
            {
                type: 'message',
                color: bulmaColorOf(element),
                size: bulmaSizeOf(element),
                close: header ? Array.from(header.children).some(isCloseButton) : false,
                ...(title ? { title } : {}),
                content: body ? read.blocks(body) : [],
            },
        ];
    }
    if (hasClass(element, 'tags')) return readTags(element);
    if (hasClass(element, 'columns')) return readColumns(element, read);
    if (hasClass(element, 'card')) return readCard(element, read);
    return null;
}
