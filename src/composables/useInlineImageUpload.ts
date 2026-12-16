import {
    computed,
    nextTick,
    onBeforeUnmount,
    shallowRef,
    watch,
    type ComputedRef,
    type Ref,
} from 'vue';
import { insertImage } from '../commands/insertCommands';
import { MAX_URL_LENGTH, overLimitMessage } from '../constants/docLimits';
import type { ImagePick, ImageValue, ResolvedEditorInit } from '../types';
import { isDataUrl, isSafeUrl } from '../utils/url';
import { useEditorUpload } from './useEditorUpload';

export function useInlineImageUpload(
    root: Ref<HTMLElement | null>,
    config: ComputedRef<ResolvedEditorInit>,
    locked: ComputedRef<boolean>,
    onChange: () => void,
) {
    const target = shallowRef<HTMLElement | null>(null);
    const error = shallowRef('');
    /** Whether the host has been asked for a picture and has not answered yet. */
    const picking = shallowRef(false);
    const { state, upload, cancel: cancelUpload } = useEditorUpload(config);
    const isOpen = computed(() => Boolean(target.value));
    const message = computed(() => error.value || state.error);
    let operation = 0;

    async function open(): Promise<void> {
        if (!root.value || locked.value) return;
        await close(false);
        const editorRoot = root.value;
        const selection = editorRoot.ownerDocument.defaultView?.getSelection();
        const selectedRange = selection?.rangeCount ? selection.getRangeAt(0) : null;
        const range =
            selectedRange && editorRoot.contains(selectedRange.commonAncestorContainer)
                ? selectedRange
                : createRangeAtEnd(editorRoot);
        const placeholder = editorRoot.ownerDocument.createElement('span');
        placeholder.className = 'erag-inline-image-upload-anchor';
        placeholder.dataset.eragTransient = 'true';
        placeholder.contentEditable = 'false';
        placeholder.setAttribute('aria-label', 'Image upload');
        range.deleteContents();
        range.insertNode(placeholder);
        moveCaretAfter(editorRoot, placeholder);
        // The panel is parked while its place is outside the text area, so the place is
        // brought into view before the panel is given it.
        if (typeof placeholder.scrollIntoView === 'function')
            placeholder.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        error.value = '';
        target.value = placeholder;
    }

    async function uploadFile(file: File): Promise<void> {
        if (!target.value || state.loading || picking.value) return;
        const currentOperation = ++operation;
        error.value = '';
        try {
            const url = await upload(file);
            if (currentOperation !== operation || !target.value) return;
            await replacePlaceholder({ src: url, alt: file.name, width: '', height: '' });
        } catch (uploadError) {
            if (currentOperation === operation && !(uploadError instanceof DOMException)) {
                error.value =
                    uploadError instanceof Error ? uploadError.message : 'Image upload failed.';
            }
        }
    }

    /** Why an address is not taken, or '' when it is. The same for a typed and a picked one. */
    function refusal(address: string): string {
        if (!config.value.allowDataImages && isDataUrl(address))
            return 'A data image is not allowed here. Enter the address of an image file.';
        if (
            !isSafeUrl(address, {
                allowRelative: config.value.relativeUrls,
                allowDataImage: true,
            })
        )
            return 'Enter a safe image URL.';
        // A data image has a limit of its own in the document; an address has this one.
        if (!isDataUrl(address) && address.length > MAX_URL_LENGTH)
            return overLimitMessage('The image URL', MAX_URL_LENGTH);
        return '';
    }

    async function insertUrl(url: string): Promise<void> {
        const normalized = url.trim();
        error.value = refusal(normalized);
        if (error.value) return;
        await replacePlaceholder({ src: normalized, alt: '', width: '', height: '' });
    }

    /** Asks the host for one of its pictures and inserts the one it answers with. */
    async function pickImage(): Promise<void> {
        const picker = config.value.imagePicker;
        if (!picker || !target.value || picking.value || state.loading) return;
        const currentOperation = ++operation;
        error.value = '';
        picking.value = true;
        try {
            const picked = await picker();
            // The panel was closed, or closed and opened again, while the host was asked.
            if (currentOperation !== operation || !target.value) return;
            picking.value = false;
            if (!picked) return;
            const value = pickedValue(picked);
            error.value = refusal(value.src);
            if (error.value) return;
            await replacePlaceholder(value);
        } catch (pickError) {
            if (currentOperation !== operation) return;
            picking.value = false;
            error.value =
                pickError instanceof Error && pickError.message
                    ? pickError.message
                    : 'The picture could not be chosen.';
        }
    }

    async function replacePlaceholder(value: ImageValue): Promise<void> {
        const editorRoot = root.value;
        const placeholder = target.value;
        if (!editorRoot || !placeholder?.isConnected) return;
        target.value = null;
        await nextTick();
        if (!placeholder.isConnected) return;
        selectNode(editorRoot, placeholder);
        const inserted = insertImage(
            editorRoot,
            value,
            config.value.relativeUrls,
            config.value.imageDefaultWidth,
        );
        if (!inserted) {
            target.value = placeholder;
            error.value = 'The image could not be inserted.';
            return;
        }
        cancelUpload();
        onChange();
    }

    async function close(restoreCaret = true): Promise<void> {
        operation += 1;
        picking.value = false;
        cancelUpload();
        error.value = '';
        const editorRoot = root.value;
        const placeholder = target.value;
        target.value = null;
        if (!placeholder) return;
        await nextTick();
        if (!placeholder.isConnected) return;
        if (restoreCaret && editorRoot) moveCaretBefore(editorRoot, placeholder);
        placeholder.remove();
    }

    function discard(): void {
        operation += 1;
        picking.value = false;
        cancelUpload();
        error.value = '';
        target.value?.remove();
        target.value = null;
    }

    watch(locked, (value) => {
        if (value) discard();
    });
    onBeforeUnmount(discard);

    return {
        target,
        state,
        picking,
        isOpen,
        message,
        open,
        uploadFile,
        insertUrl,
        pickImage,
        close,
        discard,
    };
}

/** What a host answered with, as the image an insert takes. A host is not held to the types. */
function pickedValue(picked: ImagePick): ImageValue {
    const size = (value: unknown): string =>
        typeof value === 'number' && Number.isFinite(value) && value > 0
            ? String(Math.round(value))
            : '';
    return {
        src: typeof picked.src === 'string' ? picked.src.trim() : '',
        alt: typeof picked.alt === 'string' ? picked.alt : '',
        width: size(picked.width),
        height: size(picked.height),
    };
}

function createRangeAtEnd(root: HTMLElement): Range {
    const range = root.ownerDocument.createRange();
    range.selectNodeContents(root);
    range.collapse(false);
    return range;
}

function selectNode(root: HTMLElement, node: Node): void {
    const selection = root.ownerDocument.defaultView?.getSelection();
    if (!selection) return;
    const range = root.ownerDocument.createRange();
    range.selectNode(node);
    selection.removeAllRanges();
    selection.addRange(range);
}

function moveCaretAfter(root: HTMLElement, node: Node): void {
    const selection = root.ownerDocument.defaultView?.getSelection();
    if (!selection) return;
    const range = root.ownerDocument.createRange();
    range.setStartAfter(node);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
}

function moveCaretBefore(root: HTMLElement, node: Node): void {
    root.focus({ preventScroll: true });
    const selection = root.ownerDocument.defaultView?.getSelection();
    if (!selection) return;
    const range = root.ownerDocument.createRange();
    range.setStartBefore(node);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
}
