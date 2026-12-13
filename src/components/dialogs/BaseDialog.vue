<script setup lang="ts">
import { nextTick, onMounted, useTemplateRef } from 'vue';
import { useScrollLock } from '../../composables/useScrollLock';
import { focusableElements } from '../../utils/dom';
import EditorDrawer from './EditorDrawer.vue';
import EditorPopin from './EditorPopin.vue';
const props = withDefaults(
    defineProps<{
        title: string;
        wide?: boolean;
        compact?: boolean;
        closeLabel?: string;
        footerDivider?: boolean;
        bodyClass?: string;
        /** With an element, the dialog opens as a popin anchored at it instead. */
        anchor?: HTMLElement | null;
        /** With an element, the dialog opens as a drawer in it instead, beside the content. */
        drawer?: HTMLElement | null;
    }>(),
    {
        anchor: null,
        drawer: null,
        bodyClass: '',
        closeLabel: 'Close',
        compact: false,
        footerDivider: true,
        wide: false,
    },
);
const emit = defineEmits<{ close: [] }>();
defineSlots<{ default(): unknown; footer(): unknown }>();
const panel = useTemplateRef<HTMLElement>('panel');
// A popin or a drawer locks nothing: the page and the content stay usable.
const modal = !props.anchor && !props.drawer;
if (modal) useScrollLock();
onMounted(async () => {
    if (!modal) return;
    await nextTick();
    // The first field of the dialog takes the focus, so what is typed next goes into
    // it. A dialog with nothing to fill in gives it to its first button.
    const body = panel.value?.querySelector<HTMLElement>('.erag-dialog__body');
    const first =
        (body ? focusableElements(body)[0] : undefined) ??
        focusableElements(panel.value as HTMLElement)[0];
    first?.focus();
});
function keydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
        emit('close');
        return;
    }
    if (event.key !== 'Tab' || !panel.value) return;
    const items = focusableElements(panel.value);
    const first = items[0];
    const last = items.at(-1);
    if (event.shiftKey && event.target === first) {
        event.preventDefault();
        last?.focus();
    } else if (!event.shiftKey && event.target === last) {
        event.preventDefault();
        first?.focus();
    }
}
</script>
<template>
    <EditorPopin
        v-if="props.anchor"
        :title="title"
        :anchor="props.anchor"
        :close-label="props.closeLabel"
        @close="emit('close')"
    >
        <slot />
        <template
            v-if="$slots.footer"
            #footer
            ><slot name="footer"
        /></template>
    </EditorPopin>
    <Teleport
        v-else-if="props.drawer"
        :to="props.drawer"
    >
        <EditorDrawer
            class="erag-drawer--dialog"
            :title="title"
            :close-label="props.closeLabel"
            :body-class="props.bodyClass"
            @close="emit('close')"
        >
            <slot />
            <template
                v-if="$slots.footer"
                #footer
                ><slot name="footer"
            /></template>
        </EditorDrawer>
    </Teleport>
    <Teleport
        v-else
        to="body"
    >
        <div
            class="erag-dialog-backdrop"
            @mousedown.self="emit('close')"
        >
            <section
                ref="panel"
                class="erag-dialog"
                :class="{
                    'erag-dialog--wide': wide,
                    'erag-dialog--compact': compact,
                }"
                role="dialog"
                aria-modal="true"
                :aria-label="title"
                @keydown="keydown"
            >
                <header class="erag-dialog__header">
                    <h2 class="erag-dialog__title">{{ title }}</h2>
                    <button
                        type="button"
                        class="erag-dialog__close"
                        :aria-label="props.closeLabel"
                        @click="emit('close')"
                    >
                        ×
                    </button>
                </header>
                <div
                    class="erag-dialog__body"
                    :class="props.bodyClass"
                >
                    <slot />
                </div>
                <footer
                    v-if="$slots.footer"
                    class="erag-dialog__footer"
                    :class="{ 'erag-dialog__footer--divided': props.footerDivider }"
                >
                    <slot name="footer" />
                </footer>
            </section>
        </div>
    </Teleport>
</template>
