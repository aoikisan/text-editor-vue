/**
 * Alignment, indent and outdent of the blocks the selection touches, written by the
 * editor instead of by the browser's formatting command. They write what the browser
 * wrote, measured in Chrome on 2026-12-13: text-align on each block, and a blockquote
 * with a 40px start margin around a run of blocks. List items are left to the browser
 * until the lists are written by the editor too.
 */
export const ALIGNMENTS: Record<string, string> = {
    alignleft: 'left',
    aligncenter: 'center',
    alignright: 'right',
    alignjustify: 'justify',
};

/** The style the browser gave an indent, kept so content indented before reads the same. */
export const INDENT_STYLE = 'margin: 0 0 0 40px; border: none; padding: 0px;';

const BLOCK_TAGS = new Set([
    'ADDRESS',
    'ARTICLE',
    'ASIDE',
    'BLOCKQUOTE',
    'DD',
    'DIV',
    'DT',
    'FIGCAPTION',
    'FOOTER',
    'H1',
    'H2',
    'H3',
    'H4',
    'H5',
    'H6',
    'HEADER',
    'LI',
    'P',
    'PRE',
    'SECTION',
    'TD',
    'TH',
]);
const STRUCTURE_TAGS = new Set(['UL', 'OL', 'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'HR']);
const CELLS = new Set(['TD', 'TH']);

export function isAlignment(id: string): boolean {
    return Object.hasOwn(ALIGNMENTS, id);
}

function isBlock(node: Node | null): node is HTMLElement {
    return (
        node instanceof HTMLElement &&
        (BLOCK_TAGS.has(node.tagName) || STRUCTURE_TAGS.has(node.tagName))
    );
}

/** The nearest block around a node inside the content, or null where there is none. */
export function closestBlock(node: Node, root: HTMLElement): HTMLElement | null {
    let element: HTMLElement | null = node instanceof HTMLElement ? node : node.parentElement;
    while (element && element !== root && !BLOCK_TAGS.has(element.tagName))
        element = element.parentElement;
    return element && element !== root ? element : null;
}

export function rangeInside(root: HTMLElement): Range | null {
    const selection = window.getSelection();
    if (!selection?.rangeCount) return null;
    const range = selection.getRangeAt(0);
    return root.contains(range.commonAncestorContainer) ? range : null;
}

/** The nodes that hold what the range covers: its text, images and breaks. */
function coveredLeaves(range: Range): Node[] {
    const start = range.startContainer.childNodes[range.startOffset] ?? range.startContainer;
    if (range.collapsed) return [start];
    const leaves: Node[] = [];
    const container = range.commonAncestorContainer;
    if (container instanceof Text) return [container];
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_ALL);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.firstChild || !range.intersectsNode(node)) continue;
        if (node instanceof Text && !node.data.trim()) continue;
        if (node === range.endContainer && range.endOffset === 0) continue;
        leaves.push(node);
    }
    return leaves.length ? leaves : [start];
}

/** The run of inline siblings around a node, up to a block or a break on each side. */
function inlineRun(node: Node): Node[] {
    const run = [node];
    for (let next = node.previousSibling; next && !isBlock(next); next = next.previousSibling) {
        if (next.nodeName === 'BR') break;
        run.unshift(next);
    }
    for (let next = node.nextSibling; next && !isBlock(next); next = next.nextSibling) {
        run.push(next);
        if (next.nodeName === 'BR') break;
    }
    return run;
}

/** The child of `parent` that holds `node`, or the node itself. */
function childOf(parent: Node, node: Node): Node {
    let current = node;
    while (current.parentNode && current.parentNode !== parent) current = current.parentNode;
    return current;
}

/**
 * The block each covered node belongs to, in document order. Text that sits in the
 * content itself, or for an indent directly in a table cell, is a run of its own; the
 * wrap function says what it is put in.
 */
