<script setup lang="ts">
import { reactive, shallowRef } from 'vue';
import { MAX_URL_LENGTH, overLimitMessage } from '../../constants/docLimits';
import type { MediaValue } from '../../types';
import { isSafeUrl } from '../../utils/url';
import BaseDialog from './BaseDialog.vue';
const props = defineProps<{ allowRelative: boolean }>();
const emit = defineEmits<{ close: []; save: [value: MediaValue] }>();
const form = reactive<MediaValue>({
    type: 'video',
    src: '',
    width: '640',
    height: '360',
    poster: '',
});
const error = shallowRef('');
/**
 * What is wrong with an address of the dialog, or nothing. The dialog offers only what
 * the document keeps: an https or a relative address, not over the document's limit.
 * An http address plays in the editor and is left out of the document.
 */
function addressError(field: string, value: string): string {
    if (!isSafeUrl(value, { allowRelative: props.allowRelative }))
        return `${field}: enter a safe media address.`;
    if (/^http:\/\//i.test(value))
        return `${field}: enter an HTTPS or a relative address. An http address is not kept in the document.`;
    if (value.length > MAX_URL_LENGTH) return overLimitMessage(field, MAX_URL_LENGTH);
    return '';
}
function save(): void {
    error.value =
        addressError('Source URL', form.src) ||
        (form.type === 'video' && form.poster ? addressError('Poster image', form.poster) : '');
    if (error.value) return;
    emit('save', { ...form });
}
</script>
<template>
    <BaseDialog
        title="Insert media"
        @close="emit('close')"
        ><div class="erag-dialog__form">
            <label class="erag-field"
                ><span class="erag-field__label">Media type</span
                ><select
                    v-model="form.type"
                    class="erag-field__input"
                >
                    <option value="video">Video</option>
                    <option value="audio">Audio</option>
                </select></label
            ><label class="erag-field"
                ><span class="erag-field__label">Source URL</span
                ><input
                    v-model.trim="form.src"
                    class="erag-field__input"
                    required
            /></label>
            <div
                v-if="form.type !== 'audio'"
                class="erag-field__row"
            >
                <label class="erag-field"
                    ><span class="erag-field__label">Width</span
                    ><input
                        v-model="form.width"
                        class="erag-field__input"
                        type="number" /></label
                ><label class="erag-field"
                    ><span class="erag-field__label">Height</span
                    ><input
                        v-model="form.height"
                        class="erag-field__input"
                        type="number"
                /></label>
            </div>
            <label
                v-if="form.type === 'video'"
                class="erag-field"
                ><span class="erag-field__label">Poster image</span
                ><input
                    v-model.trim="form.poster"
                    class="erag-field__input"
            /></label>
            <p
                v-if="error"
                class="erag-field__error"
            >
                {{ error }}
            </p>
        </div>
        <template #footer
            ><button
                type="button"
                class="erag-button"
                @click="emit('close')"
            >
                Cancel</button
            ><button
                type="button"
                class="erag-button erag-button--primary"
                @click="save"
            >
                Save
            </button></template
        ></BaseDialog
    >
</template>
