import type { TextCountStatistics } from '../types';
import { closestPhrasingBlock, isBlockElement, liftNestedBlocks } from './dom';

const TRANSIENT_CONTENT_SELECTOR = '[data-erag-transient="true"]';

export function getPersistentHtml(root: HTMLElement): string {
    if (!root.querySelector(TRANSIENT_CONTENT_SELECTOR)) return root.innerHTML;
    const clone = root.cloneNode(true) as HTMLElement;
    clone.querySelectorAll(TRANSIENT_CONTENT_SELECTOR).forEach((element) => element.remove());
    return clone.innerHTML;
}

export function getPersistentText(root: HTMLElement): string {
    if (!root.querySelector(TRANSIENT_CONTENT_SELECTOR)) return root.textContent ?? '';
    const clone = root.cloneNode(true) as HTMLElement;
    clone.querySelectorAll(TRANSIENT_CONTENT_SELECTOR).forEach((element) => element.remove());
    return clone.textContent ?? '';
}

export function getTextCounts(root: HTMLElement): { words: number; characters: number } {
    const text = getPersistentText(root)
        .replace(/\u00a0/g, ' ')
        .trim();
    // textContent joins adjacent blocks ("one</p><p>two" -> "onetwo"); innerText keeps the breaks.
    const words = (root.innerText ?? text).trim();
    return { words: words ? words.split(/\s+/u).length : 0, characters: text.length };
}
/**
 * With `trimEnds`, for the whole document, the characters are counted as the status bar
 * counts them: a break between two blocks is not a character, and the text is trimmed.
 * The words are still split on those breaks.
 */
export function getDetailedTextCounts(value: string, trimEnds = false): TextCountStatistics {
    const text = value.replace(/\u00a0/g, ' ');
    const trimmed = text.trim();
    const counted = (trimEnds ? trimmed : text).replace(/[\r\n]/g, '');
    return {
        words: trimmed ? trimmed.split(/\s+/u).length : 0,
        charactersWithoutSpaces: text.replace(/\s/gu, '').length,
        characters: counted.length,
    };
}
export function escapeHtml(value: string): string {
    const element = document.createElement('div');
    element.textContent = value;
    return element.innerHTML;
}
export function insertAtSelection(root: HTMLElement, html: string): boolean {
    const selection = root.ownerDocument.defaultView?.getSelection();
    if (!selection) return false;
    const selectedRange = selection.rangeCount ? selection.getRangeAt(0) : null;
    const range =
        selectedRange && root.contains(selectedRange.commonAncestorContainer)
            ? selectedRange
            : createRangeAtEnd(root);

    root.focus({ preventScroll: true });
    range.deleteContents();
    const fragment = range.createContextualFragment(html);
    const last = fragment.lastChild;
    const host = [...fragment.childNodes].some(isBlockElement)
        ? closestPhrasingBlock(range.startContainer, root)
        : null;
    if (host) {
        const tail = document.createRange();
        tail.setStart(range.startContainer, range.startOffset);
        tail.setEnd(host, host.childNodes.length);
        host.append(fragment, tail.extractContents());
        liftNestedBlocks(host);
    } else range.insertNode(fragment);
    if (last) {
        placeCaretAfter(range, last);
        selection.removeAllRanges();
        selection.addRange(range);
    }
    return true;
}

function placeCaretAfter(range: Range, node: Node): void {
    if (isBlockElement(node) && !node.matches('hr,table,ul,ol,dl')) {
        const end =
            node.lastChild instanceof HTMLBRElement
                ? node.childNodes.length - 1
                : node.childNodes.length;
        range.setStart(node, end);
    } else range.setStartAfter(node);
    range.collapse(true);
}

function createRangeAtEnd(root: HTMLElement): Range {
    const range = root.ownerDocument.createRange();
    range.selectNodeContents(root);
    range.collapse(false);
    return range;
}
