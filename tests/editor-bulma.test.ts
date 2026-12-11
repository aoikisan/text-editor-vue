// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, nextTick, type App } from 'vue';
import Editor from '../src/components/Editor.vue';
import { BULMA_PARTS, htmlToDoc } from '../src/doc';
import { defaultPart, offeredParts, partHtml } from '../src/utils/bulmaParts';
import { sanitizeHtml } from '../src/utils/sanitizer';
import { DEFAULT_ALLOWED_ATTRIBUTES, DEFAULT_ALLOWED_TAGS } from '../src/constants/editorDefaults';

// The Bulma parts in the editor: the insert menu, the settings panel, the quick actions and
// the sanitizer's keeping of a part's structure. Each of these failed on main, where none of
// them exists.

class NoResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
}
globalThis.ResizeObserver ??= NoResizeObserver as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= function scrollIntoView(): void {};

const apps: App[] = [];

afterEach(() => {
    while (apps.length) apps.pop()?.unmount();
    document.body.innerHTML = '';
});

function must<T>(value: T | null | undefined, what: string): T {
    if (value === null || value === undefined) throw new Error(`not found: ${what}`);
    return value;
}

interface Mounted {
    host: HTMLElement;
    content: HTMLElement;
    published: string[];
}

async function mountEditor(
    html: string,
    init: Record<string, unknown>,
    extra = {},
): Promise<Mounted> {
    const host = document.createElement('div');
    document.body.append(host);
    const published: string[] = [];
    const app = createApp(Editor, {
        modelValue: html,
        init,
        'onUpdate:modelValue': (value: string) => published.push(value),
        ...extra,
    });
    app.mount(host);
    apps.push(app);
    await nextTick();
    const content = must(host.querySelector<HTMLElement>('[role="textbox"]'), 'the content');
    content.focus();
    return { host, content, published };
}

/** Puts the caret at the start of an element's text and tells the editor, as a click does. */
async function caretIn(content: HTMLElement, element: Element): Promise<void> {
    const range = document.createRange();
    const text = [...element.childNodes].find((node) => node.nodeType === Node.TEXT_NODE);
    if (text) range.setStart(text, 0);
    else range.setStart(element, 0);
    range.collapse(true);
    const selection = must(window.getSelection(), 'the selection');
    selection.removeAllRanges();
    selection.addRange(range);
    content.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    await nextTick();
}

function click(element: Element | null, what: string): void {
    const target = must(element, what) as HTMLElement;
    target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    target.click();
}

const SANITIZE = {
    allowedTags: DEFAULT_ALLOWED_TAGS,
    allowedAttributes: DEFAULT_ALLOWED_ATTRIBUTES,
    allowRelativeUrls: true,
};

describe('the sanitizer with bulmaParts', () => {
    const message =
        '<article class="message is-info"><div class="message-header"><p>Title</p>' +
        '<button class="delete" type="button" aria-label="Close" onclick="x()">kept?</button>' +
        '</div><div class="message-body"><p>Body</p></div></article>';

    it('keeps a message, its close button, and a card header and footer', () => {
        const card =
            '<div class="card"><header class="card-header"><p class="card-header-title">T</p></header>' +
            '<div class="card-content"><div class="content"><p>C</p></div></div>' +
            '<footer class="card-footer"><a class="card-footer-item" href="/a">A</a></footer></div>';
        const out = sanitizeHtml(message + card, { ...SANITIZE, bulmaParts: true });
        expect(out).toContain('<article class="message is-info">');
        expect(out).toContain(
            '<button class="delete" type="button" aria-label="Close" contenteditable="false"></button>',
        );
        expect(out).not.toContain('onclick');
        expect(out).toContain('<header class="card-header">');
        expect(out).toContain('<footer class="card-footer">');
    });

    it('drops the same tags without the option, as before', () => {
        const out = sanitizeHtml(message, SANITIZE);
        expect(out).not.toContain('<article');
        expect(out).not.toContain('<button');
    });

    it('keeps no button and no article that is not a part', () => {
        const out = sanitizeHtml(
            '<article><p>A</p></article><div class="box"><button class="delete">B</button></div>' +
                '<header><p>H</p></header>',
            { ...SANITIZE, bulmaParts: true },
        );
        expect(out).not.toContain('<article');
        expect(out).not.toContain('<button');
        expect(out).not.toContain('<header');
    });
});

