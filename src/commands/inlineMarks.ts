/**
 * Bold, italic, underline, strikethrough, superscript and subscript, written by the
 * editor on the selected range instead of by the browser's formatting command. They
 * write the same elements the browser wrote (b, i, u, strike, sup, sub) and read the
 * other spellings of a mark (strong, em, s, del) as that mark.
 */
interface InlineMark {
    tag: string;
    reads: string[];
    /** A mark that cannot hold this one: superscript and subscript take each other off. */
    excludes?: string;
}

export const INLINE_MARKS: Record<string, InlineMark> = {
    bold: { tag: 'b', reads: ['B', 'STRONG'] },
    italic: { tag: 'i', reads: ['I', 'EM'] },
    underline: { tag: 'u', reads: ['U'] },
    strikethrough: { tag: 'strike', reads: ['STRIKE', 'S', 'DEL'] },
    superscript: { tag: 'sup', reads: ['SUP'], excludes: 'subscript' },
    subscript: { tag: 'sub', reads: ['SUB'], excludes: 'superscript' },
};

/** The input types the browser sends for its own marks, and the mark each one is. */
export const MARK_INPUT_TYPES: Record<string, string> = {
    formatBold: 'bold',
    formatItalic: 'italic',
    formatUnderline: 'underline',
    formatStrikeThrough: 'strikethrough',
    formatSuperscript: 'superscript',
    formatSubscript: 'subscript',
};

export function isInlineMark(id: string): boolean {
    return Object.hasOwn(INLINE_MARKS, id);
}

const BLOCK_CONTAINERS = new Set(['UL', 'OL', 'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR']);
const BLOCKS =
    /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|DIV|DL|FIGURE|FOOTER|FORM|H[1-6]|HEADER|HR|LI|MAIN|NAV|OL|P|PRE|SECTION|TABLE|UL)$/;

/** The element of the mark around a node, inside the content, or null. */
function markAround(node: Node, root: HTMLElement, id: string): HTMLElement | null {
    const reads = INLINE_MARKS[id]?.reads ?? [];
    let element: HTMLElement | null = node instanceof HTMLElement ? node : node.parentElement;
    while (element && element !== root && root.contains(element)) {
        if (reads.includes(element.tagName)) return element;
        element = element.parentElement;
    }
    return null;
}

function rangeInside(root: HTMLElement): Range | null {
    const selection = window.getSelection();
    if (!selection?.rangeCount) return null;
    const range = selection.getRangeAt(0);
    return root.contains(range.commonAncestorContainer) ? range : null;
}

/** Whitespace between blocks, which a mark must not wrap. */
function isLayoutWhitespace(text: Text, root: HTMLElement): boolean {
    if ((text.data ?? '').trim()) return false;
    const parent = text.parentElement;
    if (!parent || parent === root || BLOCK_CONTAINERS.has(parent.tagName)) return true;
    const isBlock = (node: Node | null): boolean =>
        node instanceof HTMLElement && BLOCKS.test(node.tagName);
    return isBlock(text.previousSibling) || isBlock(text.nextSibling);
}

/** The text nodes the range covers, split at its ends so each is covered whole. */
export function coveredText(range: Range, root: HTMLElement): Text[] {
    let { startContainer: start, startOffset, endContainer: end, endOffset } = range;
    if (end instanceof Text && endOffset > 0 && endOffset < end.length) end.splitText(endOffset);
    if (start instanceof Text && startOffset > 0 && startOffset < start.length) {
        const rest = start.splitText(startOffset);
        if (end === start) {
            end = rest;
            endOffset -= startOffset;
        }
        start = rest;
        startOffset = 0;
    }
    range.setStart(start, startOffset);
    range.setEnd(end, endOffset);
    const container = range.commonAncestorContainer;
    if (container instanceof Text)
        return container.length && !isLayoutWhitespace(container, root) ? [container] : [];
    const texts: Text[] = [];
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node as Text;
        if (!text.length || !range.intersectsNode(text)) continue;
        if (text === range.endContainer && range.endOffset === 0) continue;
        if (text === range.startContainer && range.startOffset === text.length) continue;
        if (!isLayoutWhitespace(text, root)) texts.push(text);
    }
    return texts;
}

