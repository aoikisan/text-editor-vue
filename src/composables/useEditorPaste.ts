import type { ComputedRef } from 'vue';
import { insertImage } from '../commands/insertCommands';
import type { ResolvedEditorInit } from '../types';
import { escapeHtml, insertAtSelection } from '../utils/html';
import type { useEditor } from './useEditor';
import type { useEditorSelection } from './useEditorSelection';
import { useEditorUpload } from './useEditorUpload';

interface EditorPasteOptions {
    editor: ReturnType<typeof useEditor>;
    selection: ReturnType<typeof useEditorSelection>;
    config: ComputedRef<ResolvedEditorInit>;
    locked: ComputedRef<boolean>;
    emitPaste: (event: ClipboardEvent) => void;
    onChange: () => void;
}

const FRAGMENT_START = '<!--StartFragment-->';
const FRAGMENT_END = '<!--EndFragment-->';

/**
 * The part of clipboard HTML between the browser's fragment marks, or the HTML as it
 * is when it has none. Around the marks the browser writes html and body tags on lines
 * of their own, and those line breaks would be pasted as text.
 */
export function clipboardFragment(html: string): string {
    const start = html.indexOf(FRAGMENT_START);
    const end = html.lastIndexOf(FRAGMENT_END);
    return start >= 0 && end > start ? html.slice(start + FRAGMENT_START.length, end) : html;
}

function selectionInside(root: HTMLElement): boolean {
    const selection = root.ownerDocument.defaultView?.getSelection();
    if (!selection?.rangeCount) return false;
    return root.contains(selection.getRangeAt(0).commonAncestorContainer);
}

export function useEditorPaste(options: EditorPasteOptions) {
    const { upload, cancel } = useEditorUpload(options.config);

    async function handlePaste(event: ClipboardEvent): Promise<void> {
        options.emitPaste(event);
        const root = options.editor.root.value;
        if (options.locked.value || !root) {
            event.preventDefault();
            return;
        }

        const image = [...(event.clipboardData?.files ?? [])].find((file) =>
            file.type.startsWith('image/'),
        );
        if (image && options.config.value.pasteImages && options.config.value.automaticUploads) {
            event.preventDefault();
            options.selection.save();
            try {
                const url = await upload(image);
                options.selection.restore();
                insertImage(
                    root,
                    { src: url, alt: image.name, width: '', height: '' },
                    options.config.value.relativeUrls,
                    options.config.value.imageDefaultWidth,
                );
                options.onChange();
            } catch {
                return;
            } finally {
                cancel();
            }
            return;
        }

        const html = event.clipboardData?.getData('text/html');
        const text = event.clipboardData?.getData('text/plain') ?? '';
        event.preventDefault();
        // The browser's selection is where the caret is now. The saved one is a frame
        // behind it, so it is put back only when the browser's is not in the editor.
        if (!selectionInside(root)) options.selection.restore();
        insertAtSelection(
            root,
            html
                ? options.editor.clean(clipboardFragment(html))
                : escapeHtml(text).replaceAll('\n', '<br>'),
        );
        options.onChange();
    }

    return { handlePaste };
}
