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

/** What the menu's Paste needs from the editor around it. */
export interface ClipboardCommandOptions {
    /** Makes clipboard HTML safe to insert. Without it, HTML is pasted as its text. */
    clean?: (html: string) => string;
    /** Called when nothing could be pasted because the browser gave no clipboard. */
    onBlocked?: () => void;
}

/** The message for a Paste of the menu that the browser did not allow. */
export const PASTE_BLOCKED_MESSAGE =
    'The browser did not let the editor read the clipboard. Press Ctrl+V (Cmd+V on a Mac) to paste.';

/**
 * The system clipboard as the page may read it: its HTML when the formatting is wanted
 * and there is some, and its text. Null when the browser has no such reading or does
 * not allow it.
 */
async function readSystemClipboard(withHtml: boolean): Promise<Partial<ClipboardContent> | null> {
    const clipboard = navigator.clipboard as Clipboard | undefined;
    if (!clipboard) return null;
    try {
        if (withHtml && typeof clipboard.read === 'function') {
            for (const item of await clipboard.read()) {
                if (item.types.includes('text/html'))
                    return { html: await (await item.getType('text/html')).text() };
                if (item.types.includes('text/plain'))
                    return { text: await (await item.getType('text/plain')).text() };
            }
            return null;
        }
        if (typeof clipboard.readText !== 'function') return null;
        return { text: await clipboard.readText() };
    } catch {
        return null;
    }
}

function textAsHtml(text: string): string {
    return escapeHtml(text).replaceAll('\n', '<br>');
}

/**
 * Paste of the menu. Paste keeps the formatting of what was copied; Paste as plain text
 * inserts its text only. Where the browser gives no clipboard, what the editor itself
 * copied last is pasted, and with nothing of its own either the editor is told, so it
 * can say why nothing happened.
 */
async function pasteSelection(
    root: HTMLElement,
    plainText: boolean,
    executeCommand: NativeEditorCommand,
    options: ClipboardCommandOptions,
): Promise<boolean> {
    if (executeCommand('paste')) return true;
    const system = await readSystemClipboard(!plainText && Boolean(options.clean));
    if (system?.html !== undefined && options.clean)
        return insertAtSelection(root, options.clean(system.html));
    if (system?.text !== undefined) return insertAtSelection(root, textAsHtml(system.text));
    if (!editorClipboard) {
        options.onBlocked?.();
        return false;
    }
    const html = plainText ? textAsHtml(editorClipboard.text) : editorClipboard.html;
    return insertAtSelection(root, html);
}

export async function executeClipboardCommand(
    root: HTMLElement,
    id: 'cut' | 'copy' | 'paste' | 'pasteText',
    executeCommand: NativeEditorCommand,
    options: ClipboardCommandOptions = {},
): Promise<boolean> {
    try {
        if (id === 'copy' || id === 'cut') {
            return await writeSelection(root, id === 'cut', executeCommand);
        }

        return await pasteSelection(root, id === 'pasteText', executeCommand, options);
    } catch {
        return false;
    }
}
