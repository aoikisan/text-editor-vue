// @vitest-environment jsdom
import { computed, createApp, h, nextTick, ref } from 'vue';
import { describe, expect, it } from 'vitest';
import InlineImageUpload from '../src/components/images/InlineImageUpload.vue';
import { useInlineImageUpload } from '../src/composables/useInlineImageUpload';
import { defaultEditorConfig } from '../src/config/defaultConfig';
import { MAX_URL_LENGTH, overLimitMessage } from '../src/constants/docLimits';
import type { EditorInit, ImagePick, ImagePicker } from '../src/types';
import { normalizeEditorConfig } from '../src/utils/config';

const DATA_IMAGE =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII';
const STORED = '/media/image/a/2026_12/hill.webp';

type Panel = ReturnType<typeof useInlineImageUpload>;

/** The image panel of an editor with these options, opened in a paragraph. */
async function panelWith(init: EditorInit) {
    document.body.innerHTML = '<div contenteditable="true"><p>a</p></div><div id="app"></div>';
    const root = ref(document.body.firstElementChild as HTMLElement);
    const settings = normalizeEditorConfig(init);
    let made: Panel | null = null;
    let changes = 0;
    const app = createApp({
        setup() {
            made = useInlineImageUpload(
                root,
                computed(() => settings),
                computed(() => false),
                () => (changes += 1),
            );
            return () => null;
        },
    });
    app.mount('#app');
    if (!made) throw new Error('the panel was not made');
    const panel: Panel = made;
    // The caret is at the end of the paragraph's text, so the panel opens there.
    const words = root.value.querySelector('p')?.firstChild;
    if (!words) throw new Error('the paragraph has no text');
    const caret = document.createRange();
    caret.setStart(words, 1);
    caret.collapse(true);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(caret);
    await panel.open();
    if (!root.value.querySelector('p > .erag-inline-image-upload-anchor'))
        throw new Error(`the panel is not in the paragraph: ${root.value.innerHTML}`);
    if (!panel.isOpen.value) throw new Error('the panel did not open');
    return { panel, root: root.value, changes: () => changes };
}

/** The one image of the content; it throws when there is none or more than one. */
function onlyImage(root: HTMLElement): HTMLImageElement {
    const images = root.querySelectorAll('img');
    if (images.length !== 1) throw new Error(`${images.length} images in ${root.innerHTML}`);
    return images[0] as HTMLImageElement;
}

/** A picker that counts its calls and answers when `answer` is called. */
function heldPicker() {
    let calls = 0;
    const waiting: ((value: ImagePick | null) => void)[] = [];
    const picker: ImagePicker = () => {
        calls += 1;
        return new Promise((resolve) => waiting.push(resolve));
    };
    return {
        picker,
        calls: () => calls,
        answer(value: ImagePick | null) {
            const next = waiting.shift();
            if (!next) throw new Error('the picker was not waiting');
            next(value);
        },
    };
}

describe('the option', () => {
    it('is not set by default', () => {
        expect(defaultEditorConfig.imagePicker).toBeUndefined();
        expect(normalizeEditorConfig({}).imagePicker).toBeUndefined();
    });

    it('is kept as given, under either name', () => {
        const picker: ImagePicker = () => Promise.resolve(null);
        expect(normalizeEditorConfig({ imagePicker: picker }).imagePicker).toBe(picker);
        const resolved = normalizeEditorConfig({ image_picker: picker });
        expect(resolved.imagePicker).toBe(picker);
        expect('image_picker' in resolved).toBe(false);
    });
});

