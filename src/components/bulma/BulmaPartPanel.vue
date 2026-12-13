<script setup lang="ts">
import { computed } from 'vue';
import {
    BULMA_COLORS,
    BULMA_SIZES,
    COLUMN_SIZES,
    COLUMNS_FROM,
    MAX_CARD_FOOTER_LINKS,
    MAX_COLUMN_GAP,
    MAX_COLUMNS,
    MAX_TAGS,
    TAG_SIZES,
    type BulmaColor,
    type TagItem,
} from '../../doc/schema';
import { PART_LABELS, type PartChange, type PartNode } from '../../utils/bulmaParts';
import EditorDrawer from '../dialogs/EditorDrawer.vue';

const props = defineProps<{
    node: PartNode;
    element: HTMLElement;
    disabled: boolean;
}>();
const emit = defineEmits<{
    settings: [next: PartNode];
    change: [change: PartChange];
    remove: [];
    addImage: [];
    editAddress: [];
    /** Escape in the panel: the focus goes back to the part in the content. */
    leave: [];
}>();

const COLOR_LABELS: Record<BulmaColor, string> = {
    default: 'Default',
    primary: 'Primary',
    link: 'Link',
    info: 'Info',
    success: 'Success',
    warning: 'Warning',
    danger: 'Danger',
};
const SIZE_LABELS: Record<string, string> = {
    small: 'Small',
    normal: 'Normal',
    medium: 'Medium',
    large: 'Large',
};
const GAPS = Array.from({ length: MAX_COLUMN_GAP + 1 }, (_, step) => step);

const title = computed(
    () => PART_LABELS[props.node.type === 'button' ? 'button' : props.node.type].label,
);

function set<K extends string>(key: K, value: unknown): void {
    emit('settings', { ...props.node, [key]: value } as PartNode);
}
function setTag(index: number, patch: Partial<TagItem>): void {
    if (props.node.type !== 'tags') return;
    const items = props.node.items.map((item, at) => (at === index ? { ...item, ...patch } : item));
    emit('settings', { ...props.node, items });
}
function setColumnSize(index: number, value: string): void {
    if (props.node.type !== 'columns') return;
    const columns = props.node.columns.map((column, at) => {
        if (at !== index) return column;
        const size = COLUMN_SIZES.find((name) => name === value);
        return size ? { ...column, size } : { type: column.type, content: column.content };
    });
    emit('settings', { ...props.node, columns });
}
function setGap(value: string): void {
    if (props.node.type !== 'columns') return;
    const gap = value === '' ? undefined : Number(value);
    const { gap: _old, ...rest } = props.node;
    emit('settings', gap === undefined ? rest : { ...rest, gap });
}
const hasColor = computed(() => ['notification', 'message', 'button'].includes(props.node.type));
const hasSize = computed(() => props.node.type === 'message' || props.node.type === 'button');
const color = computed(() => ('color' in props.node ? props.node.color : 'default'));
const hasImage = computed(() => Boolean(props.element.querySelector(':scope > .card-image img')));
const footerCount = computed(() => (props.node.type === 'card' ? props.node.footer.length : 0));
</script>