describe('the parts the editor offers', () => {
    it('offers all seven for true, the named ones in order for a list, none for false', () => {
        expect(offeredParts({ bulmaParts: true })).toEqual([...BULMA_PARTS]);
        expect(offeredParts({ bulmaParts: ['card', 'box'] })).toEqual(['box', 'card']);
        expect(offeredParts({ bulmaParts: false })).toEqual([]);
    });

    it.each(BULMA_PARTS.filter((part) => part !== 'button'))(
        'inserts a %s that reads back as its default node',
        (part) => {
            const doc = htmlToDoc(partHtml(part));
            expect(doc.content[0]).toEqual(defaultPart(part));
        },
    );

    it('inserts a button that reads back as its default node', () => {
        const doc = htmlToDoc(`<p>${partHtml('button')}</p>`);
        expect(doc.content[0]).toEqual({ type: 'paragraph', content: [defaultPart('button')] });
    });
});

describe('the insert menu', () => {
    it('is not there without the option', async () => {
        const { host } = await mountEditor('<p>Text</p>', {});
        expect(host.querySelector('[data-erag-bulma-insert]')).toBeNull();
    });

    it('lists the offered parts and inserts the one chosen at the caret', async () => {
        const { host, content, published } = await mountEditor('<p>Text</p>', {
            bulmaParts: ['notification', 'columns'],
        });
        await caretIn(content, must(content.querySelector('p'), 'the paragraph'));
        click(host.querySelector('[data-erag-bulma-insert]'), 'the Bulma button');
        await nextTick();
        const items = [...document.querySelectorAll('[data-erag-bulma-part]')].map((item) =>
            item.getAttribute('data-erag-bulma-part'),
        );
        expect(items).toEqual(['notification', 'columns']);
        click(document.querySelector('[data-erag-bulma-part="notification"]'), 'the item');
        await nextTick();
        expect(content.querySelector('div.notification')?.textContent).toBe('A notification.');
        expect(published.at(-1)).toContain('<div class="notification">');
    });
});

