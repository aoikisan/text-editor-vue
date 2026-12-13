<script setup lang="ts">
import { reactive, shallowRef } from 'vue';
import { MAX_TEXT_LENGTH, MAX_URL_LENGTH, overLimitMessage } from '../../constants/docLimits';
import type { LinkValue } from '../../types';
import { isSafeUrl, withScheme } from '../../utils/url';
import BaseDialog from './BaseDialog.vue';
const props = defineProps<{
    initial: LinkValue;
    allowRelative: boolean;
    canUnlink: boolean;
    /** The link or the text it is made on: the dialog opens as a popin at it. */
    anchor?: HTMLElement | null;
}>();
const emit = defineEmits<{ close: []; save: [value: LinkValue]; unlink: [] }>();
const form = reactive<LinkValue>({ ...props.initial });
const error = shallowRef('');
function save(): void {
    const url = withScheme(form.url);
    if (!isSafeUrl(url, { allowRelative: props.allowRelative })) {
        error.value = 'Enter a safe HTTP, email, telephone, anchor, or allowed relative URL.';
        return;
    }
    if (url.length > MAX_URL_LENGTH) {
        error.value = overLimitMessage('The URL', MAX_URL_LENGTH);
        return;
    }
    if (form.text.length > MAX_TEXT_LENGTH) {
        error.value = overLimitMessage('The text to display', MAX_TEXT_LENGTH);
        return;
    }
    emit('save', { ...form, url });
}
</script>
<template>
    <BaseDialog
        title="Insert/edit link"
        :anchor="anchor ?? null"
        @close="emit('close')"
        ><form
            class="erag-dialog__form"
            @submit.prevent="save"
        >
            <label class="erag-field"
                ><span class="erag-field__label">URL</span
                ><input
                    v-model.trim="form.url"
                    class="erag-field__input"
                    required
                    inputmode="url" /></label
            ><label class="erag-field"
                ><span class="erag-field__label">Text to display</span
                ><input
                    v-model="form.text"
                    class="erag-field__input" /></label
            ><label class="erag-field"
                ><span class="erag-field__label">Title</span
                ><input
                    v-model="form.title"
                    class="erag-field__input" /></label
            ><label class="erag-field"
                ><span class="erag-field__label">Open link in</span
                ><select
                    v-model="form.target"
                    class="erag-field__input"
                >
                    <option value="_self">Current window</option>
                    <option value="_blank">New window</option>
                </select></label
            >
            <p
                v-if="error"
                class="erag-field__error"
                role="alert"
            >
                {{ error }}
            </p>
        </form>
        <template #footer
            ><button
                v-if="canUnlink"
                type="button"
                class="erag-button erag-button--danger"
                @click="emit('unlink')"
            >
                Unlink</button
            ><span class="erag-dialog__spacer" /><button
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
