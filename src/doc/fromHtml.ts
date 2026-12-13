import { isSafeUrl } from '../utils/url';
import {
    ALIGNMENTS,
    ANCHOR_ID_PATTERN,
    BORDER_STYLES,
    type ButtonNode,
    CELL_SCOPES,
    COLOR_PATTERN,
    DOC_VERSION,
    FONT_PATTERN,
    LIST_STYLES,
    MAX_ALT_LENGTH,
    MAX_BORDER_WIDTH,
    MAX_CELL_PADDING,
    MAX_DIMENSION,
    MAX_INDENT,
    MAX_SPAN,
    MAX_TITLE_LENGTH,
    SIZE_PATTERN,
    TABLE_ALIGNMENTS,
    TABLE_WIDTH_PATTERN,
    VERTICAL_ALIGNMENTS,
    createDocSchema,
    docSchema,
    isLineHeight,
    isMediaUrl,
    type Alignment,
    type AudioNode,
    type Block,
    type Doc,
    type DocLimits,
    type ImageNode,
    type Inline,
    type LinkContent,
    type LinkNode,
    type ListItem,
    type ListKind,
    type ListStyle,
    type Mark,
    type TableBorder,
    type TableCell,
    type TableNode,
    type TableRow,
    type TextNode,
    type VideoNode,
} from './schema';
import {
    isBulmaButton,
    leadOf,
    readBulmaPart,
    readButton,
    titleSizeOf,
    type PartReader,
} from './fromHtmlBulma';
import { ANCHOR_PREFIX, INDENT_STEP, anchorIds, forEachInline } from './walk';

