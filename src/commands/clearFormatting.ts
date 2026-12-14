import { closestBlock, formatBlocks, rangeInside } from './blockCommands';
import { coveredText, selectTexts, unwrapRun } from './inlineMarks';

/**
 * Clear formatting, written by the editor. It does what the browser's removeFormat and
 * unlink did, measured in Chrome on 2026-12-13, then puts the blocks back to
 * paragraphs as before.
 *
 * - The formatting elements Chrome took away are taken off the selected text, split
 *   around it where they hold more. del, mark, abbr and the others stay.
 * - A span loses its text styles; it goes when nothing else is left on it.
 * - The blocks the selection touches lose their text styles too, such as text-align
 *   and color; a margin, a background or a direction stays.
 * - The selected text leaves its links.
 * - At a caret nothing but the block changes.
 *
 * One difference: where a style is left empty the attribute goes, where Chrome left
 * style="".
 */

/** The elements removeFormat took away in Chrome. */
const FORMATTING = new Set([
    'B',
    'BIG',
    'CITE',
    'CODE',
    'DFN',
    'EM',
    'FONT',
    'I',
    'INS',
    'KBD',
    'NOBR',
    'Q',
    'S',
    'SAMP',
    'SMALL',
    'STRIKE',
    'STRONG',
    'SUB',
    'SUP',
    'TT',
    'U',
    'VAR',
]);

/** The text styles removeFormat took off a block in Chrome. */
const BLOCK_STYLES = [
    'color',
    'font-family',
    'font-size',
    'font-style',
    'font-variant',
    'font-weight',
    'letter-spacing',
    'text-align',
    'text-decoration',
    'text-indent',
    'text-transform',
    'white-space',
    'word-spacing',
];

/** On a span Chrome took the background color off as well. */
const INLINE_STYLES = [...BLOCK_STYLES, 'background-color'];

export function clearFormatting(root: HTMLElement): boolean {
    const range = rangeInside(root);
    if (!range) return false;
    let changed = false;
    if (!range.collapsed) {
        const texts = coveredText(range, root);
        const first = texts[0];
        const last = texts.at(-1);
        if (first && last) {
            changed = removeAround(texts, root, isCleared) || changed;
            changed = clearBlockStyles(texts, root) || changed;
            selectTexts(first, last);
        }
    }
    return formatBlocks(root, 'p') || changed;
}

/**
 * Takes the selected text out of its links, splitting a link around a part of it, as
 * the browser's unlink did. At a caret nothing changes.
 */
export function unlinkSelection(root: HTMLElement): boolean {
    const range = rangeInside(root);
    if (!range || range.collapsed) return false;
    const texts = coveredText(range, root);
    const first = texts[0];
    const last = texts.at(-1);
    if (!first || !last) return false;
    const changed = removeAround(texts, root, isLink);
    selectTexts(first, last);
    return changed;
}

function isLink(element: HTMLElement): boolean {
    return element.tagName === 'A' && element.hasAttribute('href');
}

/** Takes the elements the test picks off the texts; a styled span only loses its styles. */
function removeAround(
    texts: Text[],
    root: HTMLElement,
    isTaken: (element: HTMLElement) => boolean,
): boolean {
    const runs = new Map<HTMLElement, { first: Text; last: Text }>();
    for (const text of texts) {
        const block = closestBlock(text, root) ?? root;
        for (let element = text.parentElement; element && element !== block;) {
            const parent: HTMLElement | null = element.parentElement;
            if (isTaken(element)) {
                const run = runs.get(element);
                if (run) run.last = text;
                else runs.set(element, { first: text, last: text });
            }
            element = parent;
        }
    }
    for (const [element, { first, last }] of runs) {
        if (!element.isConnected) continue;
        if (element.tagName === 'SPAN') clearSpan(element, first, last);
        else unwrapRun(element, first, last);
    }
    return runs.size > 0;
}

function isCleared(element: HTMLElement): boolean {
    if (FORMATTING.has(element.tagName)) return true;
    if (isLink(element)) return true;
    return element.tagName === 'SPAN' && INLINE_STYLES.some((name) => hasStyle(element, name));
}

function hasStyle(element: HTMLElement, name: string): boolean {
    return element.style.getPropertyValue(name) !== '';
}

/**
 * Takes the text styles off the part of a span that holds the run. The span goes when
 * nothing is left on it; a class, a data attribute or a margin keep it.
 */
function clearSpan(span: HTMLElement, first: Node, last: Node): void {
    splitAround(span, first, last);
    removeStyles(span, INLINE_STYLES);
    if (span.attributes.length === 0) span.replaceWith(...span.childNodes);
}

/** Splits an element so that it holds only the run, the rest going to copies of it. */
function splitAround(element: HTMLElement, first: Node, last: Node): void {
    const head = document.createRange();
    head.setStart(element, 0);
    head.setEndBefore(first);
    const before = element.cloneNode(false) as HTMLElement;
    before.append(head.extractContents());
    const tail = document.createRange();
    tail.setStartAfter(last);
    tail.setEnd(element, element.childNodes.length);
    const after = element.cloneNode(false) as HTMLElement;
    after.append(tail.extractContents());
    if (before.textContent || before.querySelector('img,br')) element.before(before);
    if (after.textContent || after.querySelector('img,br')) element.after(after);
}

/** Takes the text styles off the blocks the texts are in. */
function clearBlockStyles(texts: Text[], root: HTMLElement): boolean {
    const blocks = new Set<HTMLElement>();
    for (const text of texts) {
        const block = closestBlock(text, root);
        if (block) blocks.add(block);
    }
    let changed = false;
    for (const block of blocks) changed = removeStyles(block, BLOCK_STYLES) || changed;
    return changed;
}

function removeStyles(element: HTMLElement, names: string[]): boolean {
    if (!element.hasAttribute('style')) return false;
    const before = element.getAttribute('style');
    for (const name of names) element.style.removeProperty(name);
    if (!element.style.length) element.removeAttribute('style');
    return element.getAttribute('style') !== before;
}
