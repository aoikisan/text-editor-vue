import { executeClipboardCommand, type ClipboardCommandOptions } from './clipboardCommands';
import { insertChecklist, isChecklistActive } from './checklistCommands';
import { executeFormatCommand, queryFormatState } from './formatCommands';
import { normalizeMovedBlocks, setListStyle, toggleList } from './listCommands';
import { isBulmaPart, partHtml } from '../utils/bulmaParts';
import { insertAtSelection } from '../utils/html';
import { executeTableCommand } from './tableCommands';
import { printEditorContent } from './printCommands';
import type { NativeEditorCommand } from '../types';

const TABLE_COMMANDS = new Set([
    'deleteTable',
    'cellProperties',
    'mergeCells',
    'splitCell',
    'rowBefore',
    'rowAfter',
    'deleteRow',
    'columnBefore',
    'columnAfter',
    'deleteColumn',
]);
export function executeEditorCommand(
    root: HTMLElement,
    id: string,
    value: string | undefined,
    executeCommand: NativeEditorCommand,
): boolean {
    if (TABLE_COMMANDS.has(id)) return executeTableCommand(root, id);
    if (id === 'checklist') return insertChecklist(root, executeCommand);
    if (id === 'bullist' || id === 'numlist') {
        const type = id === 'bullist' ? 'ul' : 'ol';
        root.focus({ preventScroll: true });
        return value === undefined
            ? toggleList(root, type, executeCommand)
            : setListStyle(root, type, value, executeCommand);
    }
    if (id === 'indent' || id === 'outdent') {
        const changed = executeFormatCommand(root, id, value, executeCommand);
        normalizeMovedBlocks(root, executeCommand);
        return changed;
    }
    if (id === 'hr') return insertAtSelection(root, '<hr><p><br></p>');
    // The toolbar offers only the parts the configuration names; a name outside the list
    // of parts inserts nothing.
    if (id === 'bulmaPart') return isBulmaPart(value) && insertAtSelection(root, partHtml(value));
    if (id === 'anchor')
        return insertAtSelection(
            root,
            `<a id="${globalThis.crypto?.randomUUID?.() ?? Date.now()}" name="anchor"></a>`,
        );
    if (id === 'print') return printEditorContent(root);
    return executeFormatCommand(root, id, value, executeCommand);
}
export async function executeAsyncEditorCommand(
    root: HTMLElement,
    id: string,
    executeCommand: NativeEditorCommand,
    options: ClipboardCommandOptions = {},
): Promise<boolean> {
    return ['cut', 'copy', 'paste', 'pasteText'].includes(id)
        ? executeClipboardCommand(
              root,
              id as 'cut' | 'copy' | 'paste' | 'pasteText',
              executeCommand,
              options,
          )
        : false;
}
export function isEditorCommandActive(id: string, root?: HTMLElement | null): boolean {
    if (id === 'checklist') return isChecklistActive();
    return queryFormatState(id, root);
}
export function isTableCommand(id: string): boolean {
    return TABLE_COMMANDS.has(id);
}
