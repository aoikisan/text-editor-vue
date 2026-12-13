import { z } from 'zod';
import { MAX_TEXT_LENGTH, MAX_URL_LENGTH } from '../constants/docLimits';
import { asBrowserReads, isSafeUrl } from '../utils/url';

/**
 * The JSON form of what the editor holds. A site stores this, not HTML, and builds its
 * HTML from it with `docToHtml`. Every node is one of a closed set of kinds, and an
 * object with a key this file does not name is refused.
 *
 * Version 2 adds a field for each editor control that version 1 dropped. Version 3 adds
 * the Bulma parts: box, notification, message, button, tags, columns and card. The
 * schema passes all three numbers, refuses a Bulma part in a document of version 1 or 2,
 * and gives every document it passes back as version 3. `htmlToDoc` writes the newest.
 */
export const DOC_VERSION = 3;
export const DOC_VERSIONS = [1, 2, 3] as const;
export type DocVersion = (typeof DOC_VERSIONS)[number];

/** The colors a Bulma part may have. `default` writes no color class. */
export const BULMA_COLORS = [
    'default',
    'primary',
    'link',
    'info',
    'success',
    'warning',
    'danger',
] as const;
export type BulmaColor = (typeof BULMA_COLORS)[number];

/** The sizes of a message and a button. `normal` writes no size class. */
export const BULMA_SIZES = ['small', 'normal', 'medium', 'large'] as const;
export type BulmaSize = (typeof BULMA_SIZES)[number];

/** The sizes of a group of tags. `normal` writes no size class. */
export const TAG_SIZES = ['normal', 'medium', 'large'] as const;
export type TagSize = (typeof TAG_SIZES)[number];

/** From which screen width columns sit side by side. `tablet` is Bulma's own default. */
export const COLUMNS_FROM = ['mobile', 'tablet', 'desktop'] as const;
export type ColumnsFrom = (typeof COLUMNS_FROM)[number];

/** The width of one column. A column with none shares the row with the others. */
export const COLUMN_SIZES = [
    'narrow',
    'one-quarter',
    'one-third',
    'half',
    'two-thirds',
    'three-quarters',
    'full',
] as const;
export type ColumnSize = (typeof COLUMN_SIZES)[number];

/** The Bulma parts, by the name of their node. */
export const BULMA_PARTS = [
    'box',
    'notification',
    'message',
    'button',
    'tags',
    'columns',
    'card',
] as const;
export type BulmaPart = (typeof BULMA_PARTS)[number];

export const MAX_COLUMN_GAP = 8;
export const MAX_COLUMNS = 12;
export const MAX_TAGS = 50;
export const MAX_TAG_LENGTH = 100;
export const MAX_CARD_FOOTER_LINKS = 3;
/** Bulma's title sizes are `is-1` to `is-6`. */
export const MAX_TITLE_SIZE = 6;
export const MAX_FOOTER_TEXT_LENGTH = 100;

export const MARKS = ['bold', 'italic', 'underline', 'strike', 'sup', 'sub', 'code'] as const;
export type Mark = (typeof MARKS)[number];

export const ALIGNMENTS = ['left', 'center', 'right', 'justify'] as const;
export type Alignment = (typeof ALIGNMENTS)[number];

export const LIST_KINDS = ['bulleted', 'numbered', 'checklist'] as const;
export type ListKind = (typeof LIST_KINDS)[number];

/** The marker styles a list may have, by its kind. A checklist has none. */
export const LIST_STYLES = {
    bulleted: ['disc', 'circle', 'square'],
    numbered: [
        'decimal',
        'lower-alpha',
        'upper-alpha',
        'lower-roman',
        'upper-roman',
        'lower-greek',
    ],
    checklist: [],
} as const satisfies Record<ListKind, readonly string[]>;
export type ListStyle = (typeof LIST_STYLES)['bulleted' | 'numbered'][number];

export const BORDER_STYLES = ['solid', 'dashed', 'dotted', 'double', 'none'] as const;
export type BorderStyle = (typeof BORDER_STYLES)[number];

export const TABLE_ALIGNMENTS = ['left', 'center', 'right'] as const;
export type TableAlignment = (typeof TABLE_ALIGNMENTS)[number];

