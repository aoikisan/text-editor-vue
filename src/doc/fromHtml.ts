import { isSafeUrl } from '../utils/url';
import {
    ALIGNMENTS,
    COLOR_PATTERN,
    DOC_VERSION,
    MAX_ALT_LENGTH,
    MAX_DIMENSION,
    MAX_SPAN,
    SIZE_PATTERN,
    createDocSchema,
    docSchema,
    type Alignment,
    type Block,
    type Doc,
    type DocLimits,
    type ImageNode,
    type Inline,
    type LinkContent,
    type ListItem,
    type Mark,
    type TableRow,
    type TextNode,
} from './schema';

interface Format {
    marks: Mark[];
    color?: string;
    background?: string;
    size?: string;
}
const PLAIN: Format = { marks: [] };

/** Elements whose content is not text of the document. They are left out whole. */
const DROPPED = new Set([
    'script',
    'style',
    'noscript',
    'template',
    'object',
    'embed',
    'iframe',
    'video',
    'audio',
    'source',
    'input',
    'select',
    'textarea',
    'button',
    'svg',
    'math',
    'head',
    'title',
    'meta',
    'link',
    'base',
]);
/** Elements that only hold other blocks. Their own tag is not kept. */
const CONTAINERS = new Set([
    'div',
    'figure',
    'figcaption',
    'section',
    'article',
    'main',
    'header',
    'footer',
    'aside',
    'nav',
    'li',
    'td',
    'th',
    'tr',
    'tbody',
    'thead',
    'tfoot',
    'caption',
    'dl',
    'dt',
    'dd',
    'address',
    'details',
    'summary',
    'form',
    'fieldset',
    'center',
]);
const BLOCKS = new Set([
    ...CONTAINERS,
    'p',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'blockquote',
    'pre',
    'ul',
    'ol',
    'table',
    'hr',
]);
const TAG_MARKS: Record<string, Mark> = {
    strong: 'bold',
    b: 'bold',
    em: 'italic',
    i: 'italic',
    u: 'underline',
    s: 'strike',
    strike: 'strike',
    del: 'strike',
    sup: 'sup',
    sub: 'sub',
    code: 'code',
};
const FONT_SIZES = ['x-small', 'small', 'medium', 'large', 'x-large', 'xx-large', 'xxx-large'];

const TEXT_NODE = 3;
const ELEMENT_NODE = 1;

function tagOf(element: Element): string {
    return element.tagName.toLowerCase();
}

function styleOf(element: Element): CSSStyleDeclaration | null {
    return 'style' in element ? (element as HTMLElement).style : null;
}

function alignOf(element: Element): Alignment | undefined {
    const value = (styleOf(element)?.textAlign || element.getAttribute('align') || '')
        .trim()
        .toLowerCase();
    return ALIGNMENTS.find((alignment) => alignment === value);
}

function withMark(format: Format, mark: Mark): Format {
    return format.marks.includes(mark) ? format : { ...format, marks: [...format.marks, mark] };
}

function formatOf(element: Element, tag: string, inherited: Format): Format {
    let format = inherited;
    const mark = TAG_MARKS[tag];
    if (mark) format = withMark(format, mark);

    const style = styleOf(element);
    if (style) {
        const weight = style.fontWeight;
        if (weight === 'bold' || weight === 'bolder' || Number(weight) >= 600)
            format = withMark(format, 'bold');
        if (style.fontStyle === 'italic') format = withMark(format, 'italic');
        const decoration = `${style.textDecoration} ${style.textDecorationLine}`;
        if (decoration.includes('underline')) format = withMark(format, 'underline');
        if (decoration.includes('line-through')) format = withMark(format, 'strike');
        const color = style.color.trim();
        if (COLOR_PATTERN.test(color)) format = { ...format, color };
        const background = style.backgroundColor.trim();
        if (COLOR_PATTERN.test(background)) format = { ...format, background };
        const size = style.fontSize.trim();
        if (SIZE_PATTERN.test(size)) format = { ...format, size };
    }
    if (tag === 'font') {
        const color = (element.getAttribute('color') ?? '').trim();
        if (COLOR_PATTERN.test(color)) format = { ...format, color };
        const size = FONT_SIZES[Number(element.getAttribute('size')) - 1];
        if (size) format = { ...format, size };
    }
    return format;
}