function hasContent(node: Node): boolean {
    if (node instanceof Element)
        return Boolean(node.textContent) || node.querySelector('img,br,hr') !== null;
    return Boolean(node.textContent);
}

/** Takes a run of a mark's content out of the mark, splitting the mark around it. */
export function unwrapRun(mark: HTMLElement, first: Node, last: Node): void {
    const head = document.createRange();
    head.setStart(mark, 0);
    head.setEndBefore(first);
    const before = mark.cloneNode(false) as HTMLElement;
    before.append(head.extractContents());
    const tail = document.createRange();
    tail.setStartAfter(last);
    tail.setEnd(mark, mark.childNodes.length);
    const after = mark.cloneNode(false) as HTMLElement;
    after.append(tail.extractContents());
    if (hasContent(before)) mark.before(before);
    if (hasContent(after)) mark.after(after);
    mark.replaceWith(...mark.childNodes);
}

function removeMark(texts: Text[], root: HTMLElement, id: string): void {
    const runs = new Map<HTMLElement, { first: Text; last: Text }>();
    for (const text of texts) {
        const mark = markAround(text, root, id);
        if (!mark) continue;
        const run = runs.get(mark);
        if (run) run.last = text;
        else runs.set(mark, { first: text, last: text });
    }
    for (const [mark, { first, last }] of runs) unwrapRun(mark, first, last);
}

function isPlainMark(node: Node | null, tag: string): node is HTMLElement {
    return (
        node instanceof HTMLElement &&
        node.tagName === tag.toUpperCase() &&
        node.attributes.length === 0
    );
}

function addMark(texts: Text[], root: HTMLElement, id: string): void {
    const tag = INLINE_MARKS[id]?.tag;
    if (!tag) return;
    for (const text of texts) {
        if (markAround(text, root, id)) continue;
        const previous = text.previousSibling;
        if (isPlainMark(previous, tag)) {
            previous.append(text);
            continue;
        }
        const element = document.createElement(tag);
        text.before(element);
        element.append(text);
        const next = element.nextSibling;
        if (isPlainMark(next, tag)) {
            element.append(...next.childNodes);
            next.remove();
        }
    }
}

export function selectTexts(first: Text, last: Text): void {
    const selection = window.getSelection();
    const range = document.createRange();
    range.setStart(first, 0);
    range.setEnd(last, last.length);
    selection?.removeAllRanges();
    selection?.addRange(range);
}

/** Marks toggled at a caret, kept until text is typed there or the caret moves. */
interface PendingMarks {
    root: HTMLElement;
    node: Node;
    offset: number;
    marks: Map<string, boolean>;
}
let pending: PendingMarks | null = null;

function pendingAt(root: HTMLElement, range: Range): PendingMarks | null {
    if (
        pending &&
        pending.root === root &&
        range.collapsed &&
        pending.node === range.startContainer &&
        pending.offset === range.startOffset
    )
        return pending;
    pending = null;
    return null;
}

/** Whether the mark is on at the caret or over the whole selection. */
export function isInlineMarkActive(root: HTMLElement, id: string): boolean {
    const range = rangeInside(root);
    if (!range) return false;
    if (range.collapsed) {
        const waiting = pendingAt(root, range)?.marks.get(id);
        return waiting ?? Boolean(markAround(range.startContainer, root, id));
    }
    const container = range.commonAncestorContainer;
    const texts: Text[] = [];
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    if (container instanceof Text) texts.push(container);
    for (let node = walker.nextNode(); node; node = walker.nextNode())
        if ((node as Text).length && range.intersectsNode(node)) texts.push(node as Text);
    const covered = texts.filter((text) => !isLayoutWhitespace(text, root));
    return covered.length > 0 && covered.every((text) => markAround(text, root, id));
}

