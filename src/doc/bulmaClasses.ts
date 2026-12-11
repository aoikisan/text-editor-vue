import type {
    BulmaColor,
    BulmaSize,
    ButtonNode,
    ColumnNode,
    ColumnsNode,
    MessageNode,
    NotificationNode,
    TagItem,
    TagsNode,
} from './schema';

/**
 * The Bulma 1.0.4 classes of each part, from its fixed fields. `docToHtml` and the editor
 * both take them from here, so a part is written the same way by both. No name comes from
 * the document's text.
 */

function colorClass(color: BulmaColor): string {
    return color === 'default' ? '' : `is-${color}`;
}

function sizeClass(size: BulmaSize): string {
    return size === 'normal' ? '' : `is-${size}`;
}

function names(list: string[]): string {
    return list.filter(Boolean).join(' ');
}

export function notificationClasses(node: Omit<NotificationNode, 'type' | 'content'>): string {
    return names(['notification', colorClass(node.color), node.light ? 'is-light' : '']);
}

export function messageClasses(node: Pick<MessageNode, 'color' | 'size'>): string {
    return names(['message', colorClass(node.color), sizeClass(node.size)]);
}

export function buttonClasses(
    node: Omit<ButtonNode, 'type' | 'href' | 'newTab' | 'content'>,
): string {
    return names([
        'button',
        colorClass(node.color),
        sizeClass(node.size),
        node.light ? 'is-light' : '',
        node.outlined ? 'is-outlined' : '',
        node.rounded ? 'is-rounded' : '',
    ]);
}

export function tagsClasses(node: Pick<TagsNode, 'size'>): string {
    return names(['tags', node.size === 'normal' ? '' : `are-${node.size}`]);
}

export function tagClasses(item: Omit<TagItem, 'text'>): string {
    return names([
        'tag',
        colorClass(item.color),
        item.light ? 'is-light' : '',
        item.rounded ? 'is-rounded' : '',
    ]);
}

export function columnsClasses(node: Omit<ColumnsNode, 'type' | 'columns'>): string {
    return names([
        'columns',
        node.gap !== undefined ? `is-${node.gap}` : '',
        node.vcentered ? 'is-vcentered' : '',
        node.centered ? 'is-centered' : '',
        node.from === 'tablet' ? '' : `is-${node.from}`,
    ]);
}

/** A heading's Bulma title size, or no class for a heading without one. */
export function titleClasses(size: number | undefined): string {
    return size === undefined ? '' : `title is-${size}`;
}

/** Bulma has no lead class: a lead paragraph is its `is-size-5`, 1.25rem. */
export const LEAD_CLASS = 'is-size-5';

export function columnClasses(node: Pick<ColumnNode, 'size'>): string {
    return names(['column', node.size ? `is-${node.size}` : '']);
}
