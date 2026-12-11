import {
    createDocSchema,
    docSchema,
    type Block,
    type BulmaColor,
    type BulmaSize,
    type ButtonNode,
    type CardNode,
    type ColumnsNode,
    type DocLimits,
    type MessageNode,
    type NotificationNode,
    type TagsNode,
    type ImageNode,
    type Inline,
    type LinkContent,
    type Mark,
    type TableCell,
    type TableNode,
    type TextNode,
} from './schema';
import { ANCHOR_PREFIX, INDENT_STEP, anchorIds } from './walk';

const MARK_TAGS: Record<Mark, string> = {
    bold: 'strong',
    italic: 'em',
    underline: 'u',
    strike: 's',
    sup: 'sup',
    sub: 'sub',
    code: 'code',
};
const MARK_ORDER: Mark[] = ['bold', 'italic', 'underline', 'strike', 'sup', 'sub', 'code'];

/** Escapes a value for an element's text and for a quoted attribute alike. */
export function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function attribute(name: string, value: string | number): string {
    return ` ${name}="${escapeHtml(String(value))}"`;
}

/** A style attribute of the declarations that are not empty, or nothing. */
function styleAttribute(declarations: string[]): string {
    const style = declarations.filter(Boolean).join(';');
    return style ? attribute('style', style) : '';
}

/**
 * A family name as CSS reads it. A name whose every word starts with a letter is written
 * bare, so `serif` stays the generic family; any other is quoted.
 */
function fontFamily(font: string): string {
    return /^[A-Za-z][A-Za-z0-9-]*(?: [A-Za-z][A-Za-z0-9-]*)*$/.test(font) ? font : `'${font}'`;
}

function textToHtml(node: TextNode): string {
    let html = escapeHtml(node.text);
    const marks = node.marks ?? [];
    for (const mark of [...MARK_ORDER].reverse()) {
        if (marks.includes(mark)) html = `<${MARK_TAGS[mark]}>${html}</${MARK_TAGS[mark]}>`;
    }
    const style = styleAttribute([
        node.color ? `color:${node.color}` : '',
        node.background ? `background-color:${node.background}` : '',
        node.size ? `font-size:${node.size}` : '',
        node.font ? `font-family:${fontFamily(node.font)}` : '',
        node.lineHeight ? `line-height:${node.lineHeight}` : '',
    ]);
    return style ? `<span${style}>${html}</span>` : html;
}

/**
 * What keeps an image at its own ratio on any page. Without `height:auto` a page that
 * narrows images squashes one that has a `height` attribute, and two stored numbers of
 * the wrong ratio stretch it. The `width` and `height` attributes are still written, so
 * a browser reserves the space before the picture loads.
 */
const IMAGE_RATIO = ['max-width:100%', 'height:auto'];

/**
 * The style of an image. An aligned image gets what the editor's alignment buttons
 * write, a block with its side margins, so the editor and `htmlToDoc` read the page's
 * HTML back as the same alignment.
 */
function imageStyle(align: ImageNode['align']): string {
    const margins =
        align === 'center'
            ? ['display:block', 'margin-left:auto', 'margin-right:auto']
            : align === 'right'
              ? ['display:block', 'margin-left:auto', 'margin-right:0']
              : align === 'left'
                ? ['display:block', 'margin-left:0', 'margin-right:auto']
                : [];
    return styleAttribute([...margins, ...IMAGE_RATIO]);
}

/**
 * A class attribute of the names that are not empty. Every name comes from the fixed
 * lists of the schema, never from the document's text.
 */
function classAttribute(names: string[]): string {
    return attribute('class', names.filter(Boolean).join(' '));
}

function colorClass(color: BulmaColor): string {
    return color === 'default' ? '' : `is-${color}`;
}

function sizeClass(size: BulmaSize): string {
    return size === 'normal' ? '' : `is-${size}`;
}

/** The close button of a notification or a message. It carries no script of its own. */
export const CLOSE_BUTTON = '<button class="delete" type="button" aria-label="Close"></button>';

/** A link's address, with the anchor's prefix when it points at an anchor of this document. */
function linkHref(href: string, anchors: Set<string>): string {
    const target = href.startsWith('#') ? href.slice(1) : null;
    return target !== null && anchors.has(target) ? `#${ANCHOR_PREFIX}${target}` : href;
}

const NEW_TAB = ' target="_blank" rel="noopener noreferrer"';

function buttonToHtml(node: ButtonNode, anchors: Set<string>): string {
    return (
        `<a${classAttribute([
            'button',
            colorClass(node.color),
            sizeClass(node.size),
            node.light ? 'is-light' : '',
            node.outlined ? 'is-outlined' : '',
            node.rounded ? 'is-rounded' : '',
        ])}${attribute('href', linkHref(node.href, anchors))}${node.newTab ? NEW_TAB : ''}>` +
        `${node.content.map(textToHtml).join('')}</a>`
    );
}

