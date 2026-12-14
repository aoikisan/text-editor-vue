import { computed, nextTick, onBeforeUnmount, onMounted, shallowRef, watch, type Ref } from 'vue';
import { executeAsyncEditorCommand, executeEditorCommand } from '../commands/commandRegistry';
import { handleChecklistKeydown, syncChecklistCheckbox } from '../commands/checklistCommands';
import { unlinkSelection } from '../commands/clearFormatting';
import { copySelectionToEvent, PASTE_BLOCKED_MESSAGE } from '../commands/clipboardCommands';
import { insertWithPendingMarks, MARK_INPUT_TYPES } from '../commands/inlineMarks';
import {
    applyCellProperties,
    applyTableProperties,
    getCellProperties,
    getTableProperties,
    navigateTableCell,
} from '../commands/tableCommands';
import { insertLink, insertMedia, insertTable } from '../commands/insertCommands';
import { READ_ONLY_COMMANDS, READ_ONLY_DIALOGS } from '../constants/editorCommands';
import { DIALOG_SHORTCUTS, KEYBOARD_SHORTCUTS } from '../constants/keyboardShortcuts';
import type {
    CellPropertiesValue,
    ImagePropertiesValue,
    EditorDialogName,
    EditorEmits,
    EditorInit,
    EditorLayout,
    EditorTemplateItem,
    LinkValue,
    MediaValue,
    MenuItemDefinition,
} from '../types';
import { formatDateTime, mergeDateTimeFormats } from '../utils/dateTime';
import { insertAtSelection } from '../utils/html';
import { selectNodeContents } from '../utils/selection';
import { cssUnit } from '../utils/units';
import { useBulmaEditing } from './useBulmaEditing';
import { useEditor } from './useEditor';
import { useEditorConfig } from './useEditorConfig';
import { useEditorHistory } from './useEditorHistory';
import { useEditorInstance } from './useEditorInstance';
import { clipboardFragment, useEditorPaste } from './useEditorPaste';
import { useEditorResize } from './useEditorResize';
import { useEditorSelection } from './useEditorSelection';
import { useFullscreen } from './useFullscreen';
import { useImageResize } from './useImageResize';
import { useInlineImageUpload } from './useInlineImageUpload';
import { useLinkInitial } from './useLinkInitial';
import { useMentions } from './useMentions';
import { useMergeTags } from './useMergeTags';
import { useMergeTagSidebar } from './useMergeTagSidebar';
import { useNativeEditorCommand } from './useNativeEditorCommand';
import { useTableInteractions } from './useTableInteractions';
import { useWordCount } from './useWordCount';

const LAYOUTS: readonly EditorLayout[] = ['classic', 'compact', 'inline', 'panel'];

/** The small edits, which open as a popin at what they edit instead of as a modal. */
/** The large tasks, which open as a drawer beside the content instead of as a modal. */
export const DRAWER_DIALOGS: ReadonlySet<string> = new Set(['source', 'preview', 'find-replace']);

export const POPIN_DIALOGS: ReadonlySet<string> = new Set([
    'link',
    'cell-properties',
    'image-properties',
    'forecolor',
    'backcolor',
]);

/** The layout init asks for; a value that is not one of the four is `classic`. */
export function resolveLayout(value: unknown): EditorLayout {
    return LAYOUTS.includes(value as EditorLayout) ? (value as EditorLayout) : 'classic';
}

/** The props of the editor that the core reads. Defaults are applied by the frame. */
export interface EditorCoreProps {
    modelValue: string;
    init?: EditorInit | undefined;
    disabled: boolean;
    readonly: boolean;
}

/** The elements of the frame the core measures and draws over. */
export interface EditorCoreElements {
    /** The outer element: resized, and made full screen. */
    shell: Ref<HTMLElement | null>;
    /** The element around the content, which the overlays are placed in. */
    contentWrap: Ref<HTMLElement | null>;
}

/**
 * The editing core: content, selection, commands, history, dialogs and the state of
 * every overlay. It draws nothing. A frame calls it once in its setup, draws the parts
 * it wants around the content, and wires their events to the handlers returned here.
 */