export function blocksFor(
    root: HTMLElement,
    range: Range,
    wrapRun: (run: Node[]) => HTMLElement,
    runInCells: boolean,
): HTMLElement[] {
    const blocks: HTMLElement[] = [];
    for (const leaf of coveredLeaves(range)) {
        let element: HTMLElement | null =
            leaf instanceof HTMLElement && isBlock(leaf) ? leaf : leaf.parentElement;
        while (element && element !== root && !BLOCK_TAGS.has(element.tagName))
            element = element.parentElement;
        if (!element) continue;
        if (element === root || (runInCells && CELLS.has(element.tagName))) {
            if (leaf === element) continue;
            const block = wrapRun(inlineRun(childOf(element, leaf)));
            if (!blocks.includes(block)) blocks.push(block);
            continue;
        }
        if (!blocks.includes(element)) blocks.push(element);
    }
    return blocks;
}

export function wrapIn(run: Node[], element: HTMLElement): HTMLElement {
    const first = run[0];
    if (!first) return element;
    first.parentNode?.insertBefore(element, first);
    element.append(...run);
    return element;
}

/** Keeps the selection while blocks move around it, and puts it back after. */
export function keepSelection(change: () => boolean): boolean {
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    const ends = range
        ? ([range.startContainer, range.startOffset, range.endContainer, range.endOffset] as const)
        : null;
    const changed = change();
    if (ends && selection && ends[0].isConnected && ends[2].isConnected) {
        const restored = document.createRange();
        restored.setStart(ends[0], ends[1]);
        restored.setEnd(ends[2], ends[3]);
        selection.removeAllRanges();
        selection.addRange(restored);
    }
    return changed;
}

/** The alignment of a block as it is drawn: left, center, right or justify. */
function drawnAlignment(block: HTMLElement): string {
    const value = getComputedStyle(block).textAlign || block.style.textAlign;
    if (value === 'center' || value === 'justify') return value;
    if (value === 'right' || value === 'end') return 'right';
    return 'left';
}

/** Aligns the blocks the selection touches. Answers whether the content changed. */
export function alignBlocks(root: HTMLElement, id: string): boolean {
    const value = ALIGNMENTS[id];
    const range = rangeInside(root);
    if (!value || !range) return false;
    return keepSelection(() => {
        let changed = false;
        const blocks = blocksFor(
            root,
            range,
            (run) => wrapIn(run, document.createElement('div')),
            false,
        );
        for (const block of blocks) {
            // A block drawn at the start already is left as it is, as the browser left it.
            if (value === 'left' && !block.style.textAlign && drawnAlignment(block) === 'left')
                continue;
            if (block.style.textAlign === value) continue;
            block.style.textAlign = value;
            changed = true;
        }
        return changed;
    });
}

/** Whether the block at the start of the selection is drawn with this alignment. */
export function isAlignmentActive(root: HTMLElement, id: string): boolean {
    const range = rangeInside(root);
    if (!range) return false;
    let element: HTMLElement | null =
        range.startContainer instanceof HTMLElement
            ? range.startContainer
            : range.startContainer.parentElement;
    while (element && element !== root && !BLOCK_TAGS.has(element.tagName))
        element = element.parentElement;
    if (!element || !root.contains(element)) return false;
    return drawnAlignment(element) === ALIGNMENTS[id];
}

export function inListItem(root: HTMLElement, range: Range): boolean {
    return coveredLeaves(range).some((leaf) => {
        const element = leaf instanceof Element ? leaf : leaf.parentElement;
        const item = element?.closest('li');
        return Boolean(item && root.contains(item));
    });
}

function indentStyle(): HTMLElement {
    const quote = document.createElement('blockquote');
    quote.setAttribute('style', INDENT_STYLE);
    return quote;
}

/** Splits the blocks into runs of siblings that follow each other. */
export function siblingRuns(blocks: HTMLElement[]): HTMLElement[][] {
    const runs: HTMLElement[][] = [];
    for (const block of blocks) {
        const run = runs.at(-1);
        const last = run?.at(-1);
        if (
            run &&
            last &&
            last.parentNode === block.parentNode &&
            last.nextElementSibling === block
        )
            run.push(block);
        else runs.push([block]);
    }
    return runs;
}

