import { computed, shallowRef, type ComputedRef, type Ref } from 'vue';
import {
    applySettings,
    cardImageFrame,
    changeStructure,
    offeredParts,
    partElementAt,
    readPart,
    replaceElement,
    unwrappedHtml,
    type PartChange,
    type PartNode,
} from '../utils/bulmaParts';
import { unlinkSelection } from '../commands/clearFormatting';
import { selectionElement } from '../utils/selection';
import type { ResolvedEditorInit } from '../types';
import type { ElementAction, QuickKind } from '../components/bulma/quickActionList';
import { LEAD_CLASS } from '../doc/bulmaClasses';

const TITLE_SIZES = ['1', '2', '3', '4', '5', '6'];

export interface QuickTarget {
    kind: QuickKind;
    element: HTMLElement;
}

interface Options {
    root: Ref<HTMLElement | null>;
    config: ComputedRef<ResolvedEditorInit>;
    locked: ComputedRef<boolean>;
    saveSelection: () => void;
    /** Publishes the content after a change, as a typed change does. */
    changed: () => void;
    runCommand: (id: string, value?: string) => void;
    openDialog: (name: string) => void;
}

/** The mark a part's element carries while it is replaced, to be found again after. */
const CURRENT = 'data-erag-bulma-current';

/** The element quick actions are for: a link first, then a list item, a heading, a paragraph. */
function quickTargetAt(root: HTMLElement, from: HTMLElement | null): QuickTarget | null {
    if (!from || !root.contains(from)) return null;
    const inside = (element: Element | null): element is HTMLElement =>
        element instanceof HTMLElement && element !== root && root.contains(element);
    const link = from.closest('a[href]');
    if (inside(link)) return { kind: 'link', element: link };
    const item = from.closest('li');
    if (inside(item)) return { kind: 'list', element: item };
    const heading = from.closest('h1,h2,h3,h4,h5,h6');
    if (inside(heading)) return { kind: 'title', element: heading };
    const paragraph = from.closest('p');
    if (inside(paragraph)) return { kind: 'paragraph', element: paragraph };
    return null;
}

function placeCaretIn(element: Element): void {
    const selection = element.ownerDocument.defaultView?.getSelection();
    if (!selection) return;
    const range = element.ownerDocument.createRange();
    range.selectNodeContents(element);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
}

/**
 * The Bulma part and the quick action target at the caret, and the changes the settings
 * panel and the quick actions make. A change to a part is made on the element directly, as
 * the table and image properties are; see `replaceElement`.
 */
