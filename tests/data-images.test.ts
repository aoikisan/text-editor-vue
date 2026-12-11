// @vitest-environment jsdom
import { computed, createApp, ref } from 'vue';
import { describe, expect, it } from 'vitest';
import { useInlineImageUpload } from '../src/composables/useInlineImageUpload';
import { defaultEditorConfig } from '../src/config/defaultConfig';
import { createDocSchema, docSchema, docToHtml, htmlToDoc } from '../src/doc';
import type { ResolvedEditorInit } from '../src/types';

/** A data image: the smallest PNG, as an address. */
const DATA_IMAGE =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII';
const REFUSAL = 'A data image is not allowed here. Enter the address of an image file.';

function docWith(src: string): unknown {
    return { version: 3, content: [{ type: 'paragraph', content: [{ type: 'image', src }] }] };
}

function refusedPaths(value: unknown, schema = docSchema): string[] {
    const result = schema.safeParse(value);
    if (result.success) throw new Error(`the schema passed ${JSON.stringify(value).slice(0, 120)}`);
    return result.error.issues.map((issue) => issue.path.join('.'));
}

/** The image panel of an editor with the given setting, opened and ready for an address. */
async function panelWith(allowDataImages: boolean | undefined) {
    document.body.innerHTML = '<div contenteditable="true"><p>a</p></div><div id="app"></div>';
    const root = ref(document.body.firstElementChild as HTMLElement);
    const settings: ResolvedEditorInit =
        allowDataImages === undefined
            ? defaultEditorConfig
            : { ...defaultEditorConfig, allowDataImages };
    let panel: ReturnType<typeof useInlineImageUpload> | null = null;
    const app = createApp({
        setup() {
            panel = useInlineImageUpload(
                root,
                computed(() => settings),
                computed(() => false),
                () => undefined,
            );
            return () => null;
        },
    });
    app.mount('#app');
    if (!panel) throw new Error('the panel was not made');
    const made: ReturnType<typeof useInlineImageUpload> = panel;
    await made.open();
    if (!made.isOpen.value) throw new Error('the panel did not open');
    return { panel: made, root: root.value };
}

describe('the default: data images are allowed, as in 1.5.0', () => {
    it('the schema passes a document with a data image', () => {
        expect(docSchema.safeParse(docWith(DATA_IMAGE)).success).toBe(true);
        expect(createDocSchema({}).safeParse(docWith(DATA_IMAGE)).success).toBe(true);
    });

    it('htmlToDoc keeps a data image, and docToHtml writes it', () => {
        const doc = htmlToDoc(`<p><img src="${DATA_IMAGE}"></p>`);
        expect(doc).toEqual(docWith(DATA_IMAGE));
        expect(docToHtml(doc)).toContain(DATA_IMAGE);
    });

    it('the editor setting is on', () => {
        expect(defaultEditorConfig.allowDataImages).toBe(true);
    });

    it('the image panel does not refuse a data image', async () => {
        const { panel } = await panelWith(undefined);
        await panel.insertUrl(DATA_IMAGE);
        expect(panel.message.value).not.toBe(REFUSAL);
    });
});

describe('with allowDataImages off', () => {
    const off = { allowDataImages: false };

    it('the schema refuses a document with a data image, and passes an ordinary address', () => {
        expect(refusedPaths(docWith(DATA_IMAGE), createDocSchema(off))).toEqual([
            'content.0.content.0.src',
        ]);
        for (const src of ['https://example.com/a.png', '/media/a.png'])
            expect(createDocSchema(off).safeParse(docWith(src)).success).toBe(true);
    });

    it('docToHtml throws on a document with a data image', () => {
        expect(() => docToHtml(docWith(DATA_IMAGE), off)).toThrow();
    });

    it('htmlToDoc leaves a data image out, and keeps an ordinary one', () => {
        const doc = htmlToDoc(`<p>a<img src="${DATA_IMAGE}"><img src="/media/a.png"></p>`, off);
        expect(doc.content).toEqual([
            {
                type: 'paragraph',
                content: [
                    { type: 'text', text: 'a' },
                    { type: 'image', src: '/media/a.png' },
                ],
            },
        ]);
    });

    it('htmlToDoc allows them again on the next call that does not turn them off', () => {
        htmlToDoc(`<p><img src="${DATA_IMAGE}"></p>`, off);
        expect(htmlToDoc(`<p><img src="${DATA_IMAGE}"></p>`)).toEqual(docWith(DATA_IMAGE));
    });

    it('the image panel refuses a data image with a message, and inserts nothing', async () => {
        const { panel, root } = await panelWith(false);
        await panel.insertUrl(DATA_IMAGE);
        expect(panel.message.value).toBe(REFUSAL);
        expect(root.querySelector('img')).toBeNull();
        expect(panel.isOpen.value).toBe(true);
    });

    it('the image panel does not refuse an ordinary address', async () => {
        const { panel } = await panelWith(false);
        await panel.insertUrl('https://example.com/a.png');
        expect(panel.message.value).not.toBe(REFUSAL);
        expect(panel.message.value).not.toBe('Enter a safe image URL.');
    });
});