<template>
    <EditorDrawer
        class="erag-bulma-panel"
        :title="`${title} settings`"
        :title-bar="false"
        :focus-first="false"
        :data-erag-bulma-panel="node.type"
        @close="emit('leave')"
    >
        <div class="erag-bulma-panel__head">
            <strong>{{ title }}</strong>
            <span class="erag-bulma-panel__note">selected</span>
        </div>

        <fieldset
            v-if="hasColor"
            class="erag-bulma-panel__field"
            :disabled="disabled"
        >
            <legend>Color</legend>
            <div class="erag-bulma-panel__swatches">
                <button
                    v-for="option in BULMA_COLORS"
                    :key="option"
                    type="button"
                    class="erag-bulma-panel__swatch"
                    :class="`erag-bulma-panel__swatch--${option}`"
                    :aria-pressed="color === option"
                    :data-erag-bulma-color="option"
                    @mousedown.prevent
                    @click="set('color', option)"
                >
                    {{ COLOR_LABELS[option] }}
                </button>
            </div>
        </fieldset>

        <fieldset
            v-if="hasSize && (node.type === 'message' || node.type === 'button')"
            class="erag-bulma-panel__field"
            :disabled="disabled"
        >
            <legend>Size</legend>
            <div class="erag-bulma-panel__segments">
                <button
                    v-for="option in BULMA_SIZES"
                    :key="option"
                    type="button"
                    :aria-pressed="node.size === option"
                    :data-erag-bulma-size="option"
                    @mousedown.prevent
                    @click="set('size', option)"
                >
                    {{ SIZE_LABELS[option] }}
                </button>
            </div>
        </fieldset>

        <template v-if="node.type === 'notification' || node.type === 'button'">
            <label class="erag-bulma-panel__switch">
                <span>Light shade</span>
                <input
                    type="checkbox"
                    :checked="node.light"
                    :disabled="disabled"
                    data-erag-bulma-setting="light"
                    @change="set('light', ($event.target as HTMLInputElement).checked)"
                />
            </label>
        </template>
        <template v-if="node.type === 'button'">
            <label class="erag-bulma-panel__switch">
                <span>Outlined</span>
                <input
                    type="checkbox"
                    :checked="node.outlined"
                    :disabled="disabled"
                    data-erag-bulma-setting="outlined"
                    @change="set('outlined', ($event.target as HTMLInputElement).checked)"
                />
            </label>
            <label class="erag-bulma-panel__switch">
                <span>Rounded</span>
                <input
                    type="checkbox"
                    :checked="node.rounded"
                    :disabled="disabled"
                    data-erag-bulma-setting="rounded"
                    @change="set('rounded', ($event.target as HTMLInputElement).checked)"
                />
            </label>
            <button
                type="button"
                class="erag-bulma-panel__action"
                :disabled="disabled"
                data-erag-bulma-action="editAddress"
                @mousedown.prevent
                @click="emit('editAddress')"
            >
                Edit address
            </button>
        </template>
        <template v-if="node.type === 'notification' || node.type === 'message'">
            <label class="erag-bulma-panel__switch">
                <span>Close button</span>
                <input
                    type="checkbox"
                    :checked="node.close"
                    :disabled="disabled"
                    data-erag-bulma-setting="close"
                    @change="set('close', ($event.target as HTMLInputElement).checked)"
                />
            </label>
        </template>

        <template v-if="node.type === 'tags'">
            <fieldset
                class="erag-bulma-panel__field"
                :disabled="disabled"
            >
                <legend>Size</legend>
                <div class="erag-bulma-panel__segments">
                    <button
                        v-for="option in TAG_SIZES"
                        :key="option"
                        type="button"
                        :aria-pressed="node.size === option"
                        :data-erag-bulma-size="option"
                        @mousedown.prevent
                        @click="set('size', option)"
                    >
                        {{ SIZE_LABELS[option] }}
                    </button>
                </div>
            </fieldset>
            <div
                v-for="(item, index) in node.items"
                :key="index"
                class="erag-bulma-panel__row"
                :data-erag-bulma-tag="index"
            >
                <span class="erag-bulma-panel__row-name">{{ item.text }}</span>
                <select
                    :value="item.color"
                    :disabled="disabled"
                    :aria-label="`Color of ${item.text}`"
                    data-erag-bulma-setting="tagColor"
                    @change="
                        setTag(index, {
                            color: ($event.target as HTMLSelectElement).value as BulmaColor,
                        })
                    "
                >
                    <option
                        v-for="option in BULMA_COLORS"
                        :key="option"
                        :value="option"
                    >
                        {{ COLOR_LABELS[option] }}
                    </option>
                </select>
                <label
                    ><input
                        type="checkbox"
                        :checked="item.light"
                        :disabled="disabled"
                        data-erag-bulma-setting="tagLight"
                        @change="
                            setTag(index, { light: ($event.target as HTMLInputElement).checked })
                        "
                    />Light</label
                >
                <label
                    ><input
                        type="checkbox"
                        :checked="item.rounded"
                        :disabled="disabled"
                        data-erag-bulma-setting="tagRounded"
                        @change="
                            setTag(index, { rounded: ($event.target as HTMLInputElement).checked })
                        "
                    />Rounded</label
                >
                <button
                    type="button"
                    :disabled="disabled || node.items.length <= 1"
                    :aria-label="`Remove ${item.text}`"
                    data-erag-bulma-action="removeTag"
                    @mousedown.prevent
                    @click="emit('change', { kind: 'removeTag', index })"
                >
                    x
                </button>
            </div>
            <button
                type="button"
                class="erag-bulma-panel__action"
                :disabled="disabled || node.items.length >= MAX_TAGS"
                data-erag-bulma-action="addTag"
                @mousedown.prevent
                @click="emit('change', { kind: 'addTag' })"
            >
                Add tag
            </button>
        </template>

        <template v-if="node.type === 'columns'">
            <label class="erag-bulma-panel__select">
                <span>Gap</span>
                <select
                    :value="node.gap === undefined ? '' : String(node.gap)"
                    :disabled="disabled"
                    data-erag-bulma-setting="gap"
                    @change="setGap(($event.target as HTMLSelectElement).value)"
                >
                    <option value="">Bulma default</option>
                    <option
                        v-for="step in GAPS"
                        :key="step"
                        :value="String(step)"
                    >
                        {{ step }}
                    </option>
                </select>
            </label>
            <label class="erag-bulma-panel__switch">
                <span>Centered vertically</span>
                <input
                    type="checkbox"
                    :checked="node.vcentered"
                    :disabled="disabled"
                    data-erag-bulma-setting="vcentered"
                    @change="set('vcentered', ($event.target as HTMLInputElement).checked)"
                />
            </label>
            <label class="erag-bulma-panel__switch">
                <span>Centered</span>
                <input
                    type="checkbox"
                    :checked="node.centered"
                    :disabled="disabled"
                    data-erag-bulma-setting="centered"
                    @change="set('centered', ($event.target as HTMLInputElement).checked)"
                />
            </label>
            <fieldset
                class="erag-bulma-panel__field"
                :disabled="disabled"
            >
                <legend>Side by side from</legend>
                <div class="erag-bulma-panel__segments">
                    <button
                        v-for="option in COLUMNS_FROM"
                        :key="option"
                        type="button"
                        :aria-pressed="node.from === option"
                        :data-erag-bulma-from="option"
                        @mousedown.prevent
                        @click="set('from', option)"
                    >
                        {{ option }}
                    </button>
                </div>
            </fieldset>
            <label
                v-for="(column, index) in node.columns"
                :key="index"
                class="erag-bulma-panel__select"
            >
                <span>Column {{ index + 1 }}</span>
                <select
                    :value="column.size ?? ''"
                    :disabled="disabled"
                    data-erag-bulma-setting="columnSize"
                    @change="setColumnSize(index, ($event.target as HTMLSelectElement).value)"
                >
                    <option value="">Shared</option>
                    <option
                        v-for="size in COLUMN_SIZES"
                        :key="size"
                        :value="size"
                    >
                        {{ size }}
                    </option>
                </select>
            </label>
            <div class="erag-bulma-panel__actions">
                <button
                    type="button"
                    class="erag-bulma-panel__action"
                    :disabled="disabled || node.columns.length >= MAX_COLUMNS"
                    data-erag-bulma-action="addColumn"
                    @mousedown.prevent
                    @click="emit('change', { kind: 'addColumn' })"
                >
                    Add column
                </button>
                <button
                    type="button"
                    class="erag-bulma-panel__action"
                    :disabled="disabled || node.columns.length <= 1"
                    data-erag-bulma-action="removeColumn"
                    @mousedown.prevent
                    @click="emit('change', { kind: 'removeColumn' })"
                >
                    Remove last column
                </button>
            </div>
        </template>

        <template v-if="node.type === 'card'">
            <div class="erag-bulma-panel__actions">
                <button
                    v-if="!hasImage"
                    type="button"
                    class="erag-bulma-panel__action"
                    :disabled="disabled"
                    data-erag-bulma-action="addImage"
                    @mousedown.prevent
                    @click="emit('addImage')"
                >
                    Add image
                </button>
                <button
                    v-else
                    type="button"
                    class="erag-bulma-panel__action"
                    :disabled="disabled"
                    data-erag-bulma-action="removeImage"
                    @mousedown.prevent
                    @click="emit('change', { kind: 'removeImage' })"
                >
                    Remove image
                </button>
                <button
                    type="button"
                    class="erag-bulma-panel__action"
                    :disabled="disabled || footerCount >= MAX_CARD_FOOTER_LINKS"
                    data-erag-bulma-action="addFooterLink"
                    @mousedown.prevent
                    @click="emit('change', { kind: 'addFooterLink' })"
                >
                    Add footer link
                </button>
                <button
                    type="button"
                    class="erag-bulma-panel__action"
                    :disabled="disabled || footerCount === 0"
                    data-erag-bulma-action="removeFooterLink"
                    @mousedown.prevent
                    @click="emit('change', { kind: 'removeFooterLink' })"
                >
                    Remove last footer link
                </button>
            </div>
            <p class="erag-bulma-panel__hint">
                A footer link's address: put the caret in it and use Insert link.
            </p>
        </template>

        <button
            type="button"
            class="erag-bulma-panel__remove"
            :disabled="disabled"
            data-erag-bulma-action="remove"
            @mousedown.prevent
            @click="emit('remove')"
        >
            Remove part
        </button>
    </EditorDrawer>
</template>