describe('the settings panel', () => {
    it('shows for the part at the caret and writes a color and a close button', async () => {
        const { host, content, published } = await mountEditor(
            '<div class="notification"><p>Note</p></div><p>After</p>',
            { bulmaParts: true },
        );
        expect(host.querySelector('[data-erag-bulma-panel]')).toBeNull();
        await caretIn(content, must(content.querySelector('.notification p'), 'the note'));
        expect(
            host.querySelector('[data-erag-bulma-panel]')?.getAttribute('data-erag-bulma-panel'),
        ).toBe('notification');
        click(host.querySelector('[data-erag-bulma-color="info"]'), 'the info swatch');
        await nextTick();
        expect(content.querySelector('.notification')?.className).toBe('notification is-info');
        const close = must(
            host.querySelector<HTMLInputElement>('[data-erag-bulma-setting="close"]'),
            'the close switch',
        );
        close.checked = true;
        close.dispatchEvent(new Event('change'));
        await nextTick();
        expect(content.querySelector('.notification > button.delete')).not.toBeNull();
        expect(htmlToDoc(must(published.at(-1), 'a publish')).content[0]).toMatchObject({
            type: 'notification',
            color: 'info',
            close: true,
        });
    });

    it('is not shown at the caret outside a part, nor without the option', async () => {
        const off = await mountEditor('<div class="box"><p>In</p></div>', {});
        await caretIn(off.content, must(off.content.querySelector('.box p'), 'the box text'));
        expect(off.host.querySelector('[data-erag-bulma-panel]')).toBeNull();
    });

    it('adds and removes a column, keeping the removed column text', async () => {
        const { host, content } = await mountEditor(
            '<div class="columns"><div class="column"><p>One</p></div><div class="column"><p>Two</p></div></div>',
            { bulmaParts: true },
        );
        await caretIn(content, must(content.querySelector('.column p'), 'the first column'));
        click(host.querySelector('[data-erag-bulma-action="addColumn"]'), 'add column');
        await nextTick();
        expect(content.querySelectorAll('.columns > .column')).toHaveLength(3);
        click(host.querySelector('[data-erag-bulma-action="removeColumn"]'), 'remove column');
        await nextTick();
        click(host.querySelector('[data-erag-bulma-action="removeColumn"]'), 'remove column');
        await nextTick();
        expect(content.querySelectorAll('.columns > .column')).toHaveLength(1);
        expect(content.querySelector('.column')?.textContent).toBe('OneTwo');
        expect(
            host.querySelector<HTMLButtonElement>('[data-erag-bulma-action="removeColumn"]')
                ?.disabled,
        ).toBe(true);
    });

    it('removes a part and keeps its text as paragraphs', async () => {
        const { host, content } = await mountEditor(
            '<article class="message"><div class="message-header"><p>Head</p></div>' +
                '<div class="message-body"><p>Body</p></div></article>',
            { bulmaParts: true },
        );
        await caretIn(content, must(content.querySelector('.message-body p'), 'the body'));
        click(host.querySelector('[data-erag-bulma-action="remove"]'), 'remove part');
        await nextTick();
        expect(content.querySelector('.message')).toBeNull();
        expect([...content.querySelectorAll('p')].map((p) => p.textContent)).toEqual([
            'Head',
            'Body',
        ]);
    });

    it('follows readonly: every control is disabled and nothing changes', async () => {
        const { host, content } = await mountEditor(
            '<div class="notification"><p>Note</p></div>',
            { bulmaParts: true },
            { readonly: true },
        );
        await caretIn(content, must(content.querySelector('.notification p'), 'the note'));
        const swatch = must(
            host.querySelector<HTMLButtonElement>('[data-erag-bulma-color="danger"]'),
            'a swatch',
        );
        expect(swatch.closest('fieldset')?.disabled).toBe(true);
        click(swatch, 'the swatch');
        await nextTick();
        expect(content.querySelector('.notification')?.className).toBe('notification');
    });
});