function textNode(text: string, format: Format): TextNode {
    const node: TextNode = { type: 'text', text };
    if (format.marks.length > 0) node.marks = [...format.marks];
    if (format.color) node.color = format.color;
    if (format.background) node.background = format.background;
    if (format.size) node.size = format.size;
    return node;
}

function wholeNumber(value: string | null, max: number): number | undefined {
    if (!value || !/^\d{1,6}(?:px)?$/.test(value.trim())) return undefined;
    const number = Number.parseInt(value, 10);
    return number >= 1 && number <= max ? number : undefined;
}

function imageNode(element: Element): ImageNode | null {
    const src = element.getAttribute('src') ?? '';
    if (!isSafeUrl(src, { allowRelative: true, allowDataImage: true })) return null;
    const node: ImageNode = { type: 'image', src };
    const alt = element.getAttribute('alt');
    if (alt) node.alt = alt.slice(0, MAX_ALT_LENGTH);
    const style = styleOf(element);
    const width = wholeNumber(element.getAttribute('width') ?? style?.width ?? null, MAX_DIMENSION);
    const height = wholeNumber(
        element.getAttribute('height') ?? style?.height ?? null,
        MAX_DIMENSION,
    );
    if (width) node.width = width;
    if (height) node.height = height;
    return node;
}

function readInlineChildren(parent: Element, format: Format, inLink: boolean): Inline[] {
    const nodes: Inline[] = [];
    for (const child of Array.from(parent.childNodes)) {
        if (child.nodeType === TEXT_NODE) {
            const text = child.nodeValue ?? '';
            if (text) nodes.push(textNode(text, format));
        } else if (child.nodeType === ELEMENT_NODE) {
            nodes.push(...readInline(child as Element, format, inLink));
        }
    }
    return nodes;
}

function readInline(element: Element, inherited: Format, inLink: boolean): Inline[] {
    const tag = tagOf(element);
    if (DROPPED.has(tag)) return [];
    if (tag === 'br') return [{ type: 'break' }];
    if (tag === 'img') {
        const image = imageNode(element);
        return image ? [image] : [];
    }
    const format = formatOf(element, tag, inherited);
    if (tag === 'a' && !inLink) {
        const href = element.getAttribute('href') ?? '';
        const content = readInlineChildren(element, format, true).filter(
            (node): node is LinkContent => node.type !== 'link',
        );
        if (!isSafeUrl(href, { allowRelative: true })) return content;
        return [
            {
                type: 'link',
                href,
                ...(element.getAttribute('target') === '_blank' ? { newTab: true } : {}),
                content,
            },
        ];
    }
    const nodes = readInlineChildren(element, format, inLink);
    // A block met inside a run of text has no place of its own there: its text is kept
    // and a line break stands where the block ended.
    if (BLOCKS.has(tag) && nodes.length > 0) nodes.push({ type: 'break' });
    return nodes;
}

function isBlank(run: Inline[]): boolean {
    return run.every((node) => node.type === 'text' && node.text.trim() === '');
}

function readListItems(list: Element): ListItem[] {
    const items: ListItem[] = [];
    const checklist = list.getAttribute('data-erag-checklist') === 'true';
    for (const child of Array.from(list.children)) {
        if (tagOf(child) !== 'li') continue;
        const item: ListItem = { content: readBlocks(child) };
        if (checklist) {
            const box = child.querySelector('input[type="checkbox"]');
            item.checked = Boolean(box && (box as HTMLInputElement).checked);
        }
        items.push(item);
    }
    return items;
}

