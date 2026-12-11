<script setup lang="ts">
import { computed, toRef, useTemplateRef } from 'vue';
import { useFloatingPosition } from '../../composables/useFloatingPosition';
import type { QuickTarget } from '../../composables/useBulmaEditing';
import {
    MARKER_STYLES,
    QUICK_ACTIONS,
    TURN_INTO,
    type ElementAction,
    type LinkAction,
    type QuickAction,
} from './quickActionList';

const props = defineProps<{
    target: QuickTarget;
    mode: 'floating' | 'static';
    disabled: boolean;
    activeCommands: Record<string, boolean>;
    /** Whether "Make a Bulma button" is offered: the button part is in the insert menu. */
    offerButton: boolean;
    boundary?: HTMLElement | null;
}>();
const emit = defineEmits<{
    command: [id: string, value?: string];
    dialog: [name: string];
    link: [action: LinkAction];
    editAddress: [];
    element: [action: ElementAction, value?: string];
}>();

const NAMES: Record<QuickTarget['kind'], string> = {
    title: 'Title',
    paragraph: 'Paragraph',
    list: 'List',
    link: 'Link',
};

const bar = useTemplateRef<HTMLElement>('bar');
const trigger = computed(() => (props.mode === 'floating' ? props.target.element : null));
const { style: floatingStyle } = useFloatingPosition(
    trigger,
    bar,
    toRef(() => props.boundary ?? null),
);

const listKind = computed(() =>
    props.target.element.closest('ol') ? ('numbered' as const) : ('bulleted' as const),
);
const isButton = computed(() => props.target.element.classList.contains('button'));

const actions = computed(() =>
    QUICK_ACTIONS[props.target.kind].filter(
        (action) => action.link !== 'button' || (props.offerButton && !isButton.value),
    ),
);

function pressed(action: QuickAction): boolean | undefined {
    const how = action.pressed;
    if (!how) return undefined;
    const element = props.target.element;
    if ('active' in how) return Boolean(props.activeCommands[how.active]);
    if ('level' in how) return element.tagName.toLowerCase() === how.level;
    if ('list' in how) return listKind.value === how.list;
    if ('className' in how) return element.classList.contains(how.className);
    return element.getAttribute('target') === how.target;
}

/** The title size the heading shows now, as its select's value; '' for none. */
const titleSize = computed(() => {
    const element = props.target.element;
    if (!element.classList.contains('title')) return '';
    return (
        [1, 2, 3, 4, 5, 6].map(String).find((size) => element.classList.contains(`is-${size}`)) ??
        ''
    );
});

/** The select changes only the element's own class; it needs no caret of its own. */
function chooseOption(action: QuickAction, event: Event): void {
    if (action.element) emit('element', action.element, (event.target as HTMLSelectElement).value);
}

/** The address of a link is its button's text, so the bar shows where it goes. */
function textOf(action: QuickAction): string {
    return action.editAddress
        ? (props.target.element.getAttribute('href') ?? action.text)
        : action.text;
}

function run(action: QuickAction): void {
    if (action.command) emit('command', action.command, action.value);
    else if (action.dialog) emit('dialog', action.dialog);
    else if (action.link) emit('link', action.link);
    else if (action.editAddress) emit('editAddress');
    else if (action.element) emit('element', action.element);
}

const markerStyles = computed(() => MARKER_STYLES[listKind.value]);
function chooseMarker(event: Event): void {
    const style = (event.target as HTMLSelectElement).value;
    if (style) emit('command', listKind.value === 'numbered' ? 'numlist' : 'bullist', style);
}
function turnInto(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (value === 'bullist' || value === 'numlist') emit('command', value);
    else if (value) emit('command', 'formatBlock', value);
}
/** A select takes the focus from the content; the caret is kept before it does. */
function keepCaret(): void {
    emit('command', 'saveSelection');
}
</script>

<template>
    <div
        ref="bar"
        class="erag-quick-actions"
        :class="`erag-quick-actions--${mode}`"
        role="toolbar"
        :aria-label="`${NAMES[target.kind]} quick actions`"
        :data-erag-quick-actions="target.kind"
        :style="mode === 'floating' ? floatingStyle : undefined"
    >
        <span
            v-if="mode === 'static'"
            class="erag-quick-actions__name"
            >{{ NAMES[target.kind] }}</span
        >
        <template
            v-for="action in actions"
            :key="action.id"
        >
            <select
                v-if="action.options"
                class="erag-quick-actions__select"
                :aria-label="action.label"
                :title="action.label"
                :value="titleSize"
                :disabled="disabled"
                :data-erag-quick="action.id"
                @change="chooseOption(action, $event)"
            >
                <option
                    v-for="option in action.options"
                    :key="option.value"
                    :value="option.value"
                >
                    {{ option.label }}
                </option>
            </select>
            <button
                v-else
                type="button"
                class="erag-quick-actions__button"
                :class="{ 'erag-is-active': pressed(action) }"
                :disabled="disabled"
                :aria-label="action.label"
                :title="action.label"
                :aria-pressed="pressed(action)"
                :data-erag-quick="action.id"
                @mousedown.prevent
                @click="run(action)"
            >
                {{ textOf(action) }}
            </button>
        </template>
        <select
            v-if="target.kind === 'paragraph'"
            class="erag-quick-actions__select"
            aria-label="Turn into"
            :disabled="disabled"
            data-erag-quick="turnInto"
            @mousedown="keepCaret"
            @change="turnInto"
        >
            <option value="">Turn into</option>
            <option
                v-for="option in TURN_INTO"
                :key="option.value"
                :value="option.value"
            >
                {{ option.label }}
            </option>
        </select>
        <select
            v-if="target.kind === 'list'"
            class="erag-quick-actions__select"
            aria-label="Marker style"
            :disabled="disabled"
            data-erag-quick="marker"
            @mousedown="keepCaret"
            @change="chooseMarker"
        >
            <option value="">Marker</option>
            <option
                v-for="style in markerStyles"
                :key="style"
                :value="style"
            >
                {{ style }}
            </option>
        </select>
    </div>
</template>