describe('quick actions', () => {
    it('are not shown without the option', async () => {
        const { host, content } = await mountEditor('<p>Text</p>', {});
        await caretIn(content, must(content.querySelector('p'), 'the paragraph'));
        expect(host.querySelector('[data-erag-quick-actions]')).toBeNull();
    });

    it.each([
        ['<h2>Title</h2>', 'h2', 'title', 'formatBlock:h1'],
        ['<p>Text</p>', 'p', 'paragraph', 'underline'],
        ['<ul><li>Item</li></ul>', 'li', 'list', 'indent'],
        ['<p><a href="https://example.com/">Link</a></p>', 'a', 'link', 'newTab'],
    ])('names the element in static mode: %s', async (html, selector, kind, action) => {
        const { host, content } = await mountEditor(html, { quickActions: 'static' });
        await caretIn(content, must(content.querySelector(selector), selector));
        const bar = must(host.querySelector('.erag-quick-actions--static'), 'the static bar');
        expect(bar.getAttribute('data-erag-quick-actions')).toBe(kind);
        expect(bar.querySelector(`[data-erag-quick="${action}"]`)).not.toBeNull();
    });

    it('floats at the element in floating mode', async () => {
        const { host, content } = await mountEditor('<p>Text</p>', { quickActions: 'floating' });
        await caretIn(content, must(content.querySelector('p'), 'the paragraph'));
        expect(host.querySelector('.erag-quick-actions--floating')).not.toBeNull();
        expect(host.querySelector('.erag-quick-actions--static')).toBeNull();
    });

    it('turns a link to a new tab and into a Bulma button', async () => {
        const { host, content, published } = await mountEditor(
            '<p><a href="https://example.com/">Go</a></p>',
            { quickActions: 'static', bulmaParts: ['button'] },
        );
        await caretIn(content, must(content.querySelector('a'), 'the link'));
        click(host.querySelector('[data-erag-quick="newTab"]'), 'new tab');
        await nextTick();
        expect(content.querySelector('a')?.getAttribute('target')).toBe('_blank');
        click(host.querySelector('[data-erag-quick="button"]'), 'make a button');
        await nextTick();
        expect(content.querySelector('a')?.className).toBe('button');
        expect(htmlToDoc(must(published.at(-1), 'a publish')).content[0]).toMatchObject({
            type: 'paragraph',
            content: [{ type: 'button', href: 'https://example.com/', newTab: true }],
        });
    });

    it('offers no Bulma button where the button part is not offered', async () => {
        const { host, content } = await mountEditor(
            '<p><a href="https://example.com/">Go</a></p>',
            {
                quickActions: 'static',
            },
        );
        await caretIn(content, must(content.querySelector('a'), 'the link'));
        expect(host.querySelector('[data-erag-quick="button"]')).toBeNull();
    });

    it('sets a title size and takes it off again, keeping other classes (O74)', async () => {
        const { host, content, published } = await mountEditor(
            '<h2 class="has-text-centered">Open house</h2>',
            { quickActions: 'static' },
        );
        await caretIn(content, must(content.querySelector('h2'), 'the heading'));
        const size = must(
            host.querySelector<HTMLSelectElement>('select[data-erag-quick="size"]'),
            'the size select',
        );
        expect(size.value).toBe('');
        size.value = '1';
        size.dispatchEvent(new Event('change'));
        await nextTick();
        expect(content.querySelector('h2')?.className).toBe('has-text-centered title is-1');
        expect(htmlToDoc(must(published.at(-1), 'a publish')).content[0]).toMatchObject({
            type: 'heading',
            level: 2,
            size: 1,
        });
        const again = must(
            host.querySelector<HTMLSelectElement>('select[data-erag-quick="size"]'),
            'the size select, after the change',
        );
        expect(again.value).toBe('1');
        again.value = '';
        again.dispatchEvent(new Event('change'));
        await nextTick();
        expect(content.querySelector('h2')?.className).toBe('has-text-centered');
    });

    it('turns lead on and off for a paragraph, shown as pressed (O74)', async () => {
        const { host, content, published } = await mountEditor('<p>Come and see.</p>', {
            quickActions: 'static',
        });
        await caretIn(content, must(content.querySelector('p'), 'the paragraph'));
        const lead = (): HTMLElement =>
            must(host.querySelector<HTMLElement>('[data-erag-quick="lead"]'), 'the lead button');
        expect(lead().getAttribute('aria-pressed')).toBe('false');
        click(lead(), 'lead');
        await nextTick();
        expect(content.querySelector('p')?.className).toBe('is-size-5');
        expect(lead().getAttribute('aria-pressed')).toBe('true');
        expect(htmlToDoc(must(published.at(-1), 'a publish')).content[0]).toMatchObject({
            type: 'paragraph',
            lead: true,
        });
        click(lead(), 'lead');
        await nextTick();
        expect(content.querySelector('p')?.hasAttribute('class')).toBe(false);
    });

    it('changes no size or lead in readonly mode', async () => {
        const { host, content } = await mountEditor('<p>Come.</p>', {
            quickActions: 'static',
            readonly: true,
        });
        await caretIn(content, must(content.querySelector('p'), 'the paragraph'));
        const lead = must(
            host.querySelector<HTMLButtonElement>('[data-erag-quick="lead"]'),
            'lead',
        );
        expect(lead.disabled).toBe(true);
        click(lead, 'lead');
        await nextTick();
        expect(content.querySelector('p')?.hasAttribute('class')).toBe(false);
    });
});
