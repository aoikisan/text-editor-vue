import { FORMAT_COMMANDS } from '../constants/editorCommands';
import type { NativeEditorCommand, TextCaseMode } from '../types';
import { selectionElement } from '../utils/selection';
import { isInlineMark, isInlineMarkActive, toggleInlineMark } from './inlineMarks';
import {
    alignBlocks,
    formatBlocks,
    isAlignment,
    isAlignmentActive,
    moveBlocks,
} from './blockCommands';
import { isListActive, moveListItems } from './listCommands';

export function executeFormatCommand(
    root: HTMLElement,
    id: string,
    value: string | undefined,
    executeCommand: NativeEditorCommand,
): boolean {
    root.focus({ preventScroll: true });
    if (id === 'removeformat') return clearFormatting(root, executeCommand);
    if (id === 'formatBlock') return formatBlocks(root, value ?? 'p');
    if (id === 'fontfamily') return executeWithCss(executeCommand, 'fontName', value ?? 'Arial');
    if (id === 'fontsize') return applyInlineStyle(root, 'fontSize', value ?? '12pt');
    if (id === 'lineheight') return applyInlineStyle(root, 'lineHeight', value ?? '1.5');
    if (id === 'forecolor')
        return value === ''
            ? removeTextColor(root, executeCommand)
            : executeWithCss(executeCommand, 'foreColor', value ?? '#000000');
    if (id === 'backcolor') return executeCommand('hiliteColor', value ?? 'transparent');
    if (id === 'inlineCode') return toggleInlineCode(root);
    if (id === 'changeCase' && isTextCaseMode(value)) return changeSelectionCase(root, value);
    const own = executeOwnCommand(root, id);
    if (own !== null) return own;
    const command = FORMAT_COMMANDS[id];
    return command ? executeCommand(command) : false;
}

/** The commands the editor writes itself, or null for one it leaves to the browser. */
function executeOwnCommand(root: HTMLElement, id: string): boolean | null {
    if (isInlineMark(id)) return toggleInlineMark(root, id);
    if (isAlignment(id)) return alignBlocks(root, id);
    if (id === 'indent' || id === 'outdent')
        return moveBlocks(root, id) ?? moveListItems(root, id) ?? false;
    return null;
}

/**
 * Without the CSS styling flag Chrome writes `<font face>` / `<font color>`, which the
 * sanitizer strips, so the formatting would be lost the next time the HTML is loaded.
 */
function executeWithCss(
    executeCommand: NativeEditorCommand,
    command: string,
    value: string,
): boolean {
    executeCommand('styleWithCSS', 'true');
    try {
        return executeCommand(command, value);
    } finally {
        executeCommand('styleWithCSS', 'false');
    }
}

/** A color no palette offers. It marks the runs whose color is to be taken away. */
const NO_COLOR_HEX = '#010203';
const NO_COLOR_RGB = 'rgb(1, 2, 3)';

/**
 * Takes the text color off the selection. The browser has no command for that, and
 * writing black instead stores a color nobody chose. So the selection is first given a
 * marker color, which also overwrites every color inside it, and each element that
 * then holds the marker loses its color, and itself when nothing else is left on it.
 */
export function removeTextColor(root: HTMLElement, executeCommand: NativeEditorCommand): boolean {
    const selection = window.getSelection();
    if (!selection?.rangeCount || selection.isCollapsed) return false;
    if (!root.contains(selection.getRangeAt(0).commonAncestorContainer)) return false;
    executeWithCss(executeCommand, 'foreColor', NO_COLOR_HEX);
    let removed = false;
    for (const element of root.querySelectorAll<HTMLElement>('[style],font[color]')) {
        let marked = false;
        if (element.style.color === NO_COLOR_RGB) {
            element.style.removeProperty('color');
            if (!element.style.length) element.removeAttribute('style');
            marked = true;
        }
        if (element.getAttribute('color')?.toLowerCase() === NO_COLOR_HEX) {
            element.removeAttribute('color');
            marked = true;
        }
        if (!marked) continue;
        removed = true;
        const tag = element.tagName.toLowerCase();
        if ((tag === 'span' || tag === 'font') && !element.attributes.length)
            element.replaceWith(...element.childNodes);
    }
    return removed;
}