export const VERTICAL_ALIGNMENTS = ['top', 'middle', 'bottom'] as const;
export type VerticalAlignment = (typeof VERTICAL_ALIGNMENTS)[number];

export const CELL_SCOPES = ['row', 'col'] as const;
export type CellScope = (typeof CELL_SCOPES)[number];

export interface TextNode {
    type: 'text';
    text: string;
    marks?: Mark[] | undefined;
    color?: string | undefined;
    background?: string | undefined;
    size?: string | undefined;
    font?: string | undefined;
    lineHeight?: number | undefined;
}
export interface BreakNode {
    type: 'break';
}
export interface ImageNode {
    type: 'image';
    src: string;
    alt?: string | undefined;
    width?: number | undefined;
    height?: number | undefined;
    /**
     * Where the editor's alignment buttons put the image, as a block on its own line.
     * An image that was never aligned has none and stays in the line of text.
     */
    align?: TableAlignment | undefined;
}
export interface AnchorNode {
    type: 'anchor';
    id: string;
}
export interface VideoNode {
    type: 'video';
    src: string;
    width?: number | undefined;
    height?: number | undefined;
    poster?: string | undefined;
}
export interface AudioNode {
    type: 'audio';
    src: string;
}
export type LinkContent = TextNode | BreakNode | ImageNode;
export interface LinkNode {
    type: 'link';
    href: string;
    title?: string | undefined;
    newTab?: boolean | undefined;
    content: LinkContent[];
}
/** A link drawn as a Bulma button, in a line of text. */
export interface ButtonNode {
    type: 'button';
    href: string;
    newTab: boolean;
    color: BulmaColor;
    size: BulmaSize;
    light: boolean;
    outlined: boolean;
    rounded: boolean;
    content: TextNode[];
}
export type Inline =
    TextNode | BreakNode | ImageNode | LinkNode | AnchorNode | VideoNode | AudioNode | ButtonNode;

export interface ParagraphNode {
    type: 'paragraph';
    align?: Alignment | undefined;
    indent?: number | undefined;
    /** Version 3: a larger paragraph, written as Bulma's `is-size-5`. */
    lead?: true | undefined;
    content: Inline[];
}
export interface HeadingNode {
    type: 'heading';
    level: 1 | 2 | 3 | 4 | 5 | 6;
    align?: Alignment | undefined;
    indent?: number | undefined;
    /** Version 3: Bulma's title size 1 to 6, written as `title is-<size>`. */
    size?: number | undefined;
    content: Inline[];
}
export interface QuoteNode {
    type: 'quote';
    content: Block[];
}
export interface CodeBlockNode {
    type: 'codeBlock';
    text: string;
}
export interface ListItem {
    checked?: boolean | undefined;
    content: Block[];
}
export interface ListNode {
    type: 'list';
    kind: ListKind;
    style?: ListStyle | undefined;
    items: ListItem[];
}
export interface TableCell {
    header?: boolean | undefined;
    scope?: CellScope | undefined;
    colspan?: number | undefined;
    rowspan?: number | undefined;
    align?: TableAlignment | undefined;
    valign?: VerticalAlignment | undefined;
    content: Block[];
}
export interface TableRow {
    cells: TableCell[];
}
export interface TableBorder {
    style?: BorderStyle | undefined;
    color?: string | undefined;
    width?: number | undefined;
}
export interface TableNode {
    type: 'table';
    width?: string | undefined;
    align?: TableAlignment | undefined;
    background?: string | undefined;
    border?: TableBorder | undefined;
    /** The padding of every cell, in pixels. The editor sets one value for the table. */
    padding?: number | undefined;
    rows: TableRow[];
}
export interface RuleNode {
    type: 'rule';
}
export interface BoxNode {
    type: 'box';
    content: Block[];
}
export interface NotificationNode {
    type: 'notification';
    color: BulmaColor;
    light: boolean;
    close: boolean;
    content: Block[];
}
export interface MessageNode {
    type: 'message';
    color: BulmaColor;
    size: BulmaSize;
    close: boolean;
    title?: Inline[] | undefined;
    content: Block[];
}
export interface TagItem {
    text: string;
    color: BulmaColor;
    light: boolean;
    rounded: boolean;
}
export interface TagsNode {
    type: 'tags';
    size: TagSize;
    items: TagItem[];
}
export interface ColumnNode {
    type: 'column';
    size?: ColumnSize | undefined;
    content: Block[];
}
export interface ColumnsNode {
    type: 'columns';
    /** Bulma's gap step, 0 to 8. With none the gap is Bulma's default. */
    gap?: number | undefined;
    vcentered: boolean;
    centered: boolean;
    from: ColumnsFrom;
    columns: ColumnNode[];
}
export interface CardImage {
    src: string;
    alt?: string | undefined;
}
export interface CardFooterLink {
    href: string;
    text: string;
    newTab: boolean;
}
export interface CardNode {
    type: 'card';
    image?: CardImage | undefined;
    title?: Inline[] | undefined;
    content: Block[];
    footer: CardFooterLink[];
}
export type BulmaBlock =
    BoxNode | NotificationNode | MessageNode | TagsNode | ColumnsNode | CardNode;
