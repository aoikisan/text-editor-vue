import { closestElement, liftNestedBlocks, removeRedundantInlineStyles } from '../utils/dom';
import type { NativeEditorCommand } from '../types';
import {
    blocksFor,
    formatBlocks,
    inListItem,
    keepSelection,
    rangeInside,
    siblingRuns,
    wrapIn,
} from './blockCommands';

const TEXT_BLOCK_SELECTOR = 'p,li,h1,h2,h3,h4,h5,h6,pre,blockquote,div,td,th';

export function setListStyle(
    root: HTMLElement,
    type: 'ul' | 'ol',
    style: string,
    executeCommand: NativeEditorCommand,
): boolean {
    const list = closestElement(root, type);
    if (list) {
        list.style.listStyleType = style;
        return true;
    }
    toggleList(root, type, executeCommand);
    const inserted = closestElement(root, type);
    if (!inserted) return false;
    inserted.style.listStyleType = style;
    return true;
}

/**
 * Makes the blocks the selection touches a list of this type, or takes them out of it
 * when they all are one already. The editor writes the list itself; it gives what the
 * browser's list command gave once the editor had cleaned up after it in 1.10.0: each
 * block becomes an item, the block itself goes, a list joins a plain list of its type
 * beside it, an item taken out becomes a paragraph, and an item of the other type is
 * split out of its list into a list of this one. The browser's command, the third
 * argument, is no longer called; it is kept so the callers stay as they were.
 */
export function toggleList(
    root: HTMLElement,
    type: 'ul' | 'ol',
    _executeCommand?: NativeEditorCommand,
): boolean {
    const range = rangeInside(root);
    if (!range) return false;
    if (isEmptyContent(root)) {
        root.replaceChildren(newList(type, [itemWith([document.createElement('br')])]));
        placeCaret(root.querySelector('li'));
        return true;
    }
    const changed = keepSelection(() => {
        const items = touchedItems(root, range);
        if (!items.length) return false;
        const tag = type.toUpperCase();
        const off = items.every(
            (item) => item.tagName === 'LI' && item.parentElement?.tagName === tag,
        );
        if (off) unlistItems(items);
        else listItems(items, type);
        return true;
    });
    // A caret left on the content, when the block it was on went, goes into the list.
    normalizeMovedBlocks(root);
    return changed;
}

/** Whether the selection starts in an item of a list of this type. */
export function isListActive(root: HTMLElement, type: 'ul' | 'ol'): boolean {
    const range = rangeInside(root);
    const start = range?.startContainer;
    const element = start instanceof Element ? start : start?.parentElement;
    const item = element?.closest('li');
    return Boolean(
        item && root.contains(item) && item.parentElement?.tagName === type.toUpperCase(),
    );
}

/**
 * Indents or outdents the list items the selection touches, or answers null when it is
 * not in a list item. An indented run of items goes in a list of the same kind inside
 * the list, where the browser put it. An outdented item comes out to the list around
 * its own, or becomes a paragraph when its list is at the top.
 */
export function moveListItems(root: HTMLElement, id: 'indent' | 'outdent'): boolean | null {
    const range = rangeInside(root);
    if (!range || !inListItem(root, range)) return null;
    return keepSelection(() => {
        const items = touchedItems(root, range).filter((item) => item.tagName === 'LI');
        if (id === 'indent') {
            for (const run of siblingRuns(items)) {
                const list = run[0]?.parentElement;
                if (!list) continue;
                const nested = document.createElement(list.tagName.toLowerCase());
                run[0]?.before(nested);
                nested.append(...run);
                joinLists(nested);
            }
            return items.length > 0;
        }
        for (const run of siblingRuns(items)) outdentRun(run);
        return items.length > 0;
    });
}

const LIST_TAGS = new Set(['UL', 'OL']);

function isEmptyContent(root: HTMLElement): boolean {
    return !root.textContent?.trim() && !root.querySelector('img,table,hr,li,iframe,video');
}