interface Format {
    marks: Mark[];
    color?: string;
    background?: string;
    size?: string;
    font?: string;
    lineHeight?: number;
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
    'source',
    'track',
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
/** The non-breaking space, by its code, so the source holds no invisible character. */
const BOX_SPACE = String.fromCharCode(0xa0);

const TEXT_NODE = 3;
const ELEMENT_NODE = 1;

function tagOf(element: Element): string {
    return element.tagName.toLowerCase();
}

function styleOf(element: Element): CSSStyleDeclaration | null {
    return 'style' in element ? (element as HTMLElement).style : null;
}

/** The value the element's own style gives a property, lower case, or an empty string. */
function css(element: Element, property: string): string {
    return (styleOf(element)?.getPropertyValue(property) ?? '').trim().toLowerCase();
}

function oneOf<T extends string>(values: readonly T[], value: string): T | undefined {
    return values.find((candidate) => candidate === value);
}

/** A whole number of pixels from `12px`, or nothing. A bare `0` counts as zero. */
function pixels(value: string, max: number): number | undefined {
    const match = /^(\d{1,5})(?:\.0+)?px$/.exec(value) ?? /^(0)$/.exec(value);
    if (!match) return undefined;
    const number = Number(match[1]);
    return number <= max ? number : undefined;
}

function alignOf(element: Element): Alignment | undefined {
    const value = (css(element, 'text-align') || element.getAttribute('align') || '')
        .trim()
        .toLowerCase();
    return oneOf(ALIGNMENTS, value);
}

/** The first family of a font list, without its quotes, when it is a name the document holds. */
function fontOf(value: string): string | undefined {
    const first = (value.split(',')[0] ?? '')
        .trim()
        .replace(/^(['"])(.*)\1$/, '$2')
        .trim();
    return FONT_PATTERN.test(first) ? first : undefined;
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
        const font = fontOf(style.fontFamily);
        if (font) format = { ...format, font };
        const lineHeight = style.lineHeight.trim();
        if (/^\d(?:\.\d{1,2})?$/.test(lineHeight) && isLineHeight(Number(lineHeight)))
            format = { ...format, lineHeight: Number(lineHeight) };
    }
    if (tag === 'font') {
        const color = (element.getAttribute('color') ?? '').trim();
        if (COLOR_PATTERN.test(color)) format = { ...format, color };
        const size = FONT_SIZES[Number(element.getAttribute('size')) - 1];
        if (size) format = { ...format, size };
        const font = fontOf(element.getAttribute('face') ?? '');
        if (font) format = { ...format, font };
    }
    return format;
}

function textNode(text: string, format: Format): TextNode {
    const node: TextNode = { type: 'text', text };
    if (format.marks.length > 0) node.marks = [...format.marks];
    if (format.color) node.color = format.color;
    if (format.background) node.background = format.background;
    if (format.size) node.size = format.size;
    if (format.font) node.font = format.font;
    if (format.lineHeight) node.lineHeight = format.lineHeight;
    return node;
}

function wholeNumber(value: string | null, max: number): number | undefined {
    if (!value || !/^\d{1,6}(?:px)?$/.test(value.trim())) return undefined;
    const number = Number.parseInt(value, 10);
    return number >= 1 && number <= max ? number : undefined;
}

/**
 * Whether the reading in progress keeps a data image. Every call of `htmlToDoc` sets it
 * from its own limits before it reads, and a call is synchronous.
 */
let dataImages = true;

function imageNode(element: Element): ImageNode | null {
    const src = element.getAttribute('src') ?? '';
    if (!isSafeUrl(src, { allowRelative: true, allowDataImage: dataImages })) return null;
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
    // The editor's alignment buttons make the image a block and set its side margins.
    // Without the block, the margins move nothing and the image is in the line of text.
    if (css(element, 'display') === 'block') {
        const left = css(element, 'margin-left');
        const right = css(element, 'margin-right');
        if (left === 'auto' && right === 'auto') node.align = 'center';
        else if (left === 'auto') node.align = 'right';
        else if (right === 'auto') node.align = 'left';
    }
    return node;
}

function videoNode(element: Element): VideoNode | null {
    const src = element.getAttribute('src') ?? '';
    if (!isMediaUrl(src)) return null;
    const node: VideoNode = { type: 'video', src };
    const width = wholeNumber(element.getAttribute('width'), MAX_DIMENSION);
    const height = wholeNumber(element.getAttribute('height'), MAX_DIMENSION);
    if (width) node.width = width;
    if (height) node.height = height;
    const poster = element.getAttribute('poster') ?? '';
    if (poster && isMediaUrl(poster)) node.poster = poster;
    return node;
}

function audioNode(element: Element): AudioNode | null {
    const src = element.getAttribute('src') ?? '';
    return isMediaUrl(src) ? { type: 'audio', src } : null;
}

/** The id an `a` element with no address gives an anchor, without the prefix of `docToHtml`. */
function anchorIdOf(element: Element): string | undefined {
    if (element.hasAttribute('href')) return undefined;
    const raw = element.getAttribute('id') ?? '';
    const id =
        raw.startsWith(ANCHOR_PREFIX) && raw.length > ANCHOR_PREFIX.length
            ? raw.slice(ANCHOR_PREFIX.length)
            : raw;
    return ANCHOR_ID_PATTERN.test(id) ? id : undefined;
}

function isLinkContent(node: Inline): node is LinkContent {
    return node.type === 'text' || node.type === 'break' || node.type === 'image';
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
    if (tag === 'video') {
        const video = videoNode(element);
        return video ? [video] : [];
    }
    if (tag === 'audio') {
        const audio = audioNode(element);
        return audio ? [audio] : [];
    }
    const format = formatOf(element, tag, inherited);
    if (!inLink && isBulmaButton(element)) {
        const button = buttonNode(element, format);
        if (button) return [button];
    }
    if (tag === 'a' && !inLink) {
        const anchorId = anchorIdOf(element);
        if (anchorId)
            return [
                { type: 'anchor', id: anchorId },
                ...readInlineChildren(element, format, false),
            ];
        const href = element.getAttribute('href') ?? '';
        const content = readInlineChildren(element, format, true).filter(isLinkContent);
        if (!isSafeUrl(href, { allowRelative: true })) return content;
        const title = element.getAttribute('title');
        const link: LinkNode = { type: 'link', href, content };
        if (title) link.title = title.slice(0, MAX_TITLE_LENGTH);
        if (element.getAttribute('target') === '_blank') link.newTab = true;
        return [link];
    }
    const nodes = readInlineChildren(element, format, inLink);
    // A block met inside a run of text has no place of its own there: its text is kept
    // and a line break stands where the block ended.
    if (BLOCKS.has(tag) && nodes.length > 0) nodes.push({ type: 'break' });
    return nodes;
}

/** A link drawn as a Bulma button keeps only its text, as a button node holds no more. */
function buttonNode(element: Element, format: Format): ButtonNode | null {
    const content = readInlineChildren(element, format, true).filter(
        (node): node is TextNode => node.type === 'text',
    );
    return readButton(element, content);
}

const PART_READER: PartReader = {
    blocks: (element) => readBlocks(element),
    title: (element) => {
        if (!element) return undefined;
        const content = readInlineChildren(element, PLAIN, false);
        return isBlank(content) ? undefined : content;
    },
    image: (element) => imageNode(element),
};

function isBlank(run: Inline[]): boolean {
    return run.every((node) => node.type === 'text' && node.text.trim() === '');
}

/**
 * The editor puts one non-breaking space between a checklist's box and the item's text.
 * It is the editor's spacing, not text of the item.
 */
function withoutBoxSpace(blocks: Block[]): Block[] {
    const first = blocks[0];
    if (!first || first.type !== 'paragraph') return blocks;
    const lead = first.content[0];
    if (!lead || lead.type !== 'text' || !lead.text.startsWith(BOX_SPACE)) return blocks;
    const text = lead.text.slice(1);
    const content = text ? [{ ...lead, text }, ...first.content.slice(1)] : first.content.slice(1);
    return [{ ...first, content }, ...blocks.slice(1)];
}

function readListItems(list: Element): ListItem[] {
    const items: ListItem[] = [];
    const checklist = list.getAttribute('data-erag-checklist') === 'true';
    for (const child of Array.from(list.children)) {
        const tag = tagOf(child);
        if (tag === 'ul' || tag === 'ol') {
            // Increase indent on an item makes the browser put a list straight inside
            // the list. It belongs to the item before it; with none before it, it is
            // an item that holds only that list.
            const nested = readBlock(child, tag);
            if (nested.length === 0) continue;
            const previous = items[items.length - 1];
            if (previous) previous.content.push(...nested);
            else items.push(checklist ? { checked: false, content: nested } : { content: nested });
            continue;
        }
        if (tag !== 'li') continue;
        const content = readBlocks(child);
        const item: ListItem = { content: checklist ? withoutBoxSpace(content) : content };
        if (checklist) {
            const box = child.querySelector('input[type="checkbox"]');
            item.checked = Boolean(box && (box as HTMLInputElement).checked);
        }
        items.push(item);
    }
    return items;
}

function listStyleOf(element: Element, kind: ListKind): ListStyle | undefined {
    return oneOf<ListStyle>(LIST_STYLES[kind], css(element, 'list-style-type'));
}

function readCell(cell: Element): TableCell {
    const header = tagOf(cell) === 'th';
    const colspan = wholeNumber(cell.getAttribute('colspan'), MAX_SPAN);
    const rowspan = wholeNumber(cell.getAttribute('rowspan'), MAX_SPAN);
    const scope = oneOf(CELL_SCOPES, (cell.getAttribute('scope') ?? '').trim().toLowerCase());
    const align = oneOf(TABLE_ALIGNMENTS, css(cell, 'text-align'));
    const valign = oneOf(VERTICAL_ALIGNMENTS, css(cell, 'vertical-align'));
    return {
        ...(header ? { header: true } : {}),
        ...(header && scope ? { scope } : {}),
        ...(colspan && colspan > 1 ? { colspan } : {}),
        ...(rowspan && rowspan > 1 ? { rowspan } : {}),
        ...(align ? { align } : {}),
        ...(valign ? { valign } : {}),
        content: readBlocks(cell),
    };
}

function tableCells(table: Element): Element[] {
    const cells: Element[] = [];
    for (const section of [table, ...Array.from(table.children)]) {
        if (section !== table && !['thead', 'tbody', 'tfoot'].includes(tagOf(section))) continue;
        for (const row of Array.from(section.children)) {
            if (tagOf(row) !== 'tr') continue;
            cells.push(...Array.from(row.children).filter((cell) => isCell(cell)));
        }
    }
    return cells;
}

function isCell(element: Element): boolean {
    const tag = tagOf(element);
    return tag === 'td' || tag === 'th';
}

function readTableRows(table: Element): TableRow[] {
    const rows: TableRow[] = [];
    for (const section of [table, ...Array.from(table.children)]) {
        if (section !== table && !['thead', 'tbody', 'tfoot'].includes(tagOf(section))) continue;
        for (const row of Array.from(section.children)) {
            if (tagOf(row) !== 'tr') continue;
            rows.push({ cells: Array.from(row.children).filter(isCell).map(readCell) });
        }
    }
    return rows;
}

/** A side's value when the browser gives the four sides, or the shorthand when it does not. */
function side(element: Element, shorthand: string, top: string): string {
    return css(element, top) || css(element, shorthand);
}

/** What Table properties sets on the table and, for the padding, on each of its cells. */
function readTableProperties(table: Element): Omit<TableNode, 'type' | 'rows'> {
    const properties: Omit<TableNode, 'type' | 'rows'> = {};

    const width = css(table, 'width');
    if (TABLE_WIDTH_PATTERN.test(width)) properties.width = width;

    const left = css(table, 'margin-left');
    const right = css(table, 'margin-right');
    if (left === 'auto' && right === 'auto') properties.align = 'center';
    else if (left === 'auto') properties.align = 'right';
    else if (right === 'auto') properties.align = 'left';

    const background = css(table, 'background-color');
    if (COLOR_PATTERN.test(background)) properties.background = background;

    const border: TableBorder = {};
    const style = oneOf(BORDER_STYLES, side(table, 'border-style', 'border-top-style'));
    if (style) border.style = style;
    const color = side(table, 'border-color', 'border-top-color');
    if (COLOR_PATTERN.test(color)) border.color = color;
    const borderWidth = pixels(side(table, 'border-width', 'border-top-width'), MAX_BORDER_WIDTH);
    if (borderWidth !== undefined) border.width = borderWidth;
    if (Object.keys(border).length > 0) properties.border = border;

    const first = tableCells(table)[0];
    if (first) {
        const padding = pixels(side(first, 'padding', 'padding-top'), MAX_CELL_PADDING);
        if (padding !== undefined) properties.padding = padding;
    }
    return properties;
}

/** The steps of indent an element's own left margin gives it. */
function indentOf(element: Element): number {
    const margin = /^(\d{1,4})(?:\.\d+)?px$/.exec(css(element, 'margin-left'));
    return margin ? Math.min(MAX_INDENT, Math.round(Number(margin[1]) / INDENT_STEP)) : 0;
}

/**
 * The editor's Increase indent wraps the blocks in a `blockquote` with a left margin and
 * no border. That is an indent, not a quotation.
 */
function isIndent(element: Element): boolean {
    const border =
        css(element, 'border-top-style') || css(element, 'border-style') || css(element, 'border');
    return /\bnone\b/.test(border) && indentOf(element) > 0;
}

function indented(block: Block, by: number): Block {
    if (by <= 0 || (block.type !== 'paragraph' && block.type !== 'heading')) return block;
    return { ...block, indent: Math.min(MAX_INDENT, (block.indent ?? 0) + by) };
}

function readBlock(element: Element, tag: string): Block[] {
    if (tag === 'p') {
        const align = alignOf(element);
        const indent = indentOf(element);
        return [
            {
                type: 'paragraph',
                ...(align ? { align } : {}),
                ...(indent ? { indent } : {}),
                ...leadOf(element),
                content: readInlineChildren(element, formatOf(element, tag, PLAIN), false),
            },
        ];
    }
    const heading = /^h([1-6])$/.exec(tag);
    if (heading) {
        const align = alignOf(element);
        const indent = indentOf(element);
        return [
            {
                type: 'heading',
                level: Number(heading[1]) as 1 | 2 | 3 | 4 | 5 | 6,
                ...(align ? { align } : {}),
                ...(indent ? { indent } : {}),
                ...titleSizeOf(element),
                content: readInlineChildren(element, PLAIN, false),
            },
        ];
    }
    if (tag === 'blockquote') {
        if (isIndent(element))
            return readBlocks(element).map((block) => indented(block, indentOf(element)));
        return [{ type: 'quote', content: readBlocks(element) }];
    }
    if (tag === 'pre') return [{ type: 'codeBlock', text: element.textContent ?? '' }];
    if (tag === 'hr') return [{ type: 'rule' }];
    if (tag === 'ul' || tag === 'ol') {
        const checklist = element.getAttribute('data-erag-checklist') === 'true';
        const kind = checklist ? 'checklist' : tag === 'ol' ? 'numbered' : 'bulleted';
        const style = listStyleOf(element, kind);
        const items = readListItems(element);
        return items.length > 0 ? [{ type: 'list', kind, ...(style ? { style } : {}), items }] : [];
    }
    if (tag === 'table') {
        const rows = readTableRows(element);
        return rows.length > 0 ? [{ type: 'table', ...readTableProperties(element), rows }] : [];
    }
    if (tag === 'div' || tag === 'article') {
        const part = readBulmaPart(element, PART_READER);
        if (part) return part;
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
 * `docToHtml` writes a link to an anchor of the same document with the anchor's prefix.
 * Read back, the link names the anchor as the document holds it.
 */
function unprefixAnchorLinks(blocks: Block[]): void {
    const ids = anchorIds(blocks);
    if (ids.size === 0) return;
    const lead = `#${ANCHOR_PREFIX}`;
    forEachInline(blocks, (node) => {
        if (node.type !== 'link' || !node.href.startsWith(lead)) return;
        const id = node.href.slice(lead.length);
        if (ids.has(id)) node.href = `#${id}`;
    });
}

/** What `htmlToDoc` needs of a parser: the `parseFromString` of a DOMParser. */
export interface HtmlParser {
    parseFromString(html: string, type: 'text/html'): { body: HTMLElement };
}

export interface HtmlToDocOptions {
    /** The parser to read the HTML with, where there is no global `DOMParser`. */
    parser?: HtmlParser;
}

function globalParser(): HtmlParser {
    if (typeof DOMParser === 'undefined')
        throw new Error(
            'htmlToDoc needs a DOM: DOMParser is not defined here; pass options.parser',
        );
    return new DOMParser();
}

/**
 * Reads HTML into a document. It needs a DOM (a browser, or jsdom in a test) and throws
 * where there is none. Only what the document's shape names is read: an element it does
 * not know gives its text and nothing else, and a `script` or `style` element gives
 * nothing. The result is checked against the schema before it is returned, so a document
 * from here always passes it; one over the limits throws. With `allowDataImages` off, an
 * image whose address is a data URL is left out.
 *
 * On a server, pass a parser in `options.parser`: an object with the `parseFromString`
 * of a DOMParser, such as `new (new JSDOM('').window.DOMParser)()` from jsdom. The
 * package adds no parser of its own. Without one, the global `DOMParser` is used.
 */
export function htmlToDoc(
    html: string,
    limits?: Partial<DocLimits>,
    options: HtmlToDocOptions = {},
): Doc {
    const parser = options.parser ?? globalParser();
    const body = parser.parseFromString(html, 'text/html').body;
    dataImages = limits?.allowDataImages ?? true;
    const content = readBlocks(body);
    unprefixAnchorLinks(content);
    const doc = { version: DOC_VERSION, content };
    return (limits ? createDocSchema(limits) : docSchema).parse(doc);
}
