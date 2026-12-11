import type { Block, Inline, LinkContent } from './schema';

/** The prefix an anchor's id carries in HTML, and a link to that anchor with it. */
export const ANCHOR_PREFIX = 'doc-';

/** The pixels one step of indent is: what the editor's own indent uses. */
export const INDENT_STEP = 40;

function visitRun(nodes: Inline[], visit: (node: Inline | LinkContent) => void): void {
    for (const node of nodes) {
        visit(node);
        if (node.type === 'link') node.content.forEach(visit);
        if (node.type === 'button') node.content.forEach(visit);
    }
}

/**
 * Calls `visit` with every inline node of the blocks: the content of a link and a button,
 * and the titles of a message and a card, included.
 */
export function forEachInline(blocks: Block[], visit: (node: Inline | LinkContent) => void): void {
    for (const block of blocks) {
        switch (block.type) {
            case 'paragraph':
            case 'heading':
                visitRun(block.content, visit);
                break;
            case 'quote':
            case 'box':
            case 'notification':
                forEachInline(block.content, visit);
                break;
            case 'message':
            case 'card':
                visitRun(block.title ?? [], visit);
                forEachInline(block.content, visit);
                break;
            case 'columns':
                for (const column of block.columns) forEachInline(column.content, visit);
                break;
            case 'list':
                for (const item of block.items) forEachInline(item.content, visit);
                break;
            case 'table':
                for (const row of block.rows)
                    for (const cell of row.cells) forEachInline(cell.content, visit);
                break;
            default:
                break;
        }
    }
}

/** The ids of the anchors in the blocks. */
export function anchorIds(blocks: Block[]): Set<string> {
    const ids = new Set<string>();
    forEachInline(blocks, (node) => {
        if (node.type === 'anchor') ids.add(node.id);
    });
    return ids;
}
