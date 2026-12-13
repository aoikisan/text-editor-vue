import { computed, onBeforeUnmount, onMounted, shallowRef, type Ref } from 'vue';

/** Where a selection is on screen, in viewport pixels. */
export interface SelectionBox {
    top: number;
    bottom: number;
    left: number;
}

/**
 * The toolbar of the inline layout: shown while text is selected in the content, and
 * hidden when the selection collapses or leaves the editor.
 *
 * While the focus is in the editor's frame but not in the content (a select of the
 * toolbar, say), the toolbar stays where it is, so it can be used.
 */
export function useInlineToolbar(
    root: Ref<HTMLElement | null>,
    shell: Ref<HTMLElement | null>,
    enabled: Ref<boolean>,
) {
    const box = shallowRef<SelectionBox | null>(null);
    const shown = computed(() => enabled.value && box.value !== null);

    function measure(range: Range, content: HTMLElement): SelectionBox {
        const rect =
            typeof range.getBoundingClientRect === 'function'
                ? range.getBoundingClientRect()
                : content.getBoundingClientRect();
        return { top: rect.top, bottom: rect.bottom, left: rect.left };
    }

    function update(): void {
        const content = root.value;
        if (!enabled.value || !content) {
            box.value = null;
            return;
        }
        const selection = window.getSelection();
        const inContent =
            selection !== null &&
            selection.rangeCount > 0 &&
            selection.anchorNode !== null &&
            content.contains(selection.anchorNode);
        if (inContent) {
            box.value = selection.isCollapsed ? null : measure(selection.getRangeAt(0), content);
            return;
        }
        const active = document.activeElement;
        if (!(active && shell.value?.contains(active) && !content.contains(active)))
            box.value = null;
    }

    /** The content lost the focus: hide unless the focus went into the frame. */
    function blurred(event: FocusEvent): void {
        const next = event.relatedTarget;
        if (!(next instanceof Node && shell.value?.contains(next))) box.value = null;
    }

    function hide(): void {
        box.value = null;
    }

    onMounted(() => document.addEventListener('selectionchange', update));
    onBeforeUnmount(() => document.removeEventListener('selectionchange', update));

    return { box, shown, update, blurred, hide };
}
