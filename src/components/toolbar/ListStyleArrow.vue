<script setup lang="ts">
import EditorIcon from '../icons/EditorIcon.vue';

// The narrow arrow beside Bulleted list and Numbered list. The button itself makes the
// list; this one opens the list styles.
defineProps<{ label: string; expanded: boolean; disabled: boolean }>();
defineEmits<{ toggle: [event: MouseEvent] }>();
</script>
<template>
    <button
        type="button"
        class="erag-toolbar__button erag-toolbar__button--split-arrow"
        :class="{ 'erag-is-active': expanded, 'erag-is-disabled': disabled }"
        :disabled="disabled"
        :aria-label="`${label} styles`"
        :title="`${label} styles`"
        aria-haspopup="menu"
        :aria-expanded="expanded"
        @mousedown.prevent
        @click="$emit('toggle', $event)"
    >
        <EditorIcon
            name="chevron-down"
            :size="12"
        />
    </button>
</template>
