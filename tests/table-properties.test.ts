// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { applyTableProperties } from '../src/commands/tableCommands';
import { htmlToDoc } from '../src/doc';

/** An editor root with a table of one row, and the caret in its first cell. */
function editorWithTable(): { root: HTMLElement; table: HTMLTableElement } {
    document.body.innerHTML =
        '<div contenteditable="true"><table><tbody><tr><td>a</td><td>b</td></tr></tbody></table></div>';
    const root = document.body.firstElementChild as HTMLElement;
    const table = root.querySelector('table');
    const cell = root.querySelector('td');
    if (!table || !cell) throw new Error('the table was not built');
    const range = document.createRange();
    range.selectNodeContents(cell);
    range.collapse(true);
    const selection = window.getSelection();
    if (!selection) throw new Error('there is no selection here');
    selection.removeAllRanges();
    selection.addRange(range);
    return { root, table };
}

function paddings(table: HTMLTableElement): string[] {
    return Array.from(table.querySelectorAll<HTMLElement>('td,th')).map(
        (cell) => cell.style.padding,
    );
}

const VALUES = {
    width: '80%',
    borderStyle: 'solid',
    borderColor: '#ff0000',
    backgroundColor: '#ffffff',
    alignment: 'left',
};

describe('Table properties: Cell padding and Border width', () => {
    it('finds the table of the caret', () => {
        // Without it, applyTableProperties returns false and no test below reads a style.
        const { root } = editorWithTable();
        expect(
            applyTableProperties(root, { ...VALUES, borderWidth: '1px', cellPadding: '8px' }),
        ).toBe(true);
    });

    it('takes a number typed with no unit as pixels', () => {
        const { root, table } = editorWithTable();
        applyTableProperties(root, { ...VALUES, borderWidth: '2', cellPadding: ' 12 ' });
        expect(table.style.borderWidth).toBe('2px');
        expect(paddings(table)).toEqual(['12px', '12px']);
    });

    it('gives the document both fields from a number typed with no unit', () => {
        const { root } = editorWithTable();
        applyTableProperties(root, { ...VALUES, borderWidth: '2', cellPadding: '12' });
        const table = htmlToDoc(root.innerHTML).content[0];
        if (!table || table.type !== 'table') throw new Error('the document has no table');
        expect(table.border?.width).toBe(2);
        expect(table.padding).toBe(12);
    });

    it('leaves a value with a unit as typed, and an empty one clears the style', () => {
        const { root, table } = editorWithTable();
        applyTableProperties(root, { ...VALUES, borderWidth: '3px', cellPadding: '1em' });
        expect(table.style.borderWidth).toBe('3px');
        expect(paddings(table)).toEqual(['1em', '1em']);
        applyTableProperties(root, { ...VALUES, borderWidth: '', cellPadding: '' });
        expect(table.style.borderWidth).toBe('');
        expect(paddings(table)).toEqual(['', '']);
    });
});
