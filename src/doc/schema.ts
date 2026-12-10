import { z } from 'zod';
import { MAX_TEXT_LENGTH, MAX_URL_LENGTH } from '../constants/docLimits';
import { asBrowserReads, isSafeUrl } from '../utils/url';

/**
 * The JSON form of what the editor holds. A site stores this, not HTML, and builds its
 * HTML from it with `docToHtml`. Every node is one of a closed set of kinds, and an
 * object with a key this file does not name is refused.
 *
 * Version 2 adds a field for each editor control that version 1 dropped. The schema
 * passes both numbers; `htmlToDoc` writes the newest.
 */
export const DOC_VERSION = 2;
export const DOC_VERSIONS = [1, 2] as const;
export type DocVersion = (typeof DOC_VERSIONS)[number];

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
export type Inline =
    TextNode | BreakNode | ImageNode | LinkNode | AnchorNode | VideoNode | AudioNode;

export interface ParagraphNode {
    type: 'paragraph';
    align?: Alignment | undefined;
    indent?: number | undefined;
    content: Inline[];
}
export interface HeadingNode {
    type: 'heading';
    level: 1 | 2 | 3 | 4 | 5 | 6;
    align?: Alignment | undefined;
    indent?: number | undefined;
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
export type Block =
    ParagraphNode | HeadingNode | QuoteNode | CodeBlockNode | ListNode | TableNode | RuleNode;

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
    const inline = z.discriminatedUnion('type', [
        text,
        lineBreak,
        image,
        link,
        anchor,
        video,
        audio,
    ]);

    const block: z.ZodType<Block> = z.lazy(() =>
        z.discriminatedUnion('type', [paragraph, heading, quote, codeBlock, list, table, rule]),
    );
    const blocks = z.array(block);

    const paragraph = z.strictObject({
        type: z.literal('paragraph'),
        align: alignment.optional(),
        indent: indent.optional(),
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

    const doc = z.strictObject({
        version: z.union([z.literal(1), z.literal(2)]),
        content: blocks,
    });

    return z
        .unknown()
        .superRefine((value, context) => {
            const problem = measureDoc(value, limits);
            if (problem) context.addIssue({ code: 'custom', message: problem });
        })
        .pipe(doc);
}

/** The schema with the default limits. `createDocSchema` takes other limits. */
export const docSchema: z.ZodType<Doc> = createDocSchema();