/**
 * Puts the mark on the selection, or takes it off when the whole selection has it. At a
 * caret nothing changes yet: the mark waits for the text typed there. Answers whether
 * the content changed.
 */
export function toggleInlineMark(root: HTMLElement, id: string): boolean {
    const mark = INLINE_MARKS[id];
    const range = rangeInside(root);
    if (!mark || !range) return false;
    if (range.collapsed) {
        const waiting = pendingAt(root, range) ?? {
            root,
            node: range.startContainer,
            offset: range.startOffset,
            marks: new Map<string, boolean>(),
        };
        const on = !isInlineMarkActive(root, id);
        waiting.marks.set(id, on);
        if (on && mark.excludes) waiting.marks.set(mark.excludes, false);
        pending = waiting;
        return false;
    }
    const texts = coveredText(range, root);
    if (!texts.length) return false;
    const on = !texts.every((text) => markAround(text, root, id));
    if (on) {
        if (mark.excludes) removeMark(texts, root, mark.excludes);
        addMark(texts, root, id);
    } else removeMark(texts, root, id);
    selectTexts(texts[0] as Text, texts.at(-1) as Text);
    return true;
}

/** The marks around the caret, inside the content, innermost first. */
function marksAround(node: Node, root: HTMLElement): HTMLElement[] {
    const found: HTMLElement[] = [];
    let element = node instanceof HTMLElement ? node : node.parentElement;
    while (element && element !== root && root.contains(element)) {
        if (markIdOf(element)) found.push(element);
        element = element.parentElement;
    }
    return found;
}

function markIdOf(element: HTMLElement): string | undefined {
    return Object.entries(INLINE_MARKS).find(([, mark]) =>
        mark.reads.includes(element.tagName),
    )?.[0];
}

/**
 * Text typed at a caret where marks wait goes in with those marks: new marks around it,
 * and a mark turned off is split at the caret so the text sits outside it. Answers
 * whether it placed the text; the caller then stops the browser's own insert.
 */
export function insertWithPendingMarks(root: HTMLElement, text: string): boolean {
    const range = rangeInside(root);
    const waiting = range ? pendingAt(root, range) : null;
    pending = null;
    if (!range || !waiting || !text) return false;
    const around = marksAround(range.startContainer, root);
    const off = around.filter((element) => waiting.marks.get(markIdOf(element) ?? '') === false);
    let node: Node = document.createTextNode(text);
    const typed = node as Text;
    for (const [id, on] of waiting.marks) {
        if (!on || around.some((element) => markIdOf(element) === id)) continue;
        const tag = INLINE_MARKS[id]?.tag;
        if (!tag) continue;
        const element = document.createElement(tag);
        element.append(node);
        node = element;
    }
    const outer = off.at(-1);
    if (outer) {
        // The marks inside the outermost one turned off, and not turned off themselves,
        // stay on the typed text.
        for (const element of around.slice(0, around.indexOf(outer))) {
            if (off.includes(element)) continue;
            const copy = element.cloneNode(false) as HTMLElement;
            copy.append(node);
            node = copy;
        }
        const tail = document.createRange();
        tail.setStart(range.startContainer, range.startOffset);
        tail.setEnd(outer, outer.childNodes.length);
        const after = outer.cloneNode(false) as HTMLElement;
        after.append(tail.extractContents());
        outer.after(node);
        if (hasContent(after)) node.parentNode?.insertBefore(after, node.nextSibling);
        if (!hasContent(outer)) outer.remove();
    } else range.insertNode(node);
    const selection = window.getSelection();
    const caret = document.createRange();
    caret.setStart(typed, typed.length);
    caret.collapse(true);
    selection?.removeAllRanges();
    selection?.addRange(caret);
    return true;
}