function toggleInlineCode(root: HTMLElement): boolean {
    const selection = window.getSelection();
    if (!selection?.rangeCount) return false;
    const range = selection.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) return false;
    const container = range.commonAncestorContainer;
    const code = (container instanceof Element ? container : container.parentElement)?.closest(
        'code',
    );
    if (code && root.contains(code) && !code.closest('pre')) {
        code.replaceWith(...code.childNodes);
        return true;
    }
    if (range.collapsed) return false;
    const element = document.createElement('code');
    element.textContent = range.toString();
    range.deleteContents();
    range.insertNode(element);
    selection.selectAllChildren(element);
    return true;
}

function changeSelectionCase(root: HTMLElement, mode: TextCaseMode): boolean {
    const selection = window.getSelection();
    if (!selection?.rangeCount || selection.isCollapsed) return false;
    const range = selection.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) return false;
    const fragment = range.extractContents();
    const first = fragment.firstChild;
    const last = fragment.lastChild;
    if (!first || !last) return false;
    const walker = document.createTreeWalker(fragment, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
        node.textContent = transformCase(node.textContent ?? '', mode);
        node = walker.nextNode();
    }
    range.insertNode(fragment);
    const selectedRange = document.createRange();
    selectedRange.setStartBefore(first);
    selectedRange.setEndAfter(last);
    selection.removeAllRanges();
    selection.addRange(selectedRange);
    return true;
}

function transformCase(value: string, mode: TextCaseMode): string {
    if (mode === 'lowercase') return value.toLocaleLowerCase();
    if (mode === 'uppercase') return value.toLocaleUpperCase();
    return value
        .toLocaleLowerCase()
        .replace(
            /(^|[^\p{L}\p{N}])(\p{L})/gu,
            (_, boundary: string, letter: string) => `${boundary}${letter.toLocaleUpperCase()}`,
        );
}

function isTextCaseMode(value: string | undefined): value is TextCaseMode {
    return value === 'lowercase' || value === 'uppercase' || value === 'titlecase';
}

function clearFormatting(root: HTMLElement, executeCommand: NativeEditorCommand): boolean {
    const selection = window.getSelection();
    if (!selection?.rangeCount || !root.contains(selection.getRangeAt(0).commonAncestorContainer))
        return false;
    const removedInlineFormatting = executeCommand('removeFormat');
    const removedLink = executeCommand('unlink');
    const resetBlock = formatBlocks(root, 'p');
    return removedInlineFormatting || removedLink || resetBlock;
}

function applyInlineStyle(
    root: HTMLElement,
    property: keyof CSSStyleDeclaration,
    value: string,
): boolean {
    const selection = window.getSelection();
    if (!selection?.rangeCount) return false;
    if (selection.isCollapsed) {
        const element = selectionElement(root);
        if (!element) return false;
        Object.assign(element.style, { [property]: value });
        return true;
    }
    const span = document.createElement('span');
    Object.assign(span.style, { [property]: value });
    const range = selection.getRangeAt(0);
    span.append(range.extractContents());
    range.insertNode(span);
    selection.selectAllChildren(span);
    return true;
}

export function queryFormatState(id: string, root?: HTMLElement | null): boolean {
    if (isInlineMark(id)) return root ? isInlineMarkActive(root, id) : false;
    if (isAlignment(id)) return root ? isAlignmentActive(root, id) : false;
    if (id === 'bullist' || id === 'numlist')
        return root ? isListActive(root, id === 'bullist' ? 'ul' : 'ol') : false;
    const command = FORMAT_COMMANDS[id];
    if (!command) return false;
    try {
        return document.queryCommandState(command);
    } catch {
        return false;
    }
}
