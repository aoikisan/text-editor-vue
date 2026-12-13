// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, defineComponent, h, nextTick, shallowRef, type App } from 'vue';
import Editor from '../src/components/Editor.vue';
import EditorContent from '../src/components/EditorContent.vue';
import { useEditorCore, type EditorCore } from '../src/composables/useEditorCore';
import type { EditorEmits } from '../src/types';

// The editing core runs under a frame other than the classic one. The frame here draws
// the content and nothing else: no menubar, toolbar, status bar, dialogs or shell, as
// the inline layout of the frontend plan will.

class NoResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
}
globalThis.ResizeObserver ??= NoResizeObserver as unknown as typeof ResizeObserver;

const apps: App[] = [];

afterEach(() => {
    while (apps.length) apps.pop()?.unmount();
    document.body.innerHTML = '';
});

interface Mounted {
    core: EditorCore;
    emitted: Array<[string, unknown]>;
    content: HTMLElement;
    setModel(value: string): void;
}

async function mountBareFrame(html: string): Promise<Mounted> {
    const emitted: Array<[string, unknown]> = [];
    const model = shallowRef(html);
    let core: EditorCore | null = null;
    const BareFrame = defineComponent({
        setup() {
            const props = { modelValue: model.value, disabled: false, readonly: false };
            const reactiveProps = new Proxy(props, {
                get: (target, key) =>
                    key === 'modelValue' ? model.value : Reflect.get(target, key),
            });
            const emit = ((event: string, value: unknown) => {
                emitted.push([event, value]);
            }) as EditorEmits;
            const instance = useEditorCore(reactiveProps, emit, {
                shell: shallowRef(null),
                contentWrap: shallowRef(null),
            });
            core = instance;
            return () =>
                h(EditorContent, {
                    id: undefined,
                    html: instance.editor.html.value,
                    disabled: false,
                    readonly: instance.locked.value,
                    placeholder: '',
                    spellcheck: false,
                    direction: 'ltr',
                    contentClass: '',
                    contentStyle: '',
                    label: 'Bare',
                    onReady: instance.ready,
                    onInput: instance.handleInput,
                    onBlur: instance.handleBlur,
                });
        },
    });
    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp(BareFrame);
    app.mount(host);
    apps.push(app);
    await nextTick();
    const content = host.querySelector<HTMLElement>('[role="textbox"]');
    if (!content || !core) throw new Error('the bare frame did not render its content');
    return {
        core,
        emitted,
        content,
        setModel: (value) => {
            model.value = value;
        },
    };
}

describe('the editing core under a frame of its own', () => {
    it('connects to the content the frame draws', async () => {
        const { core, content } = await mountBareFrame('<p>Hello</p>');
        expect(core.editor.root.value).toBe(content);
        expect(core.editorInstance.getHtml()).toBe('<p>Hello</p>');
    });

    it('publishes typed text as the model value', async () => {
        const { content, emitted } = await mountBareFrame('<p>Hello</p>');
        content.innerHTML = '<p>Hello world</p>';
        content.dispatchEvent(new InputEvent('input', { bubbles: true }));
        expect(emitted).toContainEqual(['update:modelValue', '<p>Hello world</p>']);
    });

    it('takes a new model value into the content', async () => {
        const { content, setModel } = await mountBareFrame('<p>One</p>');
        setModel('<p>Two</p>');
        await nextTick();
        expect(content.innerHTML).toBe('<p>Two</p>');
    });

    it('sets content through the instance and reports the change', async () => {
        const { core, content, emitted } = await mountBareFrame('<p>Old</p>');
        core.editorInstance.setHtml('<p>New</p>');
        expect(content.innerHTML).toBe('<p>New</p>');
        expect(emitted).toContainEqual(['update:modelValue', '<p>New</p>']);
    });

    it('opens a dialog by name, though this frame draws none', async () => {
        const { core } = await mountBareFrame('<p>Text</p>');
        core.openDialog('link');
        expect(core.dialog.value).toBe('link');
        core.closeDialog();
        expect(core.dialog.value).toBeNull();
    });
});

describe('the classic frame', () => {
    it('exposes the same instance methods as before the split', async () => {
        const host = document.createElement('div');
        document.body.append(host);
        const instance = shallowRef<Record<string, unknown> | null>(null);
        const app = createApp({
            render: () =>
                h(Editor, {
                    modelValue: '<p>Kept</p>',
                    ref: (value: unknown) => {
                        instance.value = value as Record<string, unknown> | null;
                    },
                }),
        });
        app.mount(host);
        apps.push(app);
        await nextTick();
        const exposed = instance.value;
        if (!exposed) throw new Error('the classic frame exposed nothing');
        for (const name of ['focus', 'getHtml', 'setHtml', 'insertHtml', 'undo', 'redo']) {
            expect(typeof exposed[name], name).toBe('function');
        }
        expect((exposed.getHtml as () => string)()).toBe('<p>Kept</p>');
    });
});
