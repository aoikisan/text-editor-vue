<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef, watch } from 'vue';
import type { SelectionBox } from '../composables/useInlineToolbar';
import { VIEWPORT_PADDING } from '../composables/useFloatingPosition';

// The floating box of the inline layout. It sits above the selection, or below it when
// there is no room above, and stays inside the viewport.
const GAP = 6;
const props = defineProps<{ box: SelectionBox }>();
defineEmits<{ close: [] }>();
const element = useTemplateRef<HTMLElement>('element');
const height = shallowRef(0);
const width = shallowRef(0);

watch(
    () => props.box,
    async () => {
        await nextTick();
        const rect = element.value?.getBoundingClientRect();
        height.value = rect?.height ?? 0;
        width.value = rect?.width ?? 0;
    },
    { immediate: true },
);

const style = computed(() => {
    const above = props.box.top - height.value - GAP;
    const top = above >= VIEWPORT_PADDING ? above : props.box.bottom + GAP;
    const maxLeft = Math.max(VIEWPORT_PADDING, window.innerWidth - width.value - VIEWPORT_PADDING);
    const left = Math.min(Math.max(VIEWPORT_PADDING, props.box.left), maxLeft);
    return { top: `${top}px`, left: `${left}px` };
});
</script>

<template>
    <div
        ref="element"
        class="erag-editor__inline-toolbar"
        :style="style"
        data-erag-inline-toolbar
        @keydown.esc="$emit('close')"
    >
        <slot />
    </div>
</template>