function indentBlocks(root: HTMLElement, range: Range): boolean {
    // Loose text is wrapped in its quote as it is found, and is indented already.
    const wrapped = new Set<HTMLElement>();
    const blocks = blocksFor(
        root,
        range,
        (run) => {
            const quote = wrapIn(run, indentStyle());
            wrapped.add(quote);
            return quote;
        },
        true,
    );
    for (const run of siblingRuns(blocks.filter((block) => !wrapped.has(block)))) {
        const quote = indentStyle();
        run[0]?.before(quote);
        quote.append(...run);
    }
    return blocks.length > 0;
}

function hasContent(node: Node): boolean {
    if (node instanceof Element)
        return Boolean(node.textContent?.trim()) || node.querySelector('img,br,hr,table') !== null;
    return Boolean(node.textContent?.trim());
}

/** Takes the blocks out of the quote around them, splitting the quote where it holds more. */
function liftOut(quote: HTMLElement, first: Node, last: Node): void {
    const head = document.createRange();
    head.setStart(quote, 0);
    head.setEndBefore(first);
    const before = quote.cloneNode(false) as HTMLElement;
    before.append(head.extractContents());
    const tail = document.createRange();
    tail.setStartAfter(last);
    tail.setEnd(quote, quote.childNodes.length);
    const after = quote.cloneNode(false) as HTMLElement;
    after.append(tail.extractContents());
    if (hasContent(before)) quote.before(before);
    if (hasContent(after)) quote.after(after);
    quote.replaceWith(...quote.childNodes);
}

function outdentBlocks(root: HTMLElement, range: Range): boolean {
    const blocks = blocksFor(root, range, (run) => run[0]?.parentElement ?? root, false);
    const runs = new Map<HTMLElement, { first: Node; last: Node }>();
    for (const block of blocks) {
        // Text directly in a quote comes out whole, as the browser took it out.
        if (block.tagName === 'BLOCKQUOTE' && block.firstChild && block.lastChild) {
            runs.set(block, { first: block.firstChild, last: block.lastChild });
            continue;
        }
        const quote = block.parentElement?.closest('blockquote') ?? null;
        if (!quote || !root.contains(quote)) continue;
        const child = childOf(quote, block);
        const run = runs.get(quote);
        if (run) run.last = child;
        else runs.set(quote, { first: child, last: child });
    }
    for (const [quote, { first, last }] of runs) liftOut(quote, first, last);
    return runs.size > 0;
}

/**
 * Indents or outdents the blocks the selection touches. Answers whether the content
 * changed, or null in a list item, where the list code moves the items instead.
 */
export function moveBlocks(root: HTMLElement, id: 'indent' | 'outdent'): boolean | null {
    const range = rangeInside(root);
    if (!range) return false;
    if (inListItem(root, range)) return null;
    return keepSelection(() =>
        id === 'indent' ? indentBlocks(root, range) : outdentBlocks(root, range),
    );
}

/** The block formats the browser's formatBlock took; any other value changes nothing. */
const BLOCK_FORMATS = new Set([
    'address',
    'article',
    'aside',
    'blockquote',
    'dd',
    'div',
    'dt',
    'footer',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'header',
    'p',
    'pre',
    'section',
]);

/**
 * Gives the blocks the selection touches the tag asked for, as the browser's formatBlock
 * did, measured in Chrome on 2026-12-13. Blocks next to each other that change are
 * joined into one, with a line break between them and the empty ones left out, and the
 * new block keeps only the style of the last one that has a style. A block that has the
 * tag already is left
 * as it is. Text in the content itself, in a cell or in a list item goes into a new
 * block where it is, so a list item keeps its list; a paragraph is not put in a list item,
 * where the browser's list stayed as it was. A pre's line ends become breaks.
 */
