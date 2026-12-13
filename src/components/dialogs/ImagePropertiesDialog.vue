<script setup lang="ts">
import { reactive, shallowRef } from 'vue';
import type { ImagePropertiesValue } from '../../types';
import BaseDialog from './BaseDialog.vue';

const props = defineProps<{
    initial: ImagePropertiesValue;
    /** The image: the dialog opens as a popin at it. */
    anchor?: HTMLElement | null;
}>();
const emit = defineEmits<{ close: []; save: [values: ImagePropertiesValue] }>();
const form = reactive<ImagePropertiesValue>({ ...props.initial });
const error = shallowRef('');

/** A size is whole pixels, or empty for none. */
function isSize(value: string): boolean {
    return value === '' || /^[1-9][0-9]{0,4}$/.test(value);
}

function save(): void {
    const values = { alt: form.alt, width: form.width.trim(), height: form.height.trim() };
    if (!isSize(values.width) || !isSize(values.height)) {
        error.value = 'Enter the width and height as whole pixels, or leave them empty.';
        return;
    }
    emit('save', values);
}
</script>

<template>
    <BaseDialog
        title="Image"
        :anchor="anchor ?? null"
        @close="emit('close')"
    >
        <form
            class="erag-dialog__form"
            @submit.prevent="save"
        >
            <label class="erag-field">
                <span class="erag-field__label">Alternative text</span>
                <input
                    v-model="form.alt"
                    class="erag-field__input"
                />
            </label>
            <label class="erag-field">
                <span class="erag-field__label">Width (px)</span>
                <input
                    v-model="form.width"
                    class="erag-field__input"
                    inputmode="numeric"
                />
            </label>
            <label class="erag-field">
                <span class="erag-field__label">Height (px)</span>
                <input
                    v-model="form.height"
                    class="erag-field__input"
                    inputmode="numeric"
                />
            </label>
            <p
                v-if="error"
                class="erag-field__error"
                role="alert"
            >
                {{ error }}
            </p>
        </form>
        <template #footer>
            <button
                type="button"
                class="erag-button"
                @click="emit('close')"
            >
                Cancel
            </button>
            <button
                type="button"
                class="erag-button erag-button--primary"
                @click="save"
            >
                Apply
            </button>
        </template>
    </BaseDialog>
</template>
