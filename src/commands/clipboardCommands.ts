import { escapeHtml, insertAtSelection } from '../utils/html';
import type { ClipboardContent, NativeEditorCommand } from '../types';

let editorClipboard: ClipboardContent | null = null;

/** The elements a copied selection is not wrapped in: blocks, not formatting. */
const BLOCK_TAGS = new Set([
    'p',
    'div',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'blockquote',
    'pre',
    'ul',
    'ol',
    'li',
    'table',
    'thead',
    'tbody',
    'tfoot',
    'tr',
    'td',
    'th',
    'figure',
    'figcaption',
]);

function selectedContent(root: HTMLElement): ClipboardContent | null {
    const selection = window.getSelection();
    if (!selection?.rangeCount || selection.isCollapsed) return null;
    const range = selection.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) return null;
    const container = document.createElement('div');
    container.append(range.cloneContents());
    // A selection inside a formatted run clones as bare text. The formatting elements
    // around it, up to its block, are put back around the copy.
    const common = range.commonAncestorContainer;
    let ancestor = common instanceof Element ? common : common.parentElement;
    while (ancestor && ancestor !== root && !BLOCK_TAGS.has(ancestor.tagName.toLowerCase())) {
        const wrap = ancestor.cloneNode(false);
        while (container.firstChild) wrap.appendChild(container.firstChild);
        container.append(wrap);
        ancestor = ancestor.parentElement;
    }
    return { html: container.innerHTML, text: selection.toString() };
}

/**
 * Answers a copy or cut event of the editor with the selection's own HTML and text.
 * Left to the browser, the clipboard gets the selection with the computed style of the
 * page on every run, and a paste then stores that color, background and size.
 * Gives false, and leaves the event alone, when nothing in the editor is selected.
 */
export function copySelectionToEvent(root: HTMLElement, event: ClipboardEvent): boolean {
    const content = selectedContent(root);
    if (!content || !event.clipboardData) return false;
    event.clipboardData.setData('text/html', content.html);
    event.clipboardData.setData('text/plain', content.text);
    event.preventDefault();
    editorClipboard = content;
    return true;
}

async function writeSelection(
    root: HTMLElement,
    cut: boolean,
    executeCommand: NativeEditorCommand,
): Promise<boolean> {
    const content = selectedContent(root);
    if (!content) return false;
    editorClipboard = content;
    if (executeCommand(cut ? 'cut' : 'copy')) return true;
    if (!navigator.clipboard?.writeText) return false;
    await navigator.clipboard.writeText(content.text);
    if (cut) executeCommand('delete');
    return true;
}

async function readSystemClipboard(): Promise<string | null> {
    if (!navigator.clipboard?.readText) return null;
    try {
        return await navigator.clipboard.readText();
    } catch {
        return null;
    }
}

async function pasteSelection(
    root: HTMLElement,
    plainText: boolean,
    executeCommand: NativeEditorCommand,
): Promise<boolean> {
    if (executeCommand('paste')) return true;
    const systemText = await readSystemClipboard();
    if (systemText !== null) return insertAtSelection(root, escapeHtml(systemText));
    if (!editorClipboard) return false;
    const html = plainText ? escapeHtml(editorClipboard.text) : editorClipboard.html;
    return insertAtSelection(root, html);
}

export async function executeClipboardCommand(
    root: HTMLElement,
    id: 'cut' | 'copy' | 'paste' | 'pasteText',
    executeCommand: NativeEditorCommand,
): Promise<boolean> {
    try {
        if (id === 'copy' || id === 'cut') {
            return writeSelection(root, id === 'cut', executeCommand);
        }

        return pasteSelection(root, id === 'pasteText', executeCommand);
    } catch {
        return false;
    }
}