export function formatBlocks(root: HTMLElement, value: string): boolean {
    const tag = value.replace(/[<>]/g, '').trim().toLowerCase();
    const range = rangeInside(root);
    if (!BLOCK_FORMATS.has(tag) || !range) return false;
    const wrapped = new WeakSet<HTMLElement>();
    const wrap = (run: Node[]): HTMLElement => {
        const element = wrapIn(run, document.createElement('div'));
        wrapped.add(element);
        return element;
    };
    let first: HTMLElement | null = null;
    const changed = keepBlockSelection(root, () => {
        const blocks = blocksFor(root, range, wrap, true).map((block) =>
            block.tagName !== 'LI' ? block : tag === 'p' ? null : itemContent(block, wrap),
        );
        const changing = blocks.filter(
            (block): block is HTMLElement =>
                block !== null && (wrapped.has(block) || block.tagName.toLowerCase() !== tag),
        );
        for (const run of siblingRuns(changing)) {
            const made = joinAs(run, tag);
            first ??= made;
        }
        return changing.length > 0;
    });
    if (changed && !rangeInside(root)) placeCaretIn(first);
    return changed;
}

/** The text of a list item that is not in a block of its own, put in a block. */
function itemContent(item: HTMLElement, wrap: (run: Node[]) => HTMLElement): HTMLElement | null {
    const run: Node[] = [];
    for (const child of item.childNodes) {
        if (isBlock(child)) break;
        run.push(child);
    }
    return run.some(hasContent) ? wrap(run) : null;
}

/** Puts the run of blocks into one new block of the tag, in place of them. */
function joinAs(run: HTMLElement[], tag: string): HTMLElement {
    const made = document.createElement(tag);
    const style = [...run]
        .reverse()
        .find((block) => block.hasAttribute('style'))
        ?.getAttribute('style');
    if (style) made.setAttribute('style', style);
    const parts = run.length > 1 ? run.filter(hasText) : run;
    parts.forEach((block, index) => {
        if (index > 0) made.append(document.createElement('br'));
        const nodes = [...block.childNodes];
        if (parts.length > 1 && nodes.at(-1)?.nodeName === 'BR' && nodes.length > 1) nodes.pop();
        if (block.tagName === 'PRE' && tag !== 'pre') made.append(...nodes.flatMap(linesOf));
        else made.append(...nodes);
    });
    run[0]?.before(made);
    for (const block of run) block.remove();
    return made;
}

function hasText(block: HTMLElement): boolean {
    return Boolean(block.textContent?.trim()) || block.querySelector('img,table,hr') !== null;
}

/** A pre's text with its line ends as breaks. */
function linesOf(node: Node): Node[] {
    if (!(node instanceof Text) || !node.data.includes('\n')) return [node];
    const nodes: Node[] = [];
    node.data.split('\n').forEach((line, index) => {
        if (index > 0) nodes.push(document.createElement('br'));
        if (line) nodes.push(document.createTextNode(line));
    });
    return nodes;
}

/**
 * Keeps the selection while blocks are replaced. Where an end sat on an element whose
 * children changed, it is held at the nearest place that is still there.
 */
function keepBlockSelection(root: HTMLElement, change: () => boolean): boolean {
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    const ends = range
        ? ([range.startContainer, range.startOffset, range.endContainer, range.endOffset] as const)
        : null;
    const changed = change();
    if (!ends || !selection) return changed;
    const [startNode, startOffset, endNode, endOffset] = ends;
    if (!startNode.isConnected || !endNode.isConnected || !root.contains(startNode)) {
        selection.removeAllRanges();
        return changed;
    }
    const restored = document.createRange();
    restored.setStart(startNode, Math.min(startOffset, lengthOf(startNode)));
    restored.setEnd(endNode, Math.min(endOffset, lengthOf(endNode)));
    selection.removeAllRanges();
    selection.addRange(restored);
    return changed;
}

function lengthOf(node: Node): number {
    return node instanceof CharacterData ? node.length : node.childNodes.length;
}

function placeCaretIn(element: HTMLElement | null): void {
    if (!element) return;
    const range = document.createRange();
    range.selectNodeContents(element);
    range.collapse(true);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
}