export type Block =
    | ParagraphNode
    | HeadingNode
    | QuoteNode
    | CodeBlockNode
    | ListNode
    | TableNode
    | RuleNode
    | BulmaBlock;

export interface Doc {
    version: DocVersion;
    content: Block[];
}

export interface DocLimits {
    /** Objects and arrays inside one another, counted on the raw value. */
    maxDepth: number;
    /** Objects in the whole document. */
    maxNodes: number;
    /** Characters in one text node or one code block. */
    maxTextLength: number;
    /** Characters in a link address or an image address that is not a data URL. */
    maxUrlLength: number;
    /** Characters in an image address that is a data URL. */
    maxDataImageLength: number;
    /**
     * Whether an image may hold its file in its address, as a data URL. With `false` a
     * document that holds one is refused and `htmlToDoc` leaves such an image out: for
     * a site that keeps its files under a media path and stores only their addresses.
     */
    allowDataImages: boolean;
}
export const DEFAULT_DOC_LIMITS: DocLimits = {
    maxDepth: 64,
    maxNodes: 20000,
    maxTextLength: MAX_TEXT_LENGTH,
    maxUrlLength: MAX_URL_LENGTH,
    maxDataImageLength: 2000000,
    allowDataImages: true,
};

/** A hex color, an rgb() or rgba() of plain numbers, or a color name. Nothing with a url. */
export const COLOR_PATTERN =
    /^(?:#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(?:,\s*(?:0|1|0?\.\d{1,3})\s*)?\)|[a-z]{3,24})$/i;
/** A number with a unit, or one of the CSS size keywords. */
export const SIZE_PATTERN =
    /^(?:\d{1,3}(?:\.\d{1,2})?(?:px|pt|em|rem|%)|xx-small|x-small|small|medium|large|x-large|xx-large|xxx-large|smaller|larger)$/;
/** One font family name. No quote, comma or semicolon, so it cannot end the style it is written in. */
export const FONT_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 -]{0,63}$/;
/** The id of an anchor. */
export const ANCHOR_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
/** The width of a table: a number with px or %. */
export const TABLE_WIDTH_PATTERN = /^\d{1,4}(?:\.\d{1,2})?(?:px|%)$/;

export const MAX_DIMENSION = 10000;
export const MAX_SPAN = 1000;
export const MAX_ALT_LENGTH = 1000;
export const MAX_TITLE_LENGTH = 300;
export const MAX_INDENT = 8;
export const MIN_LINE_HEIGHT = 0.5;
export const MAX_LINE_HEIGHT = 4;
export const MAX_BORDER_WIDTH = 20;
export const MAX_CELL_PADDING = 100;

/** A line height the document may hold: 0.5 to 4, at most two decimals. */
export function isLineHeight(value: number): boolean {
    return (
        Number.isFinite(value) &&
        value >= MIN_LINE_HEIGHT &&
        value <= MAX_LINE_HEIGHT &&
        Math.abs(value * 100 - Math.round(value * 100)) < 1e-9
    );
}

