<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, shallowRef, useTemplateRef } from 'vue';
import { useFloatingPosition } from '../../composables/useFloatingPosition';
import { focusableElements } from '../../utils/dom';

// A popin: a small edit in a popover anchored at the element it edits, in place of a
// modal dialog. It is put in the browser's top layer with the native popover API where
// the browser has it. Escape, Cancel or a press outside closes it, and the focus goes
// back to where it was when it opened.
const props = withDefaults(
    defineProps<{ title: string; anchor: HTMLElement; closeLabel?: string }>(),
    { closeLabel: 'Close' },
);
const emit = defineEmits<{ close: [] }>();
defineSlots<{ default(): unknown; footer(): unknown }>();
const panel = useTemplateRef<HTMLElement>('panel');
const anchorRef = shallowRef<HTMLElement | null>(props.anchor);
// Where the browser has no popover API, the attribute would only hide the popin.
const popover =
    typeof HTMLElement !== 'undefined' && typeof HTMLElement.prototype.showPopover === 'function'
        ? 'manual'
        : undefined;
const { style } = useFloatingPosition(anchorRef, panel);
// Where the focus was when the popin opened: it goes back there when it closes.
const returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;

function pressedOutside(event: PointerEvent): void {
    const target = event.target;
    if (target instanceof Node && !panel.value?.contains(target)) emit('close');
}

onMounted(async () => {
    const element = panel.value;
    if (element && typeof element.showPopover === 'function') element.showPopover();
    document.addEventListener('pointerdown', pressedOutside, true);
    await nextTick();
    const body = element?.querySelector<HTMLElement>('.erag-popin__body');
    const first =
        (body ? focusableElements(body)[0] : undefined) ??
        (element ? focusableElements(element)[0] : undefined);
    first?.focus();
});
onBeforeUnmount(() => {
    document.removeEventListener('pointerdown', pressedOutside, true);
    const element = panel.value;
    const focusInside = element?.contains(document.activeElement) ?? false;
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
    <Teleport to="body">
        <section
            ref="panel"
            class="erag-popin"
            :popover="popover"
            role="dialog"
            :aria-label="title"
            :style="style"
            data-erag-popin
            @keydown="keydown"
        >
            <header class="erag-popin__header">
                <h2 class="erag-popin__title">{{ title }}</h2>
                <button
                    type="button"
                    class="erag-popin__close"
                    :aria-label="props.closeLabel"
                    @click="emit('close')"
                >
                    x
                </button>
            </header>
            <div class="erag-popin__body">
                <slot />
            </div>
            <footer
                v-if="$slots.footer"
                class="erag-popin__footer"
            >
                <slot name="footer" />
            </footer>
        </section>
    </Teleport>
</template>
