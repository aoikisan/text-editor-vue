<script setup lang="ts">
import { computed, useTemplateRef } from 'vue';
import { useEditorCore } from '../composables/useEditorCore';
import { useInlineToolbar } from '../composables/useInlineToolbar';
import type { EditorEmits, EditorProps, EditorSlots } from '../types';
import EditorContent from './EditorContent.vue';
import EditorDialogs from './EditorDialogs.vue';
import EditorMenuBar from './EditorMenuBar.vue';
import EditorStatusBar from './EditorStatusBar.vue';
import EditorToolbar from './EditorToolbar.vue';
import InlineToolbar from './InlineToolbar.vue';
import BulmaPartPanel from './bulma/BulmaPartPanel.vue';
import QuickActions from './bulma/QuickActions.vue';
import MentionDropdown from './mentions/MentionDropdown.vue';
import MentionHoverCard from './mentions/MentionHoverCard.vue';
import MergeTagDropdown from './merge-tags/MergeTagDropdown.vue';
import MergeTagSidebar from './merge-tags/MergeTagSidebar.vue';
import ImageResizeOverlay from './images/ImageResizeOverlay.vue';
import InlineImageUploadPortal from './images/InlineImageUploadPortal.vue';
import TableContextMenu from './tables/TableContextMenu.vue';
import TableInteractionOverlay from './tables/TableInteractionOverlay.vue';

// The frames around the editing core: classic (menubar, toolbar, content, status bar),
// compact (the toolbar only), inline (a toolbar at the selection) and panel (classic with
// the settings panel kept beside the content). Everything the editor does lives in
// useEditorCore; this file only draws and wires.
defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<EditorProps>(), {
    modelValue: '',
    disabled: false,
    readonly: false,
    ariaLabel: 'Rich text editor',
});
const emit = defineEmits<EditorEmits>();
defineSlots<EditorSlots>();
const shell = useTemplateRef<HTMLElement>('shell');
const contentWrap = useTemplateRef<HTMLElement>('contentWrap');
const {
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
    tablePropertiesInitial,
    imagePropertiesInitial,
    popinAnchor,
    drawerOpen,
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
} = useEditorCore(props, emit, { shell, contentWrap });
const inline = useInlineToolbar(
    editor.root,
    shell,
    computed(() => layout.value === 'inline' && !locked.value),
);
function contentBlurred(event: FocusEvent): void {
    handleBlur(event);
    inline.blurred(event);
}
defineExpose(editorInstance);
</script>

