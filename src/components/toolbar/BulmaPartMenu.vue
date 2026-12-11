<script setup lang="ts">
import { nextTick, onMounted, useTemplateRef } from 'vue';
import type { BulmaPart } from '../../doc/schema';
import { PART_LABELS } from '../../utils/bulmaParts';

defineProps<{ parts: BulmaPart[] }>();
const emit = defineEmits<{ close: []; select: [part: BulmaPart] }>();
const root = useTemplateRef<HTMLElement>('root');

function keydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
        event.preventDefault();
        emit('close');
        return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const buttons = [...(root.value?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
    if (!buttons.length) return;
    const current = Math.max(0, buttons.indexOf(document.activeElement as HTMLButtonElement));
    const next =
        event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? buttons.length - 1
              : (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
    buttons[next]?.focus();
}

onMounted(async () => {
    await nextTick();
    root.value?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
});
</script>

<template>
    <div
        ref="root"
        class="erag-bulma-menu"
        role="menu"
        aria-label="Insert a Bulma part"
        @keydown="keydown"
    >
        <div class="erag-bulma-menu__title">Insert a Bulma part</div>
        <button
            v-for="part in parts"
            :key="part"
            type="button"
            role="menuitem"
            class="erag-bulma-menu__item"
            :data-erag-bulma-part="part"
            @mousedown.prevent
            @click="emit('select', part)"
        >
            <span class="erag-bulma-menu__name">{{ PART_LABELS[part].label }}</span>
            <span class="erag-bulma-menu__hint">{{ PART_LABELS[part].hint }}</span>
        </button>
    </div>
</template>