function inlineToHtml(node: Inline | LinkContent, anchors: Set<string>): string {
    switch (node.type) {
        case 'text':
            return textToHtml(node);
        case 'break':
            return '<br>';
        case 'image':
            return (
                `<img${attribute('src', node.src)}${attribute('alt', node.alt ?? '')}` +
                (node.width ? attribute('width', node.width) : '') +
                (node.height ? attribute('height', node.height) : '') +
                imageStyle(node.align) +
                '>'
            );
        case 'link':
            // A link to an anchor of this document follows the anchor's prefix.
            return (
                `<a${attribute('href', linkHref(node.href, anchors))}` +
                (node.title ? attribute('title', node.title) : '') +
                (node.newTab ? NEW_TAB : '') +
                `>${node.content.map((child) => inlineToHtml(child, anchors)).join('')}</a>`
            );
        case 'button':
            return buttonToHtml(node, anchors);
        case 'anchor':
            return `<a${attribute('id', `${ANCHOR_PREFIX}${node.id}`)}></a>`;
        case 'video':
            return (
                `<video${attribute('src', node.src)}` +
                (node.width ? attribute('width', node.width) : '') +
                (node.height ? attribute('height', node.height) : '') +
                (node.poster ? attribute('poster', node.poster) : '') +
                ' controls></video>'
            );
        case 'audio':
            return `<audio${attribute('src', node.src)} controls></audio>`;
    }
}

function blockStyle(align: string | undefined, indent: number | undefined): string {
    return styleAttribute([
        align ? `text-align:${align}` : '',
        indent ? `margin-left:${indent * INDENT_STEP}px` : '',
    ]);
}

function tableStyle(node: TableNode): string {
    const margins =
        node.align === 'center'
            ? 'margin-left:auto;margin-right:auto'
            : node.align === 'right'
              ? 'margin-left:auto;margin-right:0'
              : node.align === 'left'
                ? 'margin-left:0;margin-right:auto'
                : '';
    return styleAttribute([
        node.width ? `width:${node.width}` : '',
        node.border?.style ? `border-style:${node.border.style}` : '',
        node.border?.color ? `border-color:${node.border.color}` : '',
        node.border?.width !== undefined ? `border-width:${node.border.width}px` : '',
        node.background ? `background-color:${node.background}` : '',
        margins,
    ]);
}

function cellToHtml(cell: TableCell, padding: number | undefined, anchors: Set<string>): string {
    const tag = cell.header ? 'th' : 'td';
    return (
        `<${tag}` +
        (cell.header && cell.scope ? attribute('scope', cell.scope) : '') +
        (cell.colspan ? attribute('colspan', cell.colspan) : '') +
        (cell.rowspan ? attribute('rowspan', cell.rowspan) : '') +
        styleAttribute([
            cell.align ? `text-align:${cell.align}` : '',
            cell.valign ? `vertical-align:${cell.valign}` : '',
            padding !== undefined ? `padding:${padding}px` : '',
        ]) +
        `>${cell.content.map((block) => blockToHtml(block, anchors)).join('')}</${tag}>`
    );
}

function notificationToHtml(node: NotificationNode, inner: string): string {
    return (
        `<div${classAttribute(['notification', colorClass(node.color), node.light ? 'is-light' : ''])}>` +
        `${node.close ? CLOSE_BUTTON : ''}${inner}</div>`
    );
}

function messageToHtml(node: MessageNode, title: string, inner: string): string {
    const header =
        node.title || node.close
            ? `<div class="message-header">${node.title ? `<p>${title}</p>` : ''}${
                  node.close ? CLOSE_BUTTON : ''
              }</div>`
            : '';
    return (
        `<article${classAttribute(['message', colorClass(node.color), sizeClass(node.size)])}>` +
        `${header}<div class="message-body">${inner}</div></article>`
    );
}

function tagsToHtml(node: TagsNode): string {
    const items = node.items
        .map(
            (item) =>
                `<span${classAttribute([
                    'tag',
                    colorClass(item.color),
                    item.light ? 'is-light' : '',
                    item.rounded ? 'is-rounded' : '',
                ])}>${escapeHtml(item.text)}</span>`,
        )
        .join('');
    const size = node.size === 'normal' ? '' : `are-${node.size}`;
    return `<div${classAttribute(['tags', size])}>${items}</div>`;
}