/** The blocks the selection touches, an item standing for every block inside it. */
function touchedItems(root: HTMLElement, range: Range): HTMLElement[] {
    const blocks = blocksFor(root, range, (run) => wrapIn(run, document.createElement('p')), true);
    const items: HTMLElement[] = [];
    for (const block of blocks) {
        const item = block.closest('li');
        const chosen = item && root.contains(item) ? item : block;
        if (!items.includes(chosen)) items.push(chosen);
    }
    return items;
}

function newList(type: string, items: HTMLElement[]): HTMLElement {
    const list = document.createElement(type);
    list.append(...items);
    return list;
}

function itemWith(nodes: Node[]): HTMLElement {
    const item = document.createElement('li');
    item.append(...nodes);
    if (!item.firstChild) item.append(document.createElement('br'));
    return item;
}

/** Splits a list so the run of its items sits in a list of its own, and answers that list. */
function splitList(list: HTMLElement, first: Node, last: Node): HTMLElement {
    const head = document.createRange();
    head.setStart(list, 0);
    head.setEndBefore(first);
    const before = list.cloneNode(false) as HTMLElement;
    before.append(head.extractContents());
    const tail = document.createRange();
    tail.setStartAfter(last);
    tail.setEnd(list, list.childNodes.length);
    const after = list.cloneNode(false) as HTMLElement;
    after.append(tail.extractContents());
    if (before.querySelector('li')) list.before(before);
    if (after.querySelector('li')) list.after(after);
    return list;
}

/** Joins a list to a plain list of its kind right before or after it. */
function joinLists(list: HTMLElement): void {
    const same = (other: Element | null): other is HTMLElement =>
        other instanceof HTMLElement &&
        other.tagName === list.tagName &&
        other.attributes.length === 0 &&
        list.attributes.length === 0;
    const previous = list.previousElementSibling;
    if (same(previous)) {
        previous.append(...list.childNodes);
        list.remove();
        list = previous;
    }
    const next = list.nextElementSibling;
    if (same(next)) {
        list.append(...next.childNodes);
        next.remove();
    }
}

function runsByList(
    items: HTMLElement[],
): Map<HTMLElement, { first: HTMLElement; last: HTMLElement }> {
    const runs = new Map<HTMLElement, { first: HTMLElement; last: HTMLElement }>();
    for (const item of items) {
        const list = item.parentElement;
        if (!list) continue;
        const run = runs.get(list);
        if (run) run.last = item;
        else runs.set(list, { first: item, last: item });
    }
    return runs;
}

/** An item taken out of its list: a paragraph, or its own blocks when it holds blocks. */
function itemToBlocks(item: HTMLElement): HTMLElement[] {
    const holdsBlocks = [...item.children].some((child) =>
        /^(P|H[1-6]|PRE|BLOCKQUOTE|DIV|UL|OL|TABLE)$/.test(child.tagName),
    );
    if (!holdsBlocks) {
        const paragraph = document.createElement('p');
        paragraph.append(...item.childNodes);
        if (!paragraph.firstChild) paragraph.append(document.createElement('br'));
        item.replaceWith(paragraph);
        return [paragraph];
    }
    const parts: HTMLElement[] = [];
    let run: HTMLElement | null = null;
    for (const child of [...item.childNodes]) {
        if (
            child instanceof HTMLElement &&
            /^(P|H[1-6]|PRE|BLOCKQUOTE|DIV|UL|OL|TABLE)$/.test(child.tagName)
        ) {
            run = null;
            parts.push(child);
            continue;
        }
        if (!run) {
            run = document.createElement('p');
            parts.push(run);
        }
        run.append(child);
    }
    const kept = parts.filter(
        (part) => part.tagName !== 'P' || part.textContent?.trim() || part.querySelector('img,br'),
    );
    item.replaceWith(...kept);
    return kept;
}

function unlistItems(items: HTMLElement[]): void {
    for (const [list, { first, last }] of runsByList(items)) {
        const middle = splitList(list, first, last);
        for (const item of [...middle.children]) itemToBlocks(item as HTMLElement);
        middle.replaceWith(...middle.childNodes);
    }
}