describe('asking the host for a picture', () => {
    it('does nothing when no picker was given', async () => {
        const { panel, root } = await panelWith({});
        await panel.pickImage();
        expect(panel.isOpen.value).toBe(true);
        expect(panel.message.value).toBe('');
        expect(root.querySelectorAll('img')).toHaveLength(0);
    });

    it('inserts the picture the host answers with, where the panel was, and closes', async () => {
        let calls = 0;
        const { panel, root, changes } = await panelWith({
            imagePicker: () => {
                calls += 1;
                return Promise.resolve({ src: STORED, alt: 'A hill', width: 640, height: 480 });
            },
        });
        await panel.pickImage();
        expect(calls).toBe(1);
        const image = onlyImage(root);
        expect(image.getAttribute('src')).toBe(STORED);
        expect(image.getAttribute('alt')).toBe('A hill');
        expect(image.getAttribute('width')).toBe('640');
        expect(image.getAttribute('height')).toBe('480');
        expect(root.innerHTML).toBe(
            `<p>a<img src="${STORED}" alt="A hill" width="640" height="480"></p>`,
        );
        expect(panel.isOpen.value).toBe(false);
        expect(root.querySelector('.erag-inline-image-upload-anchor')).toBeNull();
        expect(changes()).toBe(1);
    });

    it('with an address only, writes an empty alt and the default width', async () => {
        const { panel, root } = await panelWith({
            imagePicker: () => Promise.resolve({ src: STORED }),
        });
        await panel.pickImage();
        const image = onlyImage(root);
        expect(image.getAttribute('alt')).toBe('');
        expect(image.getAttribute('width')).toBe(String(defaultEditorConfig.imageDefaultWidth));
        expect(image.hasAttribute('height')).toBe(false);
    });

    for (const [width, height] of [
        [Number.NaN, -5],
        [-5, Number.NaN],
        [Number.POSITIVE_INFINITY, 0],
        [0, Number.POSITIVE_INFINITY],
        ['640', '480'],
    ]) {
        it(`takes the width ${String(width)} and height ${String(height)} as not given`, async () => {
            const { panel, root } = await panelWith({
                imagePicker: () => Promise.resolve({ src: STORED, width, height } as ImagePick),
            });
            await panel.pickImage();
            const image = onlyImage(root);
            expect(image.getAttribute('width')).toBe(String(defaultEditorConfig.imageDefaultWidth));
            expect(image.hasAttribute('height')).toBe(false);
        });
    }

    it('rounds a size that is not a whole number', async () => {
        const { panel, root } = await panelWith({
            imagePicker: () => Promise.resolve({ src: STORED, width: 640.4, height: 479.6 }),
        });
        await panel.pickImage();
        const image = onlyImage(root);
        expect(image.getAttribute('width')).toBe('640');
        expect(image.getAttribute('height')).toBe('480');
    });

    for (const nothing of [null, undefined]) {
        it(`stays open, with no message, when the host answers ${String(nothing)}`, async () => {
            const { panel, root, changes } = await panelWith({
                imagePicker: () => Promise.resolve(nothing),
            });
            await panel.pickImage();
            expect(panel.isOpen.value).toBe(true);
            expect(panel.picking.value).toBe(false);
            expect(panel.message.value).toBe('');
            expect(root.querySelectorAll('img')).toHaveLength(0);
            expect(changes()).toBe(0);
        });
    }

    it('can still take a typed address after the host answered with nothing', async () => {
        const { panel, root } = await panelWith({ imagePicker: () => Promise.resolve(null) });
        await panel.pickImage();
        await panel.insertUrl('https://example.com/a.png');
        expect(onlyImage(root).getAttribute('src')).toBe('https://example.com/a.png');
    });
});

describe('the address the host answers with passes the rules of a typed one', () => {
    const cases: { name: string; init: EditorInit; src: unknown; message: string }[] = [
        {
            name: 'a data image with allowDataImages off',
            init: { allowDataImages: false },
            src: DATA_IMAGE,
            message: 'A data image is not allowed here. Enter the address of an image file.',
        },
        {
            name: 'a path with relativeUrls off',
            init: { relativeUrls: false },
            src: STORED,
            message: 'Enter a safe image URL.',
        },
        {
            name: 'a script address',
            init: {},
            src: 'javascript:alert(1)',
            message: 'Enter a safe image URL.',
        },
        {
            name: 'an address over the length limit',
            init: {},
            src: `https://example.com/${'a'.repeat(MAX_URL_LENGTH)}`,
            message: overLimitMessage('The image URL', MAX_URL_LENGTH),
        },
        { name: 'no address', init: {}, src: '', message: 'Enter a safe image URL.' },
        {
            name: 'an address that is not text',
            init: {},
            src: 42,
            message: 'Enter a safe image URL.',
        },
    ];
    for (const { name, init, src, message } of cases) {
        it(`${name} inserts nothing and shows the panel's message`, async () => {
            const { panel, root, changes } = await panelWith({
                ...init,
                imagePicker: () => Promise.resolve({ src } as ImagePick),
            });
            await panel.pickImage();
            expect(panel.message.value).toBe(message);
            expect(panel.isOpen.value).toBe(true);
            expect(panel.picking.value).toBe(false);
            expect(root.querySelectorAll('img')).toHaveLength(0);
            expect(changes()).toBe(0);
        });
    }

    it('the same path passes with relativeUrls on, which is the default', async () => {
        const { panel, root } = await panelWith({
            imagePicker: () => Promise.resolve({ src: `  ${STORED}  ` }),
        });
        await panel.pickImage();
        expect(onlyImage(root).getAttribute('src')).toBe(STORED);
    });
});

