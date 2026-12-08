import { z } from 'zod';
import { isSafeUrl } from '../utils/url';

/**
 * The JSON form of what the editor holds. A site stores this, not HTML, and builds its
 * HTML from it with `docToHtml`. Every node is one of a closed set of kinds, and an
 * object with a key this file does not name is refused.
 */
export const DOC_VERSION = 1;

export const MARKS = ['bold', 'italic', 'underline', 'strike', 'sup', 'sub', 'code'] as const;
export type Mark = (typeof MARKS)[number];

export const ALIGNMENTS = ['left', 'center', 'right', 'justify'] as const;
export type Alignment = (typeof ALIGNMENTS)[number];

export const LIST_KINDS = ['bulleted', 'numbered', 'checklist'] as const;
export type ListKind = (typeof LIST_KINDS)[number];

export interface TextNode {
    type: 'text';
    text: string;
    marks?: Mark[] | undefined;
    color?: string | undefined;
    background?: string | undefined;
    size?: string | undefined;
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
}
export type LinkContent = TextNode | BreakNode | ImageNode;
export interface LinkNode {
    type: 'link';
    href: string;
    newTab?: boolean | undefined;
    content: LinkContent[];
}
export type Inline = TextNode | BreakNode | ImageNode | LinkNode;

export interface ParagraphNode {
    type: 'paragraph';
    align?: Alignment | undefined;
    content: Inline[];
}
export interface HeadingNode {
    type: 'heading';
    level: 1 | 2 | 3 | 4 | 5 | 6;
    align?: Alignment | undefined;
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
    items: ListItem[];
}
export interface TableCell {
    header?: boolean | undefined;
    colspan?: number | undefined;
    rowspan?: number | undefined;
    content: Block[];
}
export interface TableRow {
    cells: TableCell[];
}
export interface TableNode {
    type: 'table';
    rows: TableRow[];
}
export interface RuleNode {
    type: 'rule';
}
export type Block =
    ParagraphNode | HeadingNode | QuoteNode | CodeBlockNode | ListNode | TableNode | RuleNode;

export interface Doc {
    version: typeof DOC_VERSION;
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
}
export const DEFAULT_DOC_LIMITS: DocLimits = {
    maxDepth: 64,
    maxNodes: 20000,
    maxTextLength: 100000,
    maxUrlLength: 2048,
    maxDataImageLength: 2000000,
};

/** A hex color, an rgb() or rgba() of plain numbers, or a color name. Nothing with a url. */
export const COLOR_PATTERN =
    /^(?:#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(?:,\s*(?:0|1|0?\.\d{1,3})\s*)?\)|[a-z]{3,24})$/i;
/** A number with a unit, or one of the CSS size keywords. */
export const SIZE_PATTERN =
    /^(?:\d{1,3}(?:\.\d{1,2})?(?:px|pt|em|rem|%)|xx-small|x-small|small|medium|large|x-large|xx-large|xxx-large|smaller|larger)$/;

export const MAX_DIMENSION = 10000;
export const MAX_SPAN = 1000;
export const MAX_ALT_LENGTH = 1000;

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
                isSafeUrl(value, { allowRelative: true, allowDataImage: true }) &&
                (/^\s*data:/i.test(value) || value.length <= limits.maxUrlLength),
            { message: 'the address of an image is not one an image may have' },
        );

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
    });
    const lineBreak = z.strictObject({ type: z.literal('break') });
    const image = z.strictObject({
        type: z.literal('image'),
        src: imageAddress,
        alt: z.string().max(MAX_ALT_LENGTH).optional(),
        width: dimension.optional(),
        height: dimension.optional(),
    });
    const link = z.strictObject({
        type: z.literal('link'),
        href: linkAddress,
        newTab: z.boolean().optional(),
        content: z.array(z.discriminatedUnion('type', [text, lineBreak, image])),
    });
    const inline = z.discriminatedUnion('type', [text, lineBreak, image, link]);

    const block: z.ZodType<Block> = z.lazy(() =>
        z.discriminatedUnion('type', [paragraph, heading, quote, codeBlock, list, table, rule]),
    );
    const blocks = z.array(block);

    const paragraph = z.strictObject({
        type: z.literal('paragraph'),
        align: alignment.optional(),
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
        content: z.array(inline),
    });
    const quote = z.strictObject({ type: z.literal('quote'), content: blocks });
    const codeBlock = z.strictObject({ type: z.literal('codeBlock'), text: longText });
    const list = z.strictObject({
        type: z.literal('list'),
        kind: z.enum(LIST_KINDS),
        items: z.array(z.strictObject({ checked: z.boolean().optional(), content: blocks })),
    });
    const table = z.strictObject({
        type: z.literal('table'),
        rows: z.array(
            z.strictObject({
                cells: z.array(
                    z.strictObject({
                        header: z.boolean().optional(),
                        colspan: span.optional(),
                        rowspan: span.optional(),
                        content: blocks,
                    }),
                ),
            }),
        ),
    });
    const rule = z.strictObject({ type: z.literal('rule') });

    const doc = z.strictObject({ version: z.literal(DOC_VERSION), content: blocks });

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