function readTableRows(table: Element): TableRow[] {
    const rows: TableRow[] = [];
    for (const section of [table, ...Array.from(table.children)]) {
        if (section !== table && !['thead', 'tbody', 'tfoot'].includes(tagOf(section))) continue;
        for (const row of Array.from(section.children)) {
            if (tagOf(row) !== 'tr') continue;
            const cells = Array.from(row.children)
                .filter((cell) => ['td', 'th'].includes(tagOf(cell)))
                .map((cell) => {
                    const colspan = wholeNumber(cell.getAttribute('colspan'), MAX_SPAN);
                    const rowspan = wholeNumber(cell.getAttribute('rowspan'), MAX_SPAN);
                    return {
                        ...(tagOf(cell) === 'th' ? { header: true } : {}),
                        ...(colspan && colspan > 1 ? { colspan } : {}),
                        ...(rowspan && rowspan > 1 ? { rowspan } : {}),
                        content: readBlocks(cell),
                    };
                });
            rows.push({ cells });
        }
    }
    return rows;
}

function readBlock(element: Element, tag: string): Block[] {
    if (tag === 'p') {
        const align = alignOf(element);
        return [
            {
                type: 'paragraph',
                ...(align ? { align } : {}),
                content: readInlineChildren(element, formatOf(element, tag, PLAIN), false),
            },
        ];
    }
    const heading = /^h([1-6])$/.exec(tag);
    if (heading) {
        const align = alignOf(element);
        return [
            {
                type: 'heading',
                level: Number(heading[1]) as 1 | 2 | 3 | 4 | 5 | 6,
                ...(align ? { align } : {}),
                content: readInlineChildren(element, PLAIN, false),
            },
        ];
    }
    if (tag === 'blockquote') return [{ type: 'quote', content: readBlocks(element) }];
    if (tag === 'pre') return [{ type: 'codeBlock', text: element.textContent ?? '' }];
    if (tag === 'hr') return [{ type: 'rule' }];
    if (tag === 'ul' || tag === 'ol') {
        const checklist = element.getAttribute('data-erag-checklist') === 'true';
        const kind = checklist ? 'checklist' : tag === 'ol' ? 'numbered' : 'bulleted';
        const items = readListItems(element);
        return items.length > 0 ? [{ type: 'list', kind, items }] : [];
    }
    if (tag === 'table') {
        const rows = readTableRows(element);
        return rows.length > 0 ? [{ type: 'table', rows }] : [];
    }
    // A container: its blocks are kept, and its alignment goes to those that have none.
    const align = alignOf(element);
    return readBlocks(element).map((block) =>
        align && (block.type === 'paragraph' || block.type === 'heading') && !block.align
            ? { ...block, align }
            : block,
    );
}

function readBlocks(parent: Element): Block[] {
    const blocks: Block[] = [];
    let run: Inline[] = [];
    const flush = (): void => {
        if (!isBlank(run)) blocks.push({ type: 'paragraph', content: run });
        run = [];
    };
    for (const child of Array.from(parent.childNodes)) {
        if (child.nodeType === TEXT_NODE) {
            const text = child.nodeValue ?? '';
            if (text) run.push(textNode(text, PLAIN));
            continue;
        }
        if (child.nodeType !== ELEMENT_NODE) continue;
        const element = child as Element;
        const tag = tagOf(element);
        if (DROPPED.has(tag)) continue;
        if (BLOCKS.has(tag)) {
            flush();
            blocks.push(...readBlock(element, tag));
        } else {
            run.push(...readInline(element, PLAIN, false));
        }
    }
    flush();
    return blocks;
}

/**
 * Reads HTML into a document. It needs a DOM (a browser, or jsdom in a test) and throws
 * where there is none. Only what the document's shape names is read: an element it does
 * not know gives its text and nothing else, and a `script` or `style` element gives
 * nothing. The result is checked against the schema before it is returned, so a document
 * from here always passes it; one over the limits throws.
 */
export function htmlToDoc(html: string, limits?: Partial<DocLimits>): Doc {
    if (typeof DOMParser === 'undefined')
        throw new Error('htmlToDoc needs a DOM: DOMParser is not defined here');
    const body = new DOMParser().parseFromString(html, 'text/html').body;
    const doc = { version: DOC_VERSION, content: readBlocks(body) };
    return (limits ? createDocSchema(limits) : docSchema).parse(doc);
}