function listItems(items: HTMLElement[], type: 'ul' | 'ol'): void {
    const tag = type.toUpperCase();
    const lists = new Set<HTMLElement>();
    // Items of the other kind are split out of their list into a list of this kind.
    const others = items.filter(
        (item) => item.tagName === 'LI' && item.parentElement?.tagName !== tag,
    );
    for (const [list, { first, last }] of runsByList(others)) {
        const middle = splitList(list, first, last);
        const renamed = newList(type, [...middle.children] as HTMLElement[]);
        middle.replaceWith(renamed);
        lists.add(renamed);
    }
    for (const item of items)
        if (item.tagName === 'LI' && item.parentElement) lists.add(item.parentElement);
    // Every other block becomes an item; blocks that follow each other share a list.
    const blocks = items.filter((item) => item.tagName !== 'LI');
    for (const run of siblingRuns(blocks)) {
        const list = newList(type, []);
        run[0]?.before(list);
        for (const block of run) {
            list.append(itemWith([...block.childNodes]));
            block.remove();
        }
        lists.add(list);
    }
    for (const list of lists) if (list.isConnected && LIST_TAGS.has(list.tagName)) joinLists(list);
}

function outdentRun(run: HTMLElement[]): void {
    const first = run[0];
    const last = run.at(-1);
    const list = first?.parentElement;
    if (!first || !last || !list) return;
    const parent = list.parentElement;
    const middle = splitList(list, first, last);
    if (parent && LIST_TAGS.has(parent.tagName)) {
        // A list directly in a list, as the browser nests one: its items join the outer list.
        middle.replaceWith(...middle.childNodes);
        return;
    }
    if (parent?.tagName === 'LI') {
        // A list inside an item: the items come out after that item. The items that
        // followed them in the inner list stay nested, under the last item moved out.
        const rest = middle.nextElementSibling;
        const tail = rest && LIST_TAGS.has(rest.tagName) ? rest : null;
        parent.after(...middle.childNodes);
        middle.remove();
        if (tail) last.append(tail);
        return;
    }
    middle.replaceWith(...middle.childNodes);
    unlistOrphans(run);
}

/** Items that left their list at the top become paragraphs, as the browser made them. */
function unlistOrphans(items: HTMLElement[]): void {
    for (const item of items) if (item.isConnected && item.tagName === 'LI') itemToBlocks(item);
}

function placeCaret(element: Element | null): void {
    if (!element) return;
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(element);
    range.collapse(true);
    selection?.removeAllRanges();
    selection?.addRange(range);
}

/**
 * Clean up after Chrome moves paragraphs in or out of a list: lift the list out of the
 * paragraph it was nested in, wrap text left directly in the editor root in a paragraph,
 * and drop the font styles copied onto the moved text.
 */
export function normalizeMovedBlocks(root: HTMLElement): void {
    liftNestedBlocks(closestElement(root, 'li')?.parentElement?.parentElement ?? null);
    const selection = window.getSelection();
    // In an empty editor Chrome leaves the caret on the root, before the list it made.
    // It goes into the list's first item, so that formatBlock below does not wrap the
    // list in a paragraph and the keys typed next go into the item.
    if (selection?.anchorNode === root && selection.isCollapsed) {
        const block = root.childNodes[selection.anchorOffset];
        const item =
            block instanceof Element && block.matches('ul,ol') ? block.querySelector('li') : null;
        if (item) {
            const range = document.createRange();
            range.selectNodeContents(item);
            range.collapse(true);
            selection.removeAllRanges();
            selection.addRange(range);
        }
    }
    const anchor = selection?.anchorNode;
    const element = anchor instanceof Element ? anchor : anchor?.parentElement;
    if (element && root.contains(element) && element.closest(TEXT_BLOCK_SELECTOR) === root) {
        formatBlocks(root, 'p');
    }
    removeRedundantInlineStyles(root, selection?.rangeCount ? selection.getRangeAt(0) : null);
}
