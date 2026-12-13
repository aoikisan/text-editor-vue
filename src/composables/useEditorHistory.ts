import { shallowRef, type Ref } from 'vue';

/**
 * The editor's own undo history. The browser's undo only holds what its own commands and
 * typing did, and many changes here are made on the DOM directly (a quick action, the
 * Bulma settings, a popin, the table and image properties), so they were not on it and
 * Ctrl+Z skipped them or undid the wrong thing. This history holds every state the editor
 * published, in order, with the caret, so undo goes back through all of them alike.
 */

/** Where the caret was: a path of child indexes from the content to a node, and an offset. */
interface Caret {
    path: number[];
    offset: number;
}
interface Entry {
    html: string;
    caret: Caret | null;
    /** Typing, which goes on in the same entry until a pause or another kind of change. */
    typing: boolean;
    at: number;
}

/** The input types that are typing. A run of them within a pause is one undo step. */
const TYPING = new Set([
    'insertText',
    'insertCompositionText',
    'deleteContentBackward',
    'deleteContentForward',
    'deleteWordBackward',
    'deleteWordForward',
]);
/** A pause longer than this starts a new undo step for typing. */
export const TYPING_PAUSE_MS = 1000;
/** The most states kept; the oldest go first. */
export const HISTORY_LIMIT = 100;

function caretOf(root: HTMLElement): Caret | null {
    const selection = root.ownerDocument.defaultView?.getSelection();
    const node = selection?.rangeCount ? selection.getRangeAt(0).startContainer : null;
    if (!selection || !node || !root.contains(node)) return null;
    const path: number[] = [];
    let current: Node = node;
    while (current !== root) {
        const parent = current.parentNode;
        if (!parent) return null;
        path.unshift(Array.prototype.indexOf.call(parent.childNodes, current) as number);
        current = parent;
    }
    return { path, offset: selection.getRangeAt(0).startOffset };
}

function placeCaret(root: HTMLElement, caret: Caret | null): void {
    const selection = root.ownerDocument.defaultView?.getSelection();
    if (!selection) return;
    const range = root.ownerDocument.createRange();
    let node: Node | undefined = root;
    for (const index of caret?.path ?? []) node = node?.childNodes[index];
    if (caret && node) {
        const length =
            node.nodeType === Node.TEXT_NODE
                ? (node.textContent ?? '').length
                : node.childNodes.length;
        range.setStart(node, Math.min(caret.offset, length));
    } else {
        range.selectNodeContents(root);
        range.collapse(false);
    }
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
}

export function useEditorHistory(root: Ref<HTMLElement | null>, now: () => number = Date.now) {
    const canUndo = shallowRef(false);
    const canRedo = shallowRef(false);
    let entries: Entry[] = [];
    let index = -1;

    function changed(): void {
        canUndo.value = index > 0;
        canRedo.value = index >= 0 && index < entries.length - 1;
    }

    /** Starts again from the content as it is: nothing to undo or redo. */
    function reset(html: string): void {
        entries = [{ html, caret: null, typing: false, at: now() }];
        index = 0;
        changed();
    }

    /** Takes in a state the editor published; a state that is the current one is ignored. */
    function record(html: string, inputType?: string): void {
        if (index < 0) {
            reset(html);
            return;
        }
        const current = entries[index];
        if (!current || current.html === html) return;
        const typing = inputType !== undefined && TYPING.has(inputType);
        const caret = root.value ? caretOf(root.value) : null;
        const at = now();
        entries = entries.slice(0, index + 1);
        if (typing && current.typing && index > 0 && at - current.at <= TYPING_PAUSE_MS) {
            entries[index] = { html, caret, typing, at };
        } else {
            entries.push({ html, caret, typing, at });
            if (entries.length > HISTORY_LIMIT) entries = entries.slice(-HISTORY_LIMIT);
            index = entries.length - 1;
        }
        changed();
    }

    function go(step: -1 | 1): Entry | null {
        const target = entries[index + step];
        const element = root.value;
        if (!target || !element) return null;
        // The caret goes where the change being undone was made, or where the one being
        // redone left it.
        const caret = step < 0 ? (entries[index]?.caret ?? null) : target.caret;
        index += step;
        element.innerHTML = target.html;
        element.focus({ preventScroll: true });
        placeCaret(element, caret);
        changed();
        return target;
    }

    return {
        canUndo,
        canRedo,
        reset,
        record,
        /** Puts the content back as it was before the last change; false when there is none. */
        undo: (): boolean => go(-1) !== null,
        /** Puts back the change last undone; false when there is none. */
        redo: (): boolean => go(1) !== null,
    };
}
