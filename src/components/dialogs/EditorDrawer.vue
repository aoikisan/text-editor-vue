<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, useTemplateRef } from 'vue';
import { focusableElements } from '../../utils/dom';
import EditorIcon from '../icons/EditorIcon.vue';

// A popout: a large task in a drawer beside the content, which stays in view and can be
// edited while the drawer is open. Escape, or the close button, closes it, and the focus
// goes back to where it was when it opened. A drawer with no title bar (the settings of
// a Bulma part, which follow the caret) is not closed: Escape asks to leave it.
const props = withDefaults(
    defineProps<{
        title: string;
        /** The text of the title bar, where it is not the drawer's name. */
        heading?: string;
        closeLabel?: string;
        /** Draws the title bar with its close button. */
        titleBar?: boolean;
        /** Gives the focus to the first field when the drawer opens. */
        focusFirst?: boolean;
        bodyClass?: string;
    }>(),
    { bodyClass: '', closeLabel: 'Close', focusFirst: true, heading: '', titleBar: true },
);
const emit = defineEmits<{ close: [] }>();
defineSlots<{ default(): unknown; footer(): unknown }>();
const panel = useTemplateRef<HTMLElement>('panel');
// Where the focus was when the drawer opened: it goes back there when it closes.
const returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;

onMounted(async () => {
    if (!props.focusFirst) return;
    await nextTick();
    const element = panel.value;
    const body = element?.querySelector<HTMLElement>('.erag-drawer__body');
    const first =
        (body ? focusableElements(body)[0] : undefined) ??
        (element ? focusableElements(element)[0] : undefined);
    first?.focus();
});
onBeforeUnmount(() => {
    const focusInside = panel.value?.contains(document.activeElement) ?? false;
    if (returnTo?.isConnected && (focusInside || document.activeElement === document.body))
        returnTo.focus();
});

function keydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    emit('close');
}
</script>

<template>
    <aside
        ref="panel"
        class="erag-drawer"
        :aria-label="title"
        data-erag-drawer
        @keydown="keydown"
    >
        <header
            v-if="props.titleBar"
            class="erag-drawer__header"
        >
            <h2 class="erag-drawer__title">{{ props.heading || title }}</h2>
            <button
                type="button"
                class="erag-drawer__close"
                :aria-label="props.closeLabel"
                @mousedown.prevent
                @click="emit('close')"
            >
                <EditorIcon
                    name="close"
                    :size="18"
                />
            </button>
        </header>
        <div
            class="erag-drawer__body"
            :class="props.bodyClass"
        >
            <slot />
        </div>
        <footer
            v-if="$slots.footer"
            class="erag-drawer__footer"
        >
            <slot name="footer" />
        </footer>
    </aside>
</template>