function columnsToHtml(node: ColumnsNode, column: (content: Block[]) => string): string {
    const columns = node.columns
        .map(
            (item) =>
                `<div${classAttribute(['column', item.size ? `is-${item.size}` : ''])}>${column(
                    item.content,
                )}</div>`,
        )
        .join('');
    return `<div${classAttribute([
        'columns',
        node.gap !== undefined ? `is-${node.gap}` : '',
        node.vcentered ? 'is-vcentered' : '',
        node.centered ? 'is-centered' : '',
        node.from === 'tablet' ? '' : `is-${node.from}`,
    ])}>${columns}</div>`;
}

function cardToHtml(node: CardNode, title: string, inner: string, anchors: Set<string>): string {
    const image = node.image
        ? `<div class="card-image"><figure class="image"><img${attribute(
              'src',
              node.image.src,
          )}${attribute('alt', node.image.alt ?? '')}></figure></div>`
        : '';
    const header = node.title
        ? `<header class="card-header"><p class="card-header-title">${title}</p></header>`
        : '';
    const footer =
        node.footer.length > 0
            ? `<footer class="card-footer">${node.footer
                  .map(
                      (item) =>
                          `<a class="card-footer-item"${attribute(
                              'href',
                              linkHref(item.href, anchors),
                          )}${item.newTab ? NEW_TAB : ''}>${escapeHtml(item.text)}</a>`,
                  )
                  .join('')}</footer>`
            : '';
    return (
        `<div class="card">${image}${header}` +
        `<div class="card-content"><div class="content">${inner}</div></div>${footer}</div>`
    );
}

function blockToHtml(node: Block, anchors: Set<string>): string {
    const inline = (content: Inline[]): string =>
        content.map((child) => inlineToHtml(child, anchors)).join('');
    const blocks = (content: Block[]): string =>
        content.map((child) => blockToHtml(child, anchors)).join('');
    switch (node.type) {
        case 'paragraph':
            return `<p${blockStyle(node.align, node.indent)}>${inline(node.content)}</p>`;
        case 'heading':
            return `<h${node.level}${blockStyle(node.align, node.indent)}>${inline(
                node.content,
            )}</h${node.level}>`;
        case 'quote':
            return `<blockquote>${blocks(node.content)}</blockquote>`;
        case 'codeBlock':
            return `<pre><code>${escapeHtml(node.text)}</code></pre>`;
        case 'rule':
            return '<hr>';
        case 'list': {
            const tag = node.kind === 'numbered' ? 'ol' : 'ul';
            const checklist = node.kind === 'checklist';
            // The data attributes are the editor's own marks for a checklist, so the
            // editor reads this HTML back as one.
            const items = node.items
                .map((item) => {
                    const box = checklist
                        ? `<input type="checkbox" data-erag-checklist-checkbox="true" disabled${
                              item.checked ? ' checked' : ''
                          }>`
                        : '';
                    const mark = checklist ? ' data-erag-checklist-item="true"' : '';
                    // An item that holds only a list is an indented list: it has no
                    // text of its own, so it gets no marker of its own.
                    const onlyList =
                        !checklist && item.content.length === 1 && item.content[0]?.type === 'list';
                    const bare = onlyList ? styleAttribute(['list-style-type:none']) : '';
                    return `<li${mark}${bare}>${box}${blocks(item.content)}</li>`;
                })
                .join('');
            const style = styleAttribute([node.style ? `list-style-type:${node.style}` : '']);
            return `<${tag}${checklist ? ' data-erag-checklist="true"' : ''}${style}>${items}</${tag}>`;
        }
        case 'table': {
            const rows = node.rows
                .map(
                    (row) =>
                        `<tr>${row.cells
                            .map((cell) => cellToHtml(cell, node.padding, anchors))
                            .join('')}</tr>`,
                )
                .join('');
            return `<table${tableStyle(node)}><tbody>${rows}</tbody></table>`;
        }
        case 'box':
            return `<div class="box">${blocks(node.content)}</div>`;
        case 'notification':
            return notificationToHtml(node, blocks(node.content));
        case 'message':
            return messageToHtml(node, inline(node.title ?? []), blocks(node.content));
        case 'tags':
            return tagsToHtml(node);
        case 'columns':
            return columnsToHtml(node, blocks);
        case 'card':
            return cardToHtml(node, inline(node.title ?? []), blocks(node.content), anchors);
    }
}

/**
 * Builds HTML from a document. It needs no DOM, so it runs on a server. The value is
 * checked against the schema first and a document that fails it throws: nothing reaches
 * the HTML that the schema did not pass, every text is escaped, and an element carries
 * only the attributes written here.
 */
export function docToHtml(value: unknown, limits?: Partial<DocLimits>): string {
    const doc = (limits ? createDocSchema(limits) : docSchema).parse(value);
    const anchors = anchorIds(doc.content);
    return doc.content.map((block) => blockToHtml(block, anchors)).join('');
}
