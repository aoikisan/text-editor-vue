import { closestElement } from '../utils/dom';
import { withPixels } from '../utils/units';
import type { CellPropertiesValue, TablePropertiesValue } from '../types';

export function executeTableCommand(root: HTMLElement, id: string): boolean {
    const cell = closestElement(root, 'td') ?? closestElement(root, 'th');
    const row = cell?.parentElement as HTMLTableRowElement | null;
    const table = closestElement(root, 'table');
    if (!table || !cell || !row) return false;
    if (id === 'deleteTable') {
        table.remove();
        return true;
    }
    if (id === 'deleteRow') {
        row.remove();
        return true;
    }
    if (id === 'rowBefore' || id === 'rowAfter') {
        const clone = emptyRow(row);
        row.parentElement?.insertBefore(clone, id === 'rowBefore' ? row : row.nextSibling);
        return true;
    }
    const index = cell.cellIndex;
    if (id === 'columnBefore' || id === 'columnAfter') {
        for (const currentRow of [...table.rows])
            currentRow.insertCell(index + (id === 'columnAfter' ? 1 : 0)).innerHTML = '<br>';
        return true;
    }
    if (id === 'deleteColumn') {
        for (const currentRow of [...table.rows])
            if (currentRow.cells[index]) currentRow.deleteCell(index);
        return true;
    }
    if (id === 'mergeCells') return mergeWithNextCell(cell);
    if (id === 'splitCell') return splitCell(table, cell);
    if (id === 'cellProperties') {
        cell.toggleAttribute('data-erag-selected');
        return true;
    }
    return false;
}
/** Splits a cell that spans columns into two, and one that spans rows as below. */
function splitCell(table: HTMLTableElement, cell: HTMLTableCellElement): boolean {
    if (cell.colSpan > 1) {
        cell.colSpan -= 1;
        const next = document.createElement(cell.tagName.toLowerCase());
        next.innerHTML = '<br>';
        cell.after(next);
        return true;
    }
    return cell.rowSpan > 1 ? splitRowSpan(table, cell) : false;
}
function mergeWithNextCell(cell: HTMLTableCellElement): boolean {
    const next = cell.nextElementSibling;
    if (!(next instanceof HTMLTableCellElement)) return false;
    if (next.textContent?.trim()) {
        if (cell.textContent?.trim()) cell.append(document.createElement('br'));
        else cell.replaceChildren();
        cell.append(...next.childNodes);
    }
    cell.colSpan += next.colSpan;
    next.remove();
    return true;
}
/** The column each cell of the table starts in, with the spans of the cells before it. */
function columnStarts(table: HTMLTableElement): Map<HTMLTableCellElement, number> {
    const starts = new Map<HTMLTableCellElement, number>();
    const taken: boolean[][] = [];
    [...table.rows].forEach((row, rowIndex) => {
        let column = 0;
        for (const cell of [...row.cells]) {
            while (taken[rowIndex]?.[column]) column += 1;
            starts.set(cell, column);
            for (let down = 0; down < cell.rowSpan; down += 1) {
                const line = (taken[rowIndex + down] ??= []);
                for (let across = 0; across < cell.colSpan; across += 1)
                    line[column + across] = true;
            }
            column += cell.colSpan;
        }
    });
    return starts;
}
/**
 * Splits a cell that spans rows: it gives up its last row, and a new empty cell of the
 * same width takes that place in the row below.
 */
function splitRowSpan(table: HTMLTableElement, cell: HTMLTableCellElement): boolean {
    const row = cell.parentElement as HTMLTableRowElement;
    const target = table.rows.item(row.rowIndex + cell.rowSpan - 1);
    if (!target) return false;
    const starts = columnStarts(table);
    const column = starts.get(cell) ?? 0;
    const next = document.createElement(cell.tagName.toLowerCase()) as HTMLTableCellElement;
    next.innerHTML = '<br>';
    if (cell.colSpan > 1) next.colSpan = cell.colSpan;
    const after = [...target.cells].find((other) => (starts.get(other) ?? 0) > column);
    target.insertBefore(next, after ?? null);
    cell.rowSpan -= 1;
    return true;
}
function emptyRow(source: HTMLTableRowElement): HTMLTableRowElement {
    const row = document.createElement('tr');
    for (const sourceCell of [...source.cells]) {
        const cell = document.createElement(sourceCell.tagName.toLowerCase());
        cell.innerHTML = '<br>';
        row.append(cell);
    }
    return row;
}

export function applyTableProperties(root: HTMLElement, values: Record<string, string>): boolean {
    const table = closestElement(root, 'table');
    if (!table) return false;
    // Only a property the values name is written. The dialog names the ones that were
    // changed in it, so its defaults (a white background, a border color) are not
    // stored on a table where nobody chose them.
    if ('width' in values) table.style.width = values.width || '';
    if ('borderWidth' in values) table.style.borderWidth = withPixels(values.borderWidth);
    if ('borderStyle' in values) table.style.borderStyle = values.borderStyle || '';
    if ('borderColor' in values) table.style.borderColor = values.borderColor || '';
    if ('backgroundColor' in values) table.style.backgroundColor = values.backgroundColor || '';
    if ('alignment' in values) {
        table.style.marginLeft =
            values.alignment === 'center' ? 'auto' : values.alignment === 'right' ? 'auto' : '0';
        table.style.marginRight =
            values.alignment === 'left' ? 'auto' : values.alignment === 'center' ? 'auto' : '0';
    }
    if ('cellPadding' in values) {
        const padding = withPixels(values.cellPadding);
        for (const cell of table.querySelectorAll<HTMLElement>('td,th'))
            cell.style.padding = padding;
    }
    return true;
}