/**
 * The address of a video, an audio or a poster: `https:` or a relative address. Not
 * `http:`, not `data:`, not `blob:`, which a stored document cannot use, and not a
 * fragment.
 */
export function isMediaUrl(value: string): boolean {
    if (!isSafeUrl(value, { allowRelative: true })) return false;
    const read = asBrowserReads(value);
    if (/^https:\/\//i.test(read)) return true;
    return !/^[a-z][a-z\d+.-]*:/i.test(read) && !read.startsWith('#');
}

/**
 * Counts the raw value without recursion, so a document nested a hundred thousand deep is
 * refused here and never reaches the recursive schema.
 */
export function measureDoc(value: unknown, limits: DocLimits): string | null {
    let nodes = 0;
    const stack: Array<{ value: unknown; depth: number }> = [{ value, depth: 1 }];
    while (stack.length > 0) {
        const current = stack.pop();
        if (!current || typeof current.value !== 'object' || current.value === null) continue;
        if (current.depth > limits.maxDepth)
            return `the document is nested deeper than ${limits.maxDepth}`;
        if (!Array.isArray(current.value)) {
            nodes += 1;
            if (nodes > limits.maxNodes)
                return `the document has more than ${limits.maxNodes} nodes`;
        }
        for (const child of Object.values(current.value))
            stack.push({ value: child, depth: current.depth + 1 });
    }
    return null;
}

export function createDocSchema(overrides: Partial<DocLimits> = {}): z.ZodType<Doc> {
    return buildDocSchemas(overrides).checked;
}

/**
 * The document as JSON Schema (draft 2020-12), for a backend that is not written in
 * JavaScript. It holds the shape, the kinds of node, the closed lists of values and the
 * limits on lengths and numbers. It cannot hold the checks that are code: a safe address,
 * a Bulma part only in version 3, the depth and node count of the whole document, and a
 * scope only on a header cell. `parseDoc` makes those as well.
 */
export function docJsonSchema(overrides: Partial<DocLimits> = {}): Record<string, unknown> {
    return z.toJSONSchema(buildDocSchemas(overrides).shape, {
        io: 'input',
        unrepresentable: 'any',
    }) as Record<string, unknown>;
}

function buildDocSchemas(overrides: Partial<DocLimits>) {
    const limits: DocLimits = { ...DEFAULT_DOC_LIMITS, ...overrides };

    const color = z.string().max(64).regex(COLOR_PATTERN);
    const size = z.string().max(16).regex(SIZE_PATTERN);
    const dimension = z.int().min(1).max(MAX_DIMENSION);
    const span = z.int().min(1).max(MAX_SPAN);
    const alignment = z.enum(ALIGNMENTS);
    const indent = z.int().min(1).max(MAX_INDENT);
    const longText = z.string().max(limits.maxTextLength);

    const linkAddress = z
        .string()
        .max(limits.maxUrlLength)
        .refine((value) => isSafeUrl(value, { allowRelative: true }), {
            message: 'the address of a link is not one a link may have',
        });
    const imageAddress = z
        .string()
        .max(limits.maxDataImageLength)
        .refine(
            (value) =>
                isSafeUrl(value, {
                    allowRelative: true,
                    allowDataImage: limits.allowDataImages,
                }) &&
                (/^\s*data:/i.test(value) || value.length <= limits.maxUrlLength),
            { message: 'the address of an image is not one an image may have' },
        );
    const mediaAddress = z
        .string()
        .max(limits.maxUrlLength)
        .refine((value) => isMediaUrl(value), {
            message: 'the address of a video or an audio is https or relative',
        });

    const text = z.strictObject({
        type: z.literal('text'),
        text: longText,
        marks: z
            .array(z.enum(MARKS))
            .max(MARKS.length)
            .refine((marks) => new Set(marks).size === marks.length, {
                message: 'a mark is named twice',
            })
            .optional(),
        color: color.optional(),
        background: color.optional(),
        size: size.optional(),
        font: z.string().regex(FONT_PATTERN).optional(),
        lineHeight: z
            .number()
            .refine((value) => isLineHeight(value), {
                message: 'a line height is 0.5 to 4, with at most two decimals',
            })
            .optional(),
    });
    const lineBreak = z.strictObject({ type: z.literal('break') });
    const image = z.strictObject({
        type: z.literal('image'),
        src: imageAddress,
        alt: z.string().max(MAX_ALT_LENGTH).optional(),
        width: dimension.optional(),
        height: dimension.optional(),
        align: z.enum(TABLE_ALIGNMENTS).optional(),
    });
    const link = z.strictObject({
        type: z.literal('link'),
        href: linkAddress,
        title: z.string().max(MAX_TITLE_LENGTH).optional(),
        newTab: z.boolean().optional(),
        content: z.array(z.discriminatedUnion('type', [text, lineBreak, image])),
    });
    const anchor = z.strictObject({
        type: z.literal('anchor'),
        id: z.string().regex(ANCHOR_ID_PATTERN),
    });
    const video = z.strictObject({
        type: z.literal('video'),
        src: mediaAddress,
        width: dimension.optional(),
        height: dimension.optional(),
        poster: mediaAddress.optional(),
    });
    const audio = z.strictObject({ type: z.literal('audio'), src: mediaAddress });
    const bulmaColor = z.enum(BULMA_COLORS);
    const bulmaSize = z.enum(BULMA_SIZES);
    const button = z.strictObject({
        type: z.literal('button'),
        href: linkAddress,
        newTab: z.boolean(),
        color: bulmaColor,
        size: bulmaSize,
        light: z.boolean(),
        outlined: z.boolean(),
        rounded: z.boolean(),
        content: z.array(text),
    });
    const inline = z.discriminatedUnion('type', [
        text,
        lineBreak,
        image,
        link,
        anchor,
        video,
        audio,
        button,
    ]);

    const block: z.ZodType<Block> = z.lazy(() =>
        z.discriminatedUnion('type', [
            paragraph,
            heading,
            quote,
            codeBlock,
            list,
            table,
            rule,
            box,
            notification,
            message,
            tags,
            columns,
            card,
        ]),
    );
    const blocks = z.array(block);

    const box = z.strictObject({ type: z.literal('box'), content: blocks });
    const notification = z.strictObject({
        type: z.literal('notification'),
        color: bulmaColor,
        light: z.boolean(),
        close: z.boolean(),
        content: blocks,
    });
    const message = z.strictObject({
        type: z.literal('message'),
        color: bulmaColor,
        size: bulmaSize,
        close: z.boolean(),
        title: z.array(inline).optional(),
        content: blocks,
    });
    const tags = z.strictObject({
        type: z.literal('tags'),
        size: z.enum(TAG_SIZES),
        items: z
            .array(
                z.strictObject({
                    text: z.string().min(1).max(MAX_TAG_LENGTH),
                    color: bulmaColor,
                    light: z.boolean(),
                    rounded: z.boolean(),
                }),
            )
            .min(1)
            .max(MAX_TAGS),
    });
    const column = z.strictObject({
        type: z.literal('column'),
        size: z.enum(COLUMN_SIZES).optional(),
        content: blocks,
    });
    const columns = z.strictObject({
        type: z.literal('columns'),
        gap: z.int().min(0).max(MAX_COLUMN_GAP).optional(),
        vcentered: z.boolean(),
        centered: z.boolean(),
        from: z.enum(COLUMNS_FROM),
        columns: z.array(column).min(1).max(MAX_COLUMNS),
    });
    const card = z.strictObject({
        type: z.literal('card'),
        image: z
            .strictObject({ src: imageAddress, alt: z.string().max(MAX_ALT_LENGTH).optional() })
            .optional(),
        title: z.array(inline).optional(),
        content: blocks,
        footer: z
            .array(
                z.strictObject({
                    href: linkAddress,
                    text: z.string().min(1).max(MAX_FOOTER_TEXT_LENGTH),
                    newTab: z.boolean(),
                }),
            )
            .max(MAX_CARD_FOOTER_LINKS),
    });

    const paragraph = z.strictObject({
        type: z.literal('paragraph'),
        align: alignment.optional(),
        indent: indent.optional(),
        lead: z.literal(true).optional(),
        content: z.array(inline),
    });
    const heading = z.strictObject({
        type: z.literal('heading'),
        level: z.union([
            z.literal(1),
            z.literal(2),
            z.literal(3),
            z.literal(4),
            z.literal(5),
            z.literal(6),
        ]),
        align: alignment.optional(),
        indent: indent.optional(),
        size: z.int().min(1).max(MAX_TITLE_SIZE).optional(),
        content: z.array(inline),
    });
    const quote = z.strictObject({ type: z.literal('quote'), content: blocks });
    const codeBlock = z.strictObject({ type: z.literal('codeBlock'), text: longText });
    const list = z
        .strictObject({
            type: z.literal('list'),
            kind: z.enum(LIST_KINDS),
            style: z.enum([...LIST_STYLES.bulleted, ...LIST_STYLES.numbered]).optional(),
            items: z.array(z.strictObject({ checked: z.boolean().optional(), content: blocks })),
        })
        .refine(
            (value) =>
                value.style === undefined ||
                (LIST_STYLES[value.kind] as readonly string[]).includes(value.style),
            { message: 'the style is not one a list of this kind has', path: ['style'] },
        );
    const cell = z
        .strictObject({
            header: z.boolean().optional(),
            scope: z.enum(CELL_SCOPES).optional(),
            colspan: span.optional(),
            rowspan: span.optional(),
            align: z.enum(TABLE_ALIGNMENTS).optional(),
            valign: z.enum(VERTICAL_ALIGNMENTS).optional(),
            content: blocks,
        })
        .refine((value) => value.scope === undefined || value.header === true, {
            message: 'only a header cell has a scope',
            path: ['scope'],
        });
    const table = z.strictObject({
        type: z.literal('table'),
        width: z.string().regex(TABLE_WIDTH_PATTERN).optional(),
        align: z.enum(TABLE_ALIGNMENTS).optional(),
        background: color.optional(),
        border: z
            .strictObject({
                style: z.enum(BORDER_STYLES).optional(),
                color: color.optional(),
                width: z.int().min(0).max(MAX_BORDER_WIDTH).optional(),
            })
            .optional(),
        padding: z.int().min(0).max(MAX_CELL_PADDING).optional(),
        rows: z.array(z.strictObject({ cells: z.array(cell) })),
    });
    const rule = z.strictObject({ type: z.literal('rule') });

    const shape = z.strictObject({
        version: z.union([z.literal(1), z.literal(2), z.literal(3)]),
        content: blocks,
    });
    const doc = shape
        .refine((value) => value.version === 3 || !holdsBulmaPart(value.content), {
            message: 'a Bulma part, a heading size or a lead needs a document of version 3',
            path: ['version'],
        })
        // Every node of version 1 and 2 is a node of version 3, so the upgrade is the number.
        .transform((value): Doc => ({ version: DOC_VERSION, content: value.content }));

    const checked: z.ZodType<Doc> = z
        .unknown()
        .superRefine((value, context) => {
            const problem = measureDoc(value, limits);
            if (problem) context.addIssue({ code: 'custom', message: problem });
        })
        .pipe(doc);
    return { checked, shape };
}

const BULMA_BLOCK_TYPES = new Set<string>(BULMA_PARTS);

/**
 * Whether the blocks hold anything of version 3 anywhere: a Bulma part, a button inside a
 * line of text, a heading's `size` or a paragraph's `lead`.
 */
export function holdsBulmaPart(blocks: Block[]): boolean {
    const inlineHolds = (nodes: Inline[]): boolean => nodes.some((node) => node.type === 'button');
    return blocks.some((block) => {
        if (BULMA_BLOCK_TYPES.has(block.type)) return true;
        switch (block.type) {
            case 'paragraph':
                return block.lead !== undefined || inlineHolds(block.content);
            case 'heading':
                return block.size !== undefined || inlineHolds(block.content);
            case 'quote':
                return holdsBulmaPart(block.content);
            case 'list':
                return block.items.some((item) => holdsBulmaPart(item.content));
            case 'table':
                return block.rows.some((row) =>
                    row.cells.some((cell) => holdsBulmaPart(cell.content)),
                );
            default:
                return false;
        }
    });
}

/** The schema with the default limits. `createDocSchema` takes other limits. */
export const docSchema: z.ZodType<Doc> = createDocSchema();
