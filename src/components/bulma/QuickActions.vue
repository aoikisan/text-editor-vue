<script setup lang="ts">
import { computed, toRef, useTemplateRef } from 'vue';
import { useFloatingPosition } from '../../composables/useFloatingPosition';
import type { QuickTarget } from '../../composables/useBulmaEditing';
import { LIST_STYLES } from '../../doc/schema';

type LinkAction = 'open' | 'newTab' | 'button' | 'unlink';
interface Action {
    id: string;
    text: string;
    label: string;
    run: () => void;
    pressed?: boolean;
}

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

const command = (id: string, value?: string) => () => emit('command', id, value);
const dialog = (name: string) => () => emit('dialog', name);
const link = (action: LinkAction) => () => emit('link', action);

const listKind = computed(() =>
    props.target.element.closest('ol') ? ('numbered' as const) : ('bulleted' as const),
);
const isButton = computed(() => props.target.element.classList.contains('button'));

const actions = computed<Action[]>(() => {
    const on = (id: string) => Boolean(props.activeCommands[id]);
    const bold = {
        id: 'bold',
        text: 'B',
        label: 'Bold',
        run: command('bold'),
        pressed: on('bold'),
    };
    const italic = {
        id: 'italic',
        text: 'I',
        label: 'Italic',
        run: command('italic'),
        pressed: on('italic'),
    };
    const left = {
        id: 'alignleft',
        text: 'Left',
        label: 'Align left',
        run: command('alignleft'),
        pressed: on('alignleft'),
    };
    const center = {
        id: 'aligncenter',
        text: 'Center',
        label: 'Align center',
        run: command('aligncenter'),
        pressed: on('aligncenter'),
    };
    const addLink = { id: 'link', text: 'Link', label: 'Add link', run: dialog('link') };
    switch (props.target.kind) {
        case 'title': {
            const level = props.target.element.tagName.toLowerCase();
            return [
                ...(['h1', 'h2', 'h3'] as const).map((tag) => ({
                    id: `formatBlock:${tag}`,
                    text: tag.toUpperCase(),
                    label: `Heading ${tag.slice(1)}`,
                    run: command('formatBlock', tag),
                    pressed: level === tag,
                })),
                bold,
                left,
                center,
                { id: 'forecolor', text: 'Color', label: 'Text color', run: dialog('forecolor') },
                addLink,
            ];
        }
        case 'paragraph':
            return [
                bold,
                italic,
                {
                    id: 'underline',
                    text: 'U',
                    label: 'Underline',
                    run: command('underline'),
                    pressed: on('underline'),
                },
                left,
                center,
                addLink,
            ];
        case 'list':
            return [
                {
                    id: 'bullist',
                    text: 'Bullets',
                    label: 'Bulleted list',
                    run: command('bullist'),
                    pressed: listKind.value === 'bulleted',
                },
                {
                    id: 'numlist',
                    text: '1. 2.',
                    label: 'Numbered list',
                    run: command('numlist'),
                    pressed: listKind.value === 'numbered',
                },
                {
                    id: 'outdent',
                    text: 'Outdent',
                    label: 'Decrease indent',
                    run: command('outdent'),
                },
                { id: 'indent', text: 'Indent', label: 'Increase indent', run: command('indent') },
                bold,
                italic,
            ];
        case 'link':
            return [
                {
                    id: 'editAddress',
                    text: props.target.element.getAttribute('href') ?? 'Address',
                    label: 'Edit address',
                    run: () => emit('editAddress'),
                },
                { id: 'open', text: 'Open', label: 'Open link', run: link('open') },
                {
                    id: 'newTab',
                    text: 'New tab',
                    label: 'Open in a new tab',
                    run: link('newTab'),
                    pressed: props.target.element.getAttribute('target') === '_blank',
                },
                ...(props.offerButton && !isButton.value
                    ? [
                          {
                              id: 'button',
                              text: 'Button',
                              label: 'Make a Bulma button',
                              run: link('button'),
                          },
                      ]
                    : []),
                { id: 'unlink', text: 'Unlink', label: 'Remove link', run: link('unlink') },
            ];
    }
    return [];
});

const markerStyles = computed(() => LIST_STYLES[listKind.value]);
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
        <button
            v-for="action in actions"
            :key="action.id"
            type="button"
            class="erag-quick-actions__button"
            :class="{ 'erag-is-active': action.pressed }"
            :disabled="disabled"
            :aria-label="action.label"
            :title="action.label"
            :aria-pressed="action.pressed === undefined ? undefined : action.pressed"
            :data-erag-quick="action.id"
            @mousedown.prevent
            @click="action.run()"
        >
            {{ action.text }}
        </button>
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
            <option value="h1">Heading 1</option>
            <option value="h2">Heading 2</option>
            <option value="h3">Heading 3</option>
            <option value="bullist">Bulleted list</option>
            <option value="numlist">Numbered list</option>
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