/** The properties of the dialog whose value differs from the one it opened with. */
export function changedTableProperties(
    initial: TablePropertiesValue,
    form: TablePropertiesValue,
): Record<string, string> {
    const changed: Record<string, string> = {};
    for (const key of Object.keys(form) as (keyof TablePropertiesValue)[])
        if (form[key] !== initial[key]) changed[key] = form[key];
    return changed;
}

export function getTableProperties(
    root: HTMLElement | null,
    range: Range | null,
): TablePropertiesValue {
    const table = root ? (selectedCell(root, range)?.closest('table') ?? null) : null;
    const style = table?.style;
    const centered = style?.marginLeft === 'auto' && style.marginRight === 'auto';
    return {
        width: style?.width || '100%',
        cellPadding: table?.querySelector<HTMLElement>('td,th')?.style.padding || '8px',
        borderWidth: style?.borderWidth || '1px',
        borderStyle: style?.borderStyle || 'solid',
        borderColor: hexColor(style?.borderColor) || '#d9dce1',
        backgroundColor: hexColor(style?.backgroundColor) || '#ffffff',
        alignment: centered ? 'center' : style?.marginLeft === 'auto' ? 'right' : 'left',
    };
}

/** Color inputs only accept `#rrggbb`, while inline styles read back as `rgb(...)`. */
function hexColor(value: string | undefined): string {
    if (!value) return '';
    if (/^#[\da-f]{6}$/i.test(value)) return value;
    const channels = value.match(/\d+/g)?.slice(0, 3).map(Number);
    if (channels?.length !== 3) return '';
    return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

export function getCellProperties(
    root: HTMLElement | null,
    range: Range | null,
): CellPropertiesValue {
    const cell = root ? selectedCell(root, range) : null;

    return {
        target: 'cell',
        cellType: cell?.tagName.toLowerCase() === 'th' ? 'th' : 'td',
        scope:
            cell?.getAttribute('scope') === 'row'
                ? 'row'
                : cell?.getAttribute('scope') === 'col'
                  ? 'col'
                  : '',
        horizontalAlign:
            cell?.style.textAlign === 'left' ||
            cell?.style.textAlign === 'center' ||
            cell?.style.textAlign === 'right'
                ? cell.style.textAlign
                : '',
        verticalAlign:
            cell?.style.verticalAlign === 'top' ||
            cell?.style.verticalAlign === 'middle' ||
            cell?.style.verticalAlign === 'bottom'
                ? cell.style.verticalAlign
                : '',
    };
}

export function applyCellProperties(
    root: HTMLElement,
    range: Range | null,
    values: CellPropertiesValue,
): boolean {
    const currentCell = selectedCell(root, range);
    const table = closestElement(root, 'table', range);
    if (!currentCell || !table) return false;

    const cells =
        values.target === 'first-row' ? [...(table.rows.item(0)?.cells ?? [])] : [currentCell];
    if (cells.length === 0) return false;

    for (const cell of cells) {
        const updatedCell = replaceCellType(cell, values.cellType);
        updatedCell.style.textAlign = values.horizontalAlign;
        updatedCell.style.verticalAlign = values.verticalAlign;
        if (values.cellType === 'th' && values.scope) {
            updatedCell.setAttribute('scope', values.scope);
        } else {
            updatedCell.removeAttribute('scope');
        }
    }

    return true;
}

function selectedCell(root: HTMLElement, range: Range | null): HTMLTableCellElement | null {
    return closestElement(root, 'td', range) ?? closestElement(root, 'th', range);
}

function replaceCellType(
    cell: HTMLTableCellElement,
    cellType: CellPropertiesValue['cellType'],
): HTMLTableCellElement {
    if (cell.tagName.toLowerCase() === cellType) return cell;

    const replacement = document.createElement(cellType);
    for (const attribute of [...cell.attributes]) {
        replacement.setAttribute(attribute.name, attribute.value);
    }
    while (cell.firstChild) replacement.append(cell.firstChild);
    cell.replaceWith(replacement);

    return replacement;
}

export function navigateTableCell(root: HTMLElement, backwards: boolean): boolean {
    const cell = closestElement(root, 'td') ?? closestElement(root, 'th');
    const table = closestElement(root, 'table');
    if (!cell || !table) return false;
    const cells = [...table.querySelectorAll<HTMLElement>('td,th')];
    const index = cells.indexOf(cell);
    let next = cells[index + (backwards ? -1 : 1)];
    // The key stays in the table at both ends: Shift+Tab in the first cell does
    // nothing, and Tab in the last cell adds a row and goes to its first cell.
    if (!next && backwards) return true;
    if (!next) {
        const lastRow = table.rows.item(table.rows.length - 1);
        if (!lastRow) return true;
        const added = emptyRow(lastRow);
        lastRow.after(added);
        next = added.cells.item(0) ?? undefined;
    }
    if (!next) return true;
    const range = document.createRange();
    range.selectNodeContents(next);
    range.collapse(true);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    next.scrollIntoView({ block: 'nearest' });
    return true;
}
