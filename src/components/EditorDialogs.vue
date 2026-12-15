<script setup lang="ts">
import { defineAsyncComponent } from 'vue';
import type { EditorDialogsEmits, EditorDialogsProps } from '../types';

// Each dialog is loaded when it is first opened, so its code, and the emoji and special
// character lists two of them hold, stay out of the main bundle.
const ColorDialog = defineAsyncComponent(() => import('./dialogs/ColorDialog.vue'));
const CellPropertiesDialog = defineAsyncComponent(
    () => import('./dialogs/CellPropertiesDialog.vue'),
);
const EmojiDialog = defineAsyncComponent(() => import('./dialogs/EmojiDialog.vue'));
const FindReplaceDialog = defineAsyncComponent(() => import('./dialogs/FindReplaceDialog.vue'));
const ImagePropertiesDialog = defineAsyncComponent(
    () => import('./dialogs/ImagePropertiesDialog.vue'),
);
const InfoDialog = defineAsyncComponent(() => import('./dialogs/InfoDialog.vue'));
const LinkDialog = defineAsyncComponent(() => import('./dialogs/LinkDialog.vue'));
const MediaDialog = defineAsyncComponent(() => import('./dialogs/MediaDialog.vue'));
const PreviewDialog = defineAsyncComponent(() => import('./dialogs/PreviewDialog.vue'));
const SourceDialog = defineAsyncComponent(() => import('./dialogs/SourceDialog.vue'));
const SpecialCharacterDialog = defineAsyncComponent(
    () => import('./dialogs/SpecialCharacterDialog.vue'),
);
const TableDialog = defineAsyncComponent(() => import('./dialogs/TableDialog.vue'));
const TablePropertiesDialog = defineAsyncComponent(
    () => import('./dialogs/TablePropertiesDialog.vue'),
);
const TemplateDialog = defineAsyncComponent(() => import('./dialogs/TemplateDialog.vue'));
const WordCountDialog = defineAsyncComponent(() => import('./dialogs/WordCountDialog.vue'));

defineProps<EditorDialogsProps>();
defineEmits<EditorDialogsEmits>();
</script>

<template>
    <LinkDialog
        v-if="dialog === 'link'"
        :initial="linkInitial"
        :allow-relative="config.relativeUrls"
        :can-unlink="Boolean(linkInitial.url)"
        :anchor="popinAnchor"
        @close="$emit('close')"
        @save="$emit('saveLink', $event)"
        @unlink="$emit('unlink')"
    />
    <MediaDialog
        v-if="dialog === 'media'"
        :allow-relative="config.relativeUrls"
        @close="$emit('close')"
        @save="$emit('saveMedia', $event)"
    />
    <TableDialog
        v-if="dialog === 'table'"
        :size="config.tableGridSize"
        @close="$emit('close')"
        @save="(rows, columns) => $emit('saveTable', rows, columns)"
    />
    <SpecialCharacterDialog
        v-if="dialog === 'special-character'"
        @close="$emit('close')"
        @select="$emit('selectCharacter', $event)"
    />
    <EmojiDialog
        v-if="dialog === 'emoji'"
        @close="$emit('close')"
        @select="$emit('selectCharacter', $event)"
    />
    <SourceDialog
        v-if="dialog === 'source'"
        :html="html"
        :editable="sourceCodeEditable"
        :drawer="drawerHost"
        @close="$emit('close')"
        @save="$emit('saveSource', $event)"
    />
    <PreviewDialog
        v-if="dialog === 'preview'"
        :html="previewHtml"
        :content-style="config.contentStyle"
        :drawer="drawerHost"
        @close="$emit('close')"
    />
    <FindReplaceDialog
        v-if="dialog === 'find-replace' && root"
        :root="root"
        :drawer="drawerHost"
        @close="$emit('close')"
        @changed="$emit('changed')"
    />
    <InfoDialog
        v-if="dialog === 'shortcuts' || dialog === 'about'"
        :kind="dialog"
        @close="$emit('close')"
    />
    <WordCountDialog
        v-if="dialog === 'word-count'"
        :counts="wordCountData"
        @close="$emit('close')"
    />
    <TablePropertiesDialog
        v-if="dialog === 'table-properties'"
        :initial="tablePropertiesInitial"
        @close="$emit('close')"
        @save="$emit('saveTableProperties', $event)"
    />
    <CellPropertiesDialog
        v-if="dialog === 'cell-properties'"
        :initial="cellPropertiesInitial"
        :anchor="popinAnchor"
        @close="$emit('close')"
        @save="$emit('saveCellProperties', $event)"
    />
    <ImagePropertiesDialog
        v-if="dialog === 'image-properties'"
        :initial="imagePropertiesInitial"
        :anchor="popinAnchor"
        @close="$emit('close')"
        @save="$emit('saveImageProperties', $event)"
    />
    <TemplateDialog
        v-if="dialog === 'templates'"
        :templates="config.templates"
        :config="config"
        @close="$emit('close')"
        @insert="$emit('insertTemplate', $event)"
    />
    <ColorDialog
        v-if="dialogMode"
        :mode="dialogMode"
        :colors="dialogMode === 'forecolor' ? config.textColors : config.backgroundColors"
        :anchor="popinAnchor"
        @close="$emit('close')"
        @select="$emit('selectColor', $event)"
    />
</template>