export function useEditorCore(
    props: Readonly<EditorCoreProps>,
    emit: EditorEmits,
    elements: EditorCoreElements,
) {
    const { shell, contentWrap } = elements;
    const config = useEditorConfig(() => props.init);
    const editor = useEditor(config, props.modelValue);
    const { execute: executeNativeCommand } = useNativeEditorCommand();
    const history = useEditorHistory(editor.root);
    const selection = useEditorSelection(editor.root);
    const dialog = shallowRef<EditorDialogName | null>(null);
    const dialogMode = shallowRef<'forecolor' | 'backcolor' | null>(null);
    /** The element the open small edit is anchored at, as a popin; `null` for a modal. */
    const popinAnchor = shallowRef<HTMLElement | null>(null);
    /** A large task is open in the drawer, so the content makes room for it. */
    const drawerOpen = computed(() => dialog.value !== null && DRAWER_DIALOGS.has(dialog.value));
    /** A message of the editor about something it could not do, such as a blocked paste. */
    const notice = shallowRef('');
    const lastCommitted = shallowRef(props.modelValue);
    const lastPublished = shallowRef(props.modelValue);
    const { toggle: toggleFullscreen } = useFullscreen(shell);
    const locked = computed(() => props.disabled || props.readonly || config.value.readonly);
    const sourceCodeEditable = computed(() => config.value.sourceCodeEditable && !locked.value);
    const inlineImageUpload = useInlineImageUpload(editor.root, config, locked, syncInput);
    const editorResize = useEditorResize(shell, config, locked, (height) =>
        emit('resize', { height }),
    );
    const imageResizeLocked = computed(() => locked.value || !config.value.imageResize);
    const imageResize = useImageResize(
        editor.root,
        contentWrap,
        imageResizeLocked,
        syncInput,
        (image) => emit('image-remove', image),
    );
    const tableInteractions = useTableInteractions(editor.root, contentWrap, locked, syncInput);
    const layout = computed(() => resolveLayout(config.value.layout));
    // Compact and inline draw no menubar and no status bar, whatever init says of them.
    const framed = computed(() => layout.value === 'classic' || layout.value === 'panel');
    const menubar = computed(() => (framed.value ? config.value.menubar : false));
    const toolbar = computed(() => config.value.toolbar);
    const statusbar = computed(() => (framed.value ? config.value.statusbar : false));
    const mentionConfig = computed(() => config.value.mentions);
    const mergeTagConfig = computed(() => config.value.mergeTags);
    const mentions = useMentions(
        { root: editor.root, config: mentionConfig, locked, executeCommand: executeNativeCommand },
        {
            search: (event) => emit('mention-search', event),
            select: (event) => emit('mention-select', event),
            remove: (event) => emit('mention-remove', event),
            change: () => syncInput(),
        },
    );
    const mergeTags = useMergeTags(
        {
            root: editor.root,
            config: mergeTagConfig,
            locked,
            executeCommand: executeNativeCommand,
        },
        {
            select: (event) => emit('merge-tag-select', event),
            remove: (event) => emit('merge-tag-remove', event),
            change: () => syncInput(),
        },
    );
    const mergeTagSidebar = useMergeTagSidebar(
        { config: mergeTagConfig, disabled: computed(() => props.disabled), locked },
        {
            restoreSelection: selection.restore,
            saveSelection: selection.save,
            insert: mergeTags.insert,
        },
    );
    const { handlePaste } = useEditorPaste({
        editor,
        selection,
        config,
        locked,
        emitPaste: (event) => emit('paste', event),
        onChange: () => {
            syncInput();
            mentions.handleInput();
            mergeTags.handleInput();
        },
    });
    const availableCommands = computed<Record<string, boolean>>(() => ({
        undo: history.canUndo.value,
        redo: history.canRedo.value,
    }));
    const activeCommands = computed<Record<string, boolean>>(() => ({
        ...selection.state.value.commands,
        ...(imageResize.box.value ? imageResize.activeCommands.value : {}),
    }));
    const wordCountData = useWordCount(editor.root, selection.savedRange);
    const cellPropertiesInitial = computed(() =>
        getCellProperties(editor.root.value, selection.savedRange.value),
    );
    const imagePropertiesInitial = computed<ImagePropertiesValue>(() => {
        const image = imageResize.selectedImage.value;
        return {
            alt: image?.getAttribute('alt') ?? '',
            width: image?.getAttribute('width') ?? '',
            height: image?.getAttribute('height') ?? '',
        };
    });
    const tablePropertiesInitial = computed(() =>
        getTableProperties(editor.root.value, selection.savedRange.value),
    );
    const shellStyle = computed(() => ({
        width: cssUnit(config.value.width),
        minHeight: cssUnit(config.value.minHeight),
        maxHeight: cssUnit(config.value.maxHeight),
        '--erag-editor-height': cssUnit(editorResize.currentHeight.value ?? config.value.height),
    }));
    const { initial: linkInitial, getSelectedAnchor } = useLinkInitial(
        editor.root,
        selection.savedRange,
    );
    const bulma = useBulmaEditing({
        root: editor.root,
        config,
        locked,
        saveSelection: selection.save,
        changed: () => syncInput(),
        runCommand: restoreAndRun,
        openDialog,
    });

    watch(
        () => props.modelValue,
        (value) => {
            lastPublished.value = value;
            if (value !== editor.sync()) {
                inlineImageUpload.discard();
                editor.setHtml(value, true);
                history.reset(editor.sync());
            }
        },
    );
    watch(
        config,
        (value) => {
            if (editor.root.value) {
                editor.root.value.setAttribute('dir', value.direction);
                editor.updateCounts();
            }
            editorResize.reset();
        },
        { deep: true },
    );

    function ready(root: HTMLElement): void {
        editor.connect(root);
        selection.update();
        history.reset(editor.sync());
        // The browser's own undo (its Edit menu, a gesture) would undo only what it
        // recorded itself; the editor's history takes its place.
        root.addEventListener('beforeinput', (event) => handleBeforeInput(root, event));
        emit('ready', root);
        if (config.value.autofocus && !locked.value) nextTick(() => root.focus());
    }
    /**
     * The browser's own undo and marks (its Edit menu, a gesture) would act only on what
     * it recorded itself; the editor's history and marks take their place. Text typed
     * where a mark waits goes in with that mark.
     */
    function handleBeforeInput(root: HTMLElement, event: InputEvent): void {
        const mark = MARK_INPUT_TYPES[event.inputType];
        if (event.inputType === 'historyUndo' || event.inputType === 'historyRedo' || mark) {
            event.preventDefault();
            restoreAndRun(mark ?? (event.inputType === 'historyUndo' ? 'undo' : 'redo'));
            return;
        }
        if (event.inputType !== 'insertText' || locked.value) return;
        if (!insertWithPendingMarks(root, event.data ?? '')) return;
        event.preventDefault();
        syncInput(event);
    }
    function syncInput(event?: InputEvent): void {
        const value = editor.sync();
        if (value !== lastPublished.value) {
            lastPublished.value = value;
            emit('update:modelValue', value);
        }
        if (event) emit('input', event);
        selection.update();
        history.record(value, event?.inputType);
        imageResize.refresh();
        bulma.refresh();
    }
    function handleInput(event: InputEvent): void {
        notice.value = '';
        syncInput(event);
        mentions.handleInput();
        mergeTags.handleInput();
    }
    function dismissNotice(): void {
        notice.value = '';
    }
    /** Undo and redo go through the editor's own history, not the browser's. */
    function restoreAndRun(id: string, value?: string): void {
        if (id !== 'undo' && id !== 'redo') {
            runCommand(id, value);
            return;
        }
        if (locked.value || !editor.root.value) return;
        if (id === 'undo' ? history.undo() : history.redo()) syncInput();
    }
    function runCommand(id: string, value?: string): void {
        if ((locked.value && !READ_ONLY_COMMANDS.has(id)) || !editor.root.value) return;
        if (id === 'saveSelection') {
            selection.save();
            return;
        }
        if (id === 'backcolor' && tableInteractions.applyCellBackground(value ?? 'transparent'))
            return;
        // Merge cells in the Table menu joins the selected cells, as the context menu does.
        // With fewer than two selected it joins the cell with the one to its right, below.
        if (id === 'mergeCells' && tableInteractions.mergeSelectedCells()) return;
        if (imageResize.executeCommand(id)) return;
        selection.restore();
        if (id === 'imageUpload') {
            void inlineImageUpload.open();
            return;
        }
        if (inlineImageUpload.isOpen.value) {
            void inlineImageUpload.close().then(() => restoreAndRun(id, value));
            return;
        }
        if (id === 'insertMergeTag') {
            const item = config.value.mergeTags.items.find((entry) => entry.value === value);
            if (item) mergeTags.insert(item);
            return;
        }
        if (id === 'fullscreen') {
            void toggleFullscreen();
            return;
        }
        if (id === 'new') {
            editorInstance.setHtml('');
            history.reset(editor.sync());
            return;
        }
        if (id === 'dateTime') {
            const formats = mergeDateTimeFormats(
                config.value.dateFormats,
                config.value.timeFormats,
            );
            const format = formats[Number.parseInt(value ?? '0', 10)];
            if (format) editorInstance.insertText(formatDateTime(format, new Date()));
            return;
        }
        if (id === 'wordCount') {
            dialog.value = 'word-count';
            return;
        }
        if (['cut', 'copy', 'paste', 'pasteText'].includes(id)) {
            notice.value = '';
            void executeAsyncEditorCommand(editor.root.value, id, executeNativeCommand, {
                clean: (html) => editor.clean(clipboardFragment(html)),
                onBlocked: () => {
                    notice.value = PASTE_BLOCKED_MESSAGE;
                },
            }).then(() => syncInput());
            return;
        }
        if (executeEditorCommand(editor.root.value, id, value, executeNativeCommand)) syncInput();
    }
    function openDialog(name: string): void {
        if (locked.value && !READ_ONLY_DIALOGS.has(name)) return;
        if (inlineImageUpload.isOpen.value) {
            void inlineImageUpload.close().then(() => openDialog(name));
            return;
        }
        selection.save();
        popinAnchor.value = anchorFor(name);
        if (name === 'forecolor' || name === 'backcolor') {
            dialogMode.value = name;
            return;
        }
        dialog.value = name as EditorDialogName;
    }
    /** The element at the start of the saved selection, inside the content. */
    function selectionElement(): HTMLElement | null {
        const root = editor.root.value;
        const node = selection.savedRange.value?.startContainer ?? null;
        const element = node instanceof HTMLElement ? node : (node?.parentElement ?? null);
        return root && element && root.contains(element) ? element : null;
    }
    /**
     * Where a small edit opens as a popin: the link, the cell, the image or the text it
     * is for, or the content when there is none. Any other dialog opens as a modal.
     */
    function anchorFor(name: string): HTMLElement | null {
        if (!POPIN_DIALOGS.has(name)) return null;
        let anchor: HTMLElement | null = null;
        if (name === 'link') anchor = getSelectedAnchor() ?? selectionElement();
        else if (name === 'cell-properties')
            anchor = selectionElement()?.closest<HTMLElement>('td, th') ?? null;
        else if (name === 'image-properties') anchor = imageResize.selectedImage.value;
        else anchor = selectionElement();
        return anchor ?? editor.root.value;
    }
    function handleMenu(item: MenuItemDefinition): void {
        if (item.dialog) openDialog(item.dialog);
        else if (item.command) restoreAndRun(item.command, item.value);
    }
    function closeDialog(): void {
        dialog.value = null;
        dialogMode.value = null;
        popinAnchor.value = null;
        nextTick(() => selection.restore());
    }
    function saveLink(value: LinkValue): void {
        if (!editor.root.value) return;
        selection.restore();
        const anchor = getSelectedAnchor();
        if (anchor) {
            anchor.href = value.url;
            anchor.textContent = value.text || value.url;
            anchor.title = value.title;
            if (value.target === '_blank') {
                anchor.target = '_blank';
                anchor.rel = 'noopener noreferrer';
            } else {
                anchor.removeAttribute('target');
                anchor.removeAttribute('rel');
            }
        } else insertLink(editor.root.value, value, config.value.relativeUrls);
        syncInput();
        closeDialog();
    }
    function unlink(): void {
        if (!selectNodeContents(getSelectedAnchor())) selection.restore();
        if (editor.root.value) unlinkSelection(editor.root.value);
        syncInput();
        closeDialog();
    }
    function saveMedia(value: MediaValue): void {
        if (editor.root.value) {
            selection.restore();
            insertMedia(editor.root.value, value, config.value.relativeUrls);
            syncInput();
        }
        closeDialog();
    }
    function saveTable(rows: number, columns: number): void {
        if (editor.root.value) {
            selection.restore();
            insertTable(editor.root.value, rows, columns);
            syncInput();
        }
        closeDialog();
    }
    function saveSource(value: string): void {
        if (!sourceCodeEditable.value) {
            closeDialog();
            return;
        }
        editor.setHtml(editor.clean(value), false);
        syncInput();
        closeDialog();
    }
    function saveTableProperties(values: Record<string, string>): void {
        if (editor.root.value) {
            selection.restore();
            // The values hold only what was changed in the dialog; a background that was
            // not touched is written neither on the cells nor on the table.
            if (values.backgroundColor !== undefined) {
                const appliedBackgroundToCells = tableInteractions.applyCellBackground(
                    values.backgroundColor,
                    false,
                );
                applyTableProperties(editor.root.value, {
                    ...values,
                    backgroundColor: appliedBackgroundToCells ? '' : values.backgroundColor,
                });
            } else applyTableProperties(editor.root.value, values);
            syncInput();
        }
        closeDialog();
    }
    /** Escape in the Bulma settings: the focus goes back to the part, with the caret at its start. */
    function leaveBulmaPanel(): void {
        const root = editor.root.value;
        if (!root) return;
        root.focus({ preventScroll: true });
        const part = bulma.part.value;
        if (part && root.contains(part)) {
            selectNodeContents(part);
            window.getSelection()?.collapseToStart();
        }
    }
    function saveImageProperties(values: ImagePropertiesValue): void {
        const image = imageResize.selectedImage.value;
        if (image?.isConnected && !locked.value) {
            image.setAttribute('alt', values.alt);
            for (const name of ['width', 'height'] as const) {
                if (values[name]) image.setAttribute(name, values[name]);
                else image.removeAttribute(name);
            }
            syncInput();
        }
        closeDialog();
    }
    function saveCellProperties(values: CellPropertiesValue): void {
        if (editor.root.value) {
            applyCellProperties(editor.root.value, selection.savedRange.value, values);
            syncInput();
        }
        closeDialog();
    }
    function insertCharacter(value: string): void {
        editorInstance.insertText(value);
        closeDialog();
    }
    function insertTemplate(item: EditorTemplateItem): void {
        if (!editor.root.value || locked.value) return;
        selection.restore();
        insertAtSelection(editor.root.value, editor.clean(item.content));
        syncInput();
        emit('template-insert', { item: { ...item } });
        closeDialog();
    }
    function applyDialogColor(color: string): void {
        if (dialogMode.value)
            // An empty text color takes the color away; it is not written as black.
            restoreAndRun(
                dialogMode.value,
                color || (dialogMode.value === 'forecolor' ? '' : 'transparent'),
            );
        closeDialog();
    }
    function commandShortcut(event: KeyboardEvent): boolean {
        const prefix = event.metaKey || event.ctrlKey ? 'mod+' : '';
        const shift = event.shiftKey ? 'shift+' : '';
        const key = `${prefix}${shift}${event.key.toLowerCase()}`;
        const command = KEYBOARD_SHORTCUTS[key];
        if (!command) return false;
        event.preventDefault();
        DIALOG_SHORTCUTS.has(command) ? openDialog(command) : restoreAndRun(command);
        return true;
    }
    function handleCopy(event: ClipboardEvent): void {
        if (editor.root.value) copySelectionToEvent(editor.root.value, event);
    }
    function handleCut(event: ClipboardEvent): void {
        const root = editor.root.value;
        if (locked.value || !root) {
            event.preventDefault();
            return;
        }
        if (!copySelectionToEvent(root, event)) return;
        // The event was answered here, so the browser takes nothing out by itself.
        if (!executeNativeCommand('delete')) window.getSelection()?.deleteFromDocument();
        syncInput();
    }
    function handleKeydown(event: KeyboardEvent): void {
        emit('keydown', event);
        if (
            locked.value ||
            mentions.handleKeydown(event) ||
            mergeTags.handleKeydown(event) ||
            mentions.handleRemoval(event) ||
            mergeTags.handleRemoval(event)
        )
            return;
        if (editor.root.value && handleChecklistKeydown(editor.root.value, event)) {
            syncInput();
            return;
        }
        if (commandShortcut(event)) return;
        if (event.altKey && event.key === '0') {
            event.preventDefault();
            openDialog('shortcuts');
        }
        if (
            event.key === 'Tab' &&
            editor.root.value &&
            navigateTableCell(editor.root.value, event.shiftKey)
        ) {
            event.preventDefault();
            // Tab in the last cell added a row.
            syncInput();
        }
    }
    function selectionChanged(): void {
        selection.update();
        bulma.refresh();
        mentions.handleSelectionChange();
        mergeTags.handleSelectionChange();
        const current = window.getSelection();
        if (current) emit('selection-change', current);
    }
    function handleFocus(event: FocusEvent): void {
        emit('focus', event);
    }
    function handleBlur(event: FocusEvent): void {
        emit('blur', event);
        const value = editor.sync();
        if (value !== lastCommitted.value) {
            lastCommitted.value = value;
            emit('change', value);
        }
    }
    function handleEditorClick(event: MouseEvent): void {
        if (editor.root.value && syncChecklistCheckbox(editor.root.value, event)) syncInput();
        imageResize.selectFromEvent(event);
        emit('click', event);
    }
    /** An action of the table's context menu: a command, or one of the two dialogs. */
    function handleTableContextAction(action: string): void {
        tableInteractions.restoreSelection();
        selection.save();
        tableInteractions.closeContextMenu();
        if (action === 'cell-properties' || action === 'table-properties') {
            openDialog(action);
            return;
        }
        if (action === 'mergeCells' && tableInteractions.mergeSelectedCells()) return;
        restoreAndRun(action);
        nextTick(() => tableInteractions.refresh());
    }
    const editorInstance = useEditorInstance({
        editor,
        selection,
        inlineImageUpload,
        locked,
        syncInput,
        runCommand: restoreAndRun,
        executeCommand: executeNativeCommand,
        openDialog,
    });
    onMounted(() => document.addEventListener('selectionchange', selectionChanged));
    onBeforeUnmount(() => document.removeEventListener('selectionchange', selectionChanged));

    return {
        config,
        editor,
        selection,
        locked,
        layout,
        menubar,
        toolbar,
        statusbar,
        notice,
        dialog,
        dialogMode,
        sourceCodeEditable,
        activeCommands,
        availableCommands,
        shellStyle,
        linkInitial,
        wordCountData,
        cellPropertiesInitial,
        imagePropertiesInitial,
        popinAnchor,
        drawerOpen,
        tablePropertiesInitial,
        bulma,
        mentions,
        mergeTags,
        mergeTagSidebar,
        imageResize,
        tableInteractions,
        inlineImageUpload,
        editorResize,
        editorInstance,
        ready,
        syncInput,
        restoreAndRun,
        openDialog,
        closeDialog,
        handleMenu,
        dismissNotice,
        handleInput,
        handleKeydown,
        handleCopy,
        handleCut,
        handlePaste,
        handleFocus,
        handleBlur,
        handleEditorClick,
        handleTableContextAction,
        selectionChanged,
        saveLink,
        unlink,
        saveMedia,
        saveTable,
        saveSource,
        saveTableProperties,
        saveCellProperties,
        saveImageProperties,
        leaveBulmaPanel,
        insertCharacter,
        insertTemplate,
        applyDialogColor,
    };
}

/** What `useEditorCore` returns: everything a frame draws from and wires to. */
export type EditorCore = ReturnType<typeof useEditorCore>;