export function useBulmaEditing(options: Options) {
    const { root, config, locked } = options;
    const part = shallowRef<HTMLElement | null>(null);
    const node = shallowRef<PartNode | null>(null);
    const quick = shallowRef<QuickTarget | null>(null);
    const parts = computed(() => offeredParts(config.value));
    const panelShown = computed(() => parts.value.length > 0 && Boolean(part.value && node.value));
    const quickMode = computed(() => config.value.quickActions);

    function refresh(): void {
        const editorRoot = root.value;
        const from = editorRoot ? selectionElement(editorRoot) : null;
        const found = editorRoot && parts.value.length ? partElementAt(editorRoot, from) : null;
        part.value = found;
        node.value = found ? readPart(found) : null;
        quick.value = editorRoot && quickMode.value ? quickTargetAt(editorRoot, from) : null;
    }

    /** Changes a copy of an element and puts the copy in its place, then finds it again. */
    function replaceWithChanged(
        element: HTMLElement,
        change: (copy: HTMLElement) => boolean,
    ): void {
        const editorRoot = root.value;
        if (locked.value || !editorRoot || !editorRoot.contains(element)) return;
        const copy = element.cloneNode(true) as HTMLElement;
        if (!change(copy)) return;
        copy.setAttribute(CURRENT, 'true');
        replaceElement(element, copy.outerHTML);
        const again = editorRoot.querySelector<HTMLElement>(`[${CURRENT}]`);
        again?.removeAttribute(CURRENT);
        if (again) placeCaretIn(again.querySelector('p,li,h1,h2,h3,h4,h5,h6,.tag') ?? again);
        options.saveSelection();
        options.changed();
        refresh();
    }

    /** Writes new settings onto the part at the caret. */
    function setSettings(next: PartNode): void {
        const element = part.value;
        if (!element) return;
        replaceWithChanged(element, (copy) => {
            applySettings(copy, next);
            return true;
        });
    }

    /** A change to the part's structure: a column, a tag, a footer link, its image. */
    function changePart(change: PartChange): void {
        if (part.value) replaceWithChanged(part.value, (copy) => changeStructure(copy, change));
    }

    /** Takes the part out and keeps its text in its place. */
    function removePart(): void {
        const element = part.value;
        const editorRoot = root.value;
        if (locked.value || !element || !editorRoot?.contains(element)) return;
        replaceElement(element, unwrappedHtml(element) || '<p><br></p>');
        options.saveSelection();
        options.changed();
        refresh();
    }

    /** Opens the editor's image upload in an empty frame at the top of the card. */
    function addCardImage(): void {
        const element = part.value;
        if (locked.value || !element) return;
        placeCaretIn(cardImageFrame(element));
        options.saveSelection();
        options.runCommand('imageUpload');
    }

    /** Opens the link dialog for a link: the button at the caret, or the quick target. */
    function editAddress(anchor: HTMLElement | null = quick.value?.element ?? null): void {
        if (locked.value || !anchor) return;
        const selection = anchor.ownerDocument.defaultView?.getSelection();
        const range = anchor.ownerDocument.createRange();
        range.selectNodeContents(anchor);
        selection?.removeAllRanges();
        selection?.addRange(range);
        options.openDialog('link');
    }

    /** What a link's quick actions do beyond the editor's commands. */
    function linkAction(action: 'open' | 'newTab' | 'button' | 'unlink'): void {
        const anchor = quick.value?.kind === 'link' ? quick.value.element : null;
        if (!anchor) return;
        const href = anchor.getAttribute('href') ?? '';
        if (action === 'open') {
            if (href && !href.startsWith('#'))
                anchor.ownerDocument.defaultView?.open(href, '_blank', 'noopener,noreferrer');
            return;
        }
        if (action === 'unlink') {
            const selection = anchor.ownerDocument.defaultView?.getSelection();
            const range = anchor.ownerDocument.createRange();
            range.selectNodeContents(anchor);
            selection?.removeAllRanges();
            selection?.addRange(range);
            if (options.root.value) unlinkSelection(options.root.value);
            options.saveSelection();
            options.changed();
            refresh();
            return;
        }
        replaceWithChanged(anchor, (copy) => {
            if (action === 'newTab') {
                if (copy.getAttribute('target') === '_blank') {
                    copy.removeAttribute('target');
                    copy.removeAttribute('rel');
                } else {
                    copy.setAttribute('target', '_blank');
                    copy.setAttribute('rel', 'noopener noreferrer');
                }
                return true;
            }
            if (copy.classList.contains('button') || !parts.value.includes('button')) return false;
            copy.className = 'button';
            copy.removeAttribute('title');
            return true;
        });
    }

    /**
     * A title's Bulma size ('' for none) or a paragraph's lead, changed on the element
     * directly, as the panel's changes are. Only the size classes are touched.
     */
    function elementAction(action: ElementAction, value = ''): void {
        const target = quick.value;
        if (!target) return;
        if (action === 'size' && target.kind === 'title')
            replaceWithChanged(target.element, (copy) => {
                copy.classList.remove('title', ...TITLE_SIZES.map((size) => `is-${size}`));
                if (TITLE_SIZES.includes(value)) copy.classList.add('title', `is-${value}`);
                if (!copy.classList.length) copy.removeAttribute('class');
                return true;
            });
        if (action === 'lead' && target.kind === 'paragraph')
            replaceWithChanged(target.element, (copy) => {
                copy.classList.toggle(LEAD_CLASS);
                if (!copy.classList.length) copy.removeAttribute('class');
                return true;
            });
    }

    return {
        part,
        node,
        quick,
        parts,
        panelShown,
        quickMode,
        refresh,
        setSettings,
        changePart,
        removePart,
        addCardImage,
        editAddress,
        linkAction,
        elementAction,
    };
}