describe('when the host fails or is slow', () => {
    it('shows the message of a rejection and inserts nothing', async () => {
        const { panel, root } = await panelWith({
            imagePicker: () => Promise.reject(new Error('The picture store is not answering.')),
        });
        await panel.pickImage();
        expect(panel.message.value).toBe('The picture store is not answering.');
        expect(panel.isOpen.value).toBe(true);
        expect(panel.picking.value).toBe(false);
        expect(root.querySelectorAll('img')).toHaveLength(0);
    });

    it('shows a message of its own when the picker throws something without one', async () => {
        const { panel } = await panelWith({
            imagePicker: () => {
                throw 'no';
            },
        });
        await panel.pickImage();
        expect(panel.message.value).toBe('The picture could not be chosen.');
        expect(panel.picking.value).toBe(false);
    });

    it('calls the host once while an ask is unanswered', async () => {
        const held = heldPicker();
        const { panel, root } = await panelWith({ imagePicker: held.picker });
        const first = panel.pickImage();
        expect(panel.picking.value).toBe(true);
        await panel.pickImage();
        expect(held.calls()).toBe(1);
        held.answer({ src: STORED });
        await first;
        expect(onlyImage(root).getAttribute('src')).toBe(STORED);
        expect(panel.picking.value).toBe(false);
    });

    it('inserts nothing when the answer comes after the panel was closed', async () => {
        const held = heldPicker();
        const { panel, root, changes } = await panelWith({ imagePicker: held.picker });
        const first = panel.pickImage();
        await panel.close();
        expect(panel.picking.value).toBe(false);
        held.answer({ src: STORED });
        await first;
        expect(root.querySelectorAll('img')).toHaveLength(0);
        expect(panel.isOpen.value).toBe(false);
        expect(changes()).toBe(0);
    });

    it('an answer to an ask of a closed panel is not put into the panel opened next', async () => {
        const held = heldPicker();
        const { panel, root } = await panelWith({ imagePicker: held.picker });
        const first = panel.pickImage();
        await panel.close();
        await panel.open();
        held.answer({ src: STORED });
        await first;
        expect(root.querySelectorAll('img')).toHaveLength(0);
        expect(panel.isOpen.value).toBe(true);
        expect(panel.picking.value).toBe(false);
    });
});

describe('the choice in the image panel', () => {
    async function drawn(props: { picker: boolean; picking?: boolean }) {
        document.body.innerHTML = '<div id="app"></div>';
        let picks = 0;
        createApp({
            render: () =>
                h(InlineImageUpload, {
                    acceptedFormats: ['image/png'],
                    filePicker: true,
                    urlInput: true,
                    picker: props.picker,
                    picking: props.picking ?? false,
                    loading: false,
                    progress: 0,
                    error: '',
                    onPick: () => (picks += 1),
                }),
        }).mount('#app');
        await nextTick();
        const names = [...document.querySelectorAll('.erag-inline-image-upload__action')].map(
            (button) => button.getAttribute('aria-label'),
        );
        if (names.length === 0) throw new Error(`no action in ${document.body.innerHTML}`);
        const button = document.querySelector<HTMLButtonElement>(
            '.erag-inline-image-upload__action[aria-label="Choose a picture"]',
        );
        return { names, button, picks: () => picks };
    }

    it('is not drawn without a picker: the panel has the choices of 1.12.0', async () => {
        const { names, button } = await drawn({ picker: false });
        expect(names).toEqual(['Upload from device', 'Upload from URL', 'Cancel image upload']);
        expect(button).toBeNull();
    });

    it('is the third choice, a button with a name, and asks when pressed', async () => {
        const { names, button, picks } = await drawn({ picker: true });
        expect(names).toEqual([
            'Upload from device',
            'Upload from URL',
            'Choose a picture',
            'Cancel image upload',
        ]);
        if (!button) throw new Error('the choice was not drawn');
        expect(button.type).toBe('button');
        expect(button.title).toBe('Choose a picture');
        expect(button.disabled).toBe(false);
        button.click();
        expect(picks()).toBe(1);
    });

    it('while the host is asked, only Cancel can be pressed', async () => {
        await drawn({ picker: true, picking: true });
        const state = [...document.querySelectorAll<HTMLButtonElement>('button')].map(
            (button) => `${button.getAttribute('aria-label') ?? 'dropzone'}:${button.disabled}`,
        );
        expect(state).toEqual([
            'dropzone:true',
            'Upload from device:true',
            'Upload from URL:true',
            'Choose a picture:true',
            'Cancel image upload:false',
        ]);
    });
});
