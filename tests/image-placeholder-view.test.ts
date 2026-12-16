// @vitest-environment jsdom
import { computed, createApp, ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useInlineImageUpload } from '../src/composables/useInlineImageUpload';
import { normalizeEditorConfig } from '../src/utils/config';

type Panel = ReturnType<typeof useInlineImageUpload>;

interface Call {
    element: Element;
    /** Whether the element was in the content when it was asked into view. */
    inContent: boolean;
    /** Whether the panel had its place already, so its first placing came too early. */
    panelPlaced: boolean;
    options: unknown;
}

// jsdom has no scrollIntoView, so each test puts one in that records what it was asked.
let calls: Call[] | null = null;
let panel: Panel | null = null;
let content: HTMLElement | null = null;
const before = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');

beforeEach(() => {
    calls = [];
    Element.prototype.scrollIntoView = function scrollIntoView(
        this: Element,
        options?: boolean | ScrollIntoViewOptions,
    ): void {
        if (!calls) throw new Error('scrollIntoView was called outside a test');
        calls.push({
            element: this,
            inContent: Boolean(content?.contains(this)),
            panelPlaced: Boolean(panel?.isOpen.value),
            options,
        });
    };
});

afterEach(() => {
    calls = null;
    panel = null;
    content = null;
    if (before) Object.defineProperty(Element.prototype, 'scrollIntoView', before);
    else Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
});

function made(locked: boolean): Panel {
    document.body.innerHTML = '<div contenteditable="true"><p>a</p></div><div id="app"></div>';
    const root = ref(document.body.firstElementChild as HTMLElement);
    content = root.value;
    const settings = normalizeEditorConfig({});
    let result: Panel | null = null;
    createApp({
        setup() {
            result = useInlineImageUpload(
                root,
                computed(() => settings),
                computed(() => locked),
                () => {},
            );
            return () => null;
        },
    }).mount('#app');
    if (!result) throw new Error('the panel was not made');
    panel = result;
    return result;
}

function recorded(): Call[] {
    if (!calls) throw new Error('the record of calls was not started');
    return calls;
}

describe('the place of an inserted image is brought into view', () => {
    it('asks the placeholder into view once, in the content, before the panel is placed', async () => {
        const image = made(false);
        await image.open();
        const placeholder = content?.querySelector('.erag-inline-image-upload-anchor');
        if (!placeholder) throw new Error(`no placeholder in ${content?.innerHTML}`);
        expect(image.isOpen.value).toBe(true);
        expect(recorded()).toHaveLength(1);
        const [call] = recorded();
        expect(call.element).toBe(placeholder);
        expect(call.inContent).toBe(true);
        expect(call.panelPlaced).toBe(false);
    });

    it('moves no further than needed, on both axes', async () => {
        await made(false).open();
        expect(recorded()).toHaveLength(1);
        expect(recorded()[0].options).toEqual({ block: 'nearest', inline: 'nearest' });
    });

    it('asks again each time the panel is opened', async () => {
        const image = made(false);
        await image.open();
        await image.close();
        await image.open();
        expect(recorded()).toHaveLength(2);
        expect(recorded()[1].inContent).toBe(true);
    });

    it('asks nothing when the editor is locked', async () => {
        const image = made(true);
        await image.open();
        expect(image.isOpen.value).toBe(false);
        expect(recorded()).toHaveLength(0);
    });

    it('opens where the browser has no scrollIntoView', async () => {
        Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
        const image = made(false);
        await image.open();
        expect(image.isOpen.value).toBe(true);
    });
});