<template>
    <div
        ref="shell"
        class="erag-editor"
        :class="[
            {
                'erag-is-disabled': props.disabled,
                'erag-is-readonly': locked && !props.disabled,
                'erag-editor--toolbar-first': !menubar && Boolean(toolbar) && layout !== 'inline',
            },
            layout === 'classic' ? '' : `erag-editor--layout-${layout}`,
        ]"
        :style="shellStyle"
    >
        <input
            v-if="name"
            type="hidden"
            :name="name"
            :value="editor.html.value"
        />
        <EditorMenuBar
            v-if="menubar"
            :menus="menubar === true ? true : menubar"
            :plugins="config.plugins"
            :disabled="props.disabled"
            :locked="locked"
            :active-commands="activeCommands"
            :available-commands="availableCommands"
            :inside-table="selection.state.value.insideTable"
            :line-height-formats="config.lineHeightFormats"
            :date-formats="config.dateFormats"
            :time-formats="config.timeFormats"
            :merge-tags="config.mergeTags"
            :templates="config.templates"
            :merge-tag-sidebar-open="mergeTagSidebar.isOpen.value"
            :template-dialog-open="dialog === 'templates'"
            @opening="mergeTagSidebar.handleMenubarOpening"
            @merge-tag-toggle="mergeTagSidebar.toggle"
            @templates-open="openDialog('templates')"
            @select="handleMenu"
            ><template
                v-if="$slots['menubar-end']"
                #end
                ><slot name="menubar-end" /></template
        ></EditorMenuBar>
        <EditorToolbar
            v-if="toolbar && layout !== 'inline'"
            :toolbar="toolbar"
            :config="config"
            :disabled="props.disabled"
            :locked="locked"
            :active-commands="activeCommands"
            :available-commands="availableCommands"
            :inside-table="selection.state.value.insideTable"
            @command="restoreAndRun"
            @dialog="openDialog"
            ><template
                v-if="$slots['toolbar-start']"
                #start
                ><slot name="toolbar-start" /></template
            ><template
                v-if="$slots['toolbar-end']"
                #end
                ><slot name="toolbar-end" /></template
        ></EditorToolbar>
        <p
            v-if="notice"
            class="erag-editor__notice"
            role="alert"
        >
            <span class="erag-editor__notice-text">{{ notice }}</span>
            <button
                type="button"
                class="erag-editor__notice-close"
                aria-label="Dismiss"
                @click="dismissNotice"
            >
                x
            </button>
        </p>
        <InlineToolbar
            v-if="toolbar && inline.shown.value && inline.box.value"
            :box="inline.box.value"
            @close="inline.hide"
        >
            <EditorToolbar
                :toolbar="toolbar"
                :config="config"
                :disabled="props.disabled"
                :locked="locked"
                :active-commands="activeCommands"
                :available-commands="availableCommands"
                :inside-table="selection.state.value.insideTable"
                @command="restoreAndRun"
                @dialog="openDialog"
                ><template
                    v-if="$slots['toolbar-start']"
                    #start
                    ><slot name="toolbar-start" /></template
                ><template
                    v-if="$slots['toolbar-end']"
                    #end
                    ><slot name="toolbar-end" /></template
            ></EditorToolbar>
        </InlineToolbar>
        <QuickActions
            v-if="bulma.quick.value && bulma.quickMode.value === 'static'"
            :target="bulma.quick.value"
            mode="static"
            :disabled="locked"
            :active-commands="activeCommands"
            :offer-button="bulma.parts.value.includes('button')"
            @command="restoreAndRun"
            @dialog="openDialog"
            @link="bulma.linkAction"
            @edit-address="bulma.editAddress()"
            @element="bulma.elementAction"
        />
        <div
            ref="contentWrap"
            class="erag-editor__content-wrap"
            :class="{
                'erag-editor__content-wrap--bulma-panel':
                    bulma.panelShown.value || layout === 'panel',
                'erag-editor__content-wrap--drawer': drawerOpen,
            }"
        >
            <QuickActions
                v-if="bulma.quick.value && bulma.quickMode.value === 'floating'"
                :target="bulma.quick.value"
                mode="floating"
                :disabled="locked"
                :active-commands="activeCommands"
                :offer-button="bulma.parts.value.includes('button')"
                :boundary="contentWrap"
                @command="restoreAndRun"
                @dialog="openDialog"
                @link="bulma.linkAction"
                @edit-address="bulma.editAddress()"
                @element="bulma.elementAction"
            />
            <BulmaPartPanel
                v-if="bulma.panelShown.value && bulma.node.value && bulma.part.value"
                :node="bulma.node.value"
                :element="bulma.part.value"
                :disabled="locked"
                @settings="bulma.setSettings"
                @change="bulma.changePart"
                @remove="bulma.removePart"
                @add-image="bulma.addCardImage"
                @edit-address="bulma.editAddress(bulma.part.value)"
                @leave="leaveBulmaPanel"
            />
            <aside
                v-else-if="layout === 'panel'"
                class="erag-bulma-panel erag-bulma-panel--empty"
                aria-label="Settings"
            >
                <p class="erag-bulma-panel__hint">
                    Place the caret in a Bulma part to see its settings here.
                </p>
            </aside>
            <EditorContent
                :id="props.id"
                :html="editor.html.value"
                :disabled="props.disabled"
                :readonly="locked"
                :placeholder="config.placeholder"
                :spellcheck="config.spellcheck"
                :direction="config.direction"
                :content-class="config.contentClass"
                :content-style="config.contentStyle"
                :label="props.ariaLabel"
                @ready="ready"
                @click="handleEditorClick"
                @focus="handleFocus"
                @blur="contentBlurred"
                @input="handleInput"
                @keydown="handleKeydown"
                @copy="handleCopy"
                @cut="handleCut"
                @paste="handlePaste"
                @selectionchange="selectionChanged"
            />
            <ImageResizeOverlay
                v-if="imageResize.box.value"
                :box="imageResize.box.value"
                :deleting="imageResize.deleting.value"
                :delete-error="imageResize.deleteError.value"
                :delete-from-server="Boolean(config.imagesDeleteHandler)"
                @resize-start="imageResize.resizeStart"
                @delete="imageResize.deleteSelected(config.imagesDeleteHandler)"
                @properties="openDialog('image-properties')"
            />
            <TableInteractionOverlay
                v-if="tableInteractions.tableBox.value"
                :table-box="tableInteractions.tableBox.value"
                :cell-boxes="tableInteractions.cellBoxes.value"
                @resize-start="tableInteractions.resizeStart"
            />
            <div
                v-if="editor.empty.value && !inlineImageUpload.isOpen.value && $slots.empty"
                class="erag-editor__empty"
            >
                <slot name="empty" />
            </div>
            <Transition name="erag-merge-tag-sidebar">
                <MergeTagSidebar
                    v-if="mergeTagSidebar.isOpen.value"
                    :id="mergeTagSidebar.id"
                    :items="config.mergeTags.items"
                    :disabled="locked"
                    @close="mergeTagSidebar.close"
                    @select="mergeTagSidebar.select"
                />
            </Transition>
        </div>
        <TableContextMenu
            v-if="tableInteractions.contextMenu.value"
            :position="tableInteractions.contextMenu.value"
            :multiple-cells="tableInteractions.hasMultipleCells.value"
            @select="handleTableContextAction"
        />
        <InlineImageUploadPortal
            :target="inlineImageUpload.target.value"
            :config="config"
            :state="inlineImageUpload.state"
            :picking="inlineImageUpload.picking.value"
            :error="inlineImageUpload.message.value"
            @file="inlineImageUpload.uploadFile"
            @insert-url="inlineImageUpload.insertUrl"
            @pick="inlineImageUpload.pickImage"
            @close="inlineImageUpload.close"
        />
        <EditorStatusBar
            v-if="statusbar"
            :path="selection.state.value.path"
            :counts="editor.counts.value"
            :resize="config.resize"
            :help-text="config.helpShortcutText"
            :disabled="props.disabled"
            @resize-start="editorResize.start"
            ><template
                v-if="$slots['statusbar-start']"
                #start
                ><slot name="statusbar-start" /></template
            ><template
                v-if="$slots['statusbar-end']"
                #end
                ><slot name="statusbar-end" /></template
        ></EditorStatusBar>
        <MentionDropdown
            v-if="mentions.isOpen.value"
            :items="mentions.items.value"
            :active-index="mentions.activeIndex.value"
            :state="mentions.state.value"
            :query="mentions.query.value"
            :position-style="mentions.positionStyle.value"
            @activate="mentions.setActiveIndex"
            @select="mentions.select"
            @retry="mentions.retry"
            @ready="mentions.setDropdownElement"
        >
            <template
                v-if="$slots['mention-item']"
                #item="slotProps"
            >
                <slot
                    name="mention-item"
                    v-bind="slotProps"
                />
            </template>
            <template
                v-if="$slots['mention-loading']"
                #loading="slotProps"
            >
                <slot
                    name="mention-loading"
                    v-bind="slotProps"
                />
            </template>
            <template
                v-if="$slots['mention-empty']"
                #empty="slotProps"
            >
                <slot
                    name="mention-empty"
                    v-bind="slotProps"
                />
            </template>
            <template
                v-if="$slots['mention-error']"
                #error="slotProps"
            >
                <slot
                    name="mention-error"
                    v-bind="slotProps"
                />
            </template>
        </MentionDropdown>
        <MergeTagDropdown
            v-if="mergeTags.isOpen.value"
            :items="mergeTags.items.value"
            :active-index="mergeTags.activeIndex.value"
            :query="mergeTags.query.value"
            :position-style="mergeTags.positionStyle.value"
            @activate="mergeTags.setActiveIndex"
            @select="mergeTags.select"
            @ready="mergeTags.setDropdownElement"
        />
        <MentionHoverCard
            v-if="mentions.hoverItem.value"
            :item="mentions.hoverItem.value"
            :position-style="mentions.hoverPositionStyle.value"
            @ready="mentions.setHoverCardElement"
        />
    </div>
    <EditorDialogs
        :dialog="dialog"
        :dialog-mode="dialogMode"
        :config="config"
        :link-initial="linkInitial"
        :html="editor.html.value"
        :preview-html="editor.clean(editor.html.value)"
        :source-code-editable="sourceCodeEditable"
        :root="editor.root.value"
        :word-count-data="wordCountData"
        :cell-properties-initial="cellPropertiesInitial"
        :table-properties-initial="tablePropertiesInitial"
        :image-properties-initial="imagePropertiesInitial"
        :popin-anchor="popinAnchor"
        :drawer-host="contentWrap"
        @close="closeDialog"
        @save-link="saveLink"
        @unlink="unlink"
        @save-media="saveMedia"
        @save-table="saveTable"
        @select-character="insertCharacter"
        @save-source="saveSource"
        @changed="syncInput"
        @save-table-properties="saveTableProperties"
        @save-cell-properties="saveCellProperties"
        @save-image-properties="saveImageProperties"
        @select-color="applyDialogColor"
        @insert-template="insertTemplate"
    />
</template>
