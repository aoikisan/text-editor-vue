import {
    createDocSchema,
    docSchema,
    type Block,
    type DocLimits,
    type Inline,
    type LinkContent,
    type Mark,
    type TextNode,
} from './schema';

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

function textToHtml(node: TextNode): string {
    let html = escapeHtml(node.text);
    const marks = node.marks ?? [];
    for (const mark of [...MARK_ORDER].reverse()) {
        if (marks.includes(mark)) html = `<${MARK_TAGS[mark]}>${html}</${MARK_TAGS[mark]}>`;
    }
    const style = [
        node.color ? `color:${node.color}` : '',
        node.background ? `background-color:${node.background}` : '',
        node.size ? `font-size:${node.size}` : '',
    ]
        .filter(Boolean)
        .join(';');
    return style ? `<span${attribute('style', style)}>${html}</span>` : html;
}

function inlineToHtml(node: Inline | LinkContent): string {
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
                '>'
            );
        case 'link':
            return (
                `<a${attribute('href', node.href)}` +
                (node.newTab ? ' target="_blank" rel="noopener noreferrer"' : '') +
                `>${node.content.map(inlineToHtml).join('')}</a>`
            );
    }
}

function alignment(align: string | undefined): string {
    return align ? attribute('style', `text-align:${align}`) : '';
}

function blockToHtml(node: Block): string {
    switch (node.type) {
        case 'paragraph':
            return `<p${alignment(node.align)}>${node.content.map(inlineToHtml).join('')}</p>`;
        case 'heading':
            return `<h${node.level}${alignment(node.align)}>${node.content
                .map(inlineToHtml)
                .join('')}</h${node.level}>`;
        case 'quote':
            return `<blockquote>${node.content.map(blockToHtml).join('')}</blockquote>`;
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
                    return `<li${mark}>${box}${item.content.map(blockToHtml).join('')}</li>`;
                })
                .join('');
            return `<${tag}${checklist ? ' data-erag-checklist="true"' : ''}>${items}</${tag}>`;
        }
        case 'table': {
            const rows = node.rows
                .map((row) => {
                    const cells = row.cells
                        .map((cell) => {
                            const tag = cell.header ? 'th' : 'td';
                            return (
                                `<${tag}` +
                                (cell.colspan ? attribute('colspan', cell.colspan) : '') +
                                (cell.rowspan ? attribute('rowspan', cell.rowspan) : '') +
                                `>${cell.content.map(blockToHtml).join('')}</${tag}>`
                            );
                        })
                        .join('');
                    return `<tr>${cells}</tr>`;
                })
                .join('');
            return `<table><tbody>${rows}</tbody></table>`;
        }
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
    return doc.content.map(blockToHtml).join('');
}
