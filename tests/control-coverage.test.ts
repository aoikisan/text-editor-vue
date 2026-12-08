// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { htmlToDoc } from '../src/doc';
import { buildControlList, serializeControlList, type ControlList } from './controls/build-list';

/**
 * Control coverage. `controls/controls.json` is the list of the editor's controls,
 * generated from the configuration and the dialogs; `controls/cases.json` holds, for
 * each control, what was entered, the HTML the editor wrote for it in a browser and the
 * document made of that HTML. The page in `controls/page` reads the two middle columns;
 * these tests hold the rest: that the list is current, that no control is without a
 * case, and that each case's verdict is true of its document.
 */

type Verdict = 'kept' | 'dropped' | 'not content';
interface Case {
    /** What the page read: the editor's HTML after the control was used. */
    editorWrites?: string;
    /** The document the browser made of that HTML; null when it made none. */
    document?: unknown;
    /** What was on the screen afterwards: a dialog, a message, a count. */
    seen?: string;
    verdict?: Verdict;
    /** Pieces of JSON the document has (kept) or would have had (dropped). */
    holds?: string[];
    /** Pieces of JSON the document no longer has, for a control that takes away. */
    lacks?: string[];
    /** Why a value is left out, or why the control writes no content. */
    reason?: string;
    /** The checklist row of a fault the case shows. */
    fault?: string;
    edge?: string;
    setup?: string;
}

/** What the page puts in the editor before a case that names no setup of its own. */
const TEXT = '<p>alpha beta gamma</p>';
const TABLE =
    '<table><tbody>' +
    [1, 2, 3]
        .map((row) => `<tr>${['a', 'b', 'c'].map((col) => `<td>${col}${row}</td>`).join('')}</tr>`)
        .join('') +
    '</tbody></table><p>after</p>';

const here = (name: string): string =>
    readFileSync(resolve(import.meta.dirname, 'controls', name), 'utf8').replace(/\r\n/g, '\n');
const onDisk = JSON.parse(here('controls.json')) as ControlList;
const cases = JSON.parse(here('cases.json')) as Record<string, Case[]>;
const VERDICTS: Verdict[] = ['kept', 'dropped', 'not content'];

/** Every case with the control it belongs to, named for a failure message. */
const all = Object.entries(cases).flatMap(([id, own]) =>
    own.map((one, index) => ({ id, name: `${id} (case ${index + 1})`, one })),
);

describe('the list of controls', () => {
    it('is the one the configuration and the dialogs give', () => {
        // Stale after a change to a toolbar, a menu, a select or a dialog: "npm run controls".
        expect(here('controls.json')).toBe(serializeControlList(buildControlList()));
    });

    it('has no control without a case', () => {
        const without = onDisk.entries
            .filter((entry) => !cases[entry.id]?.length)
            .map((entry) => entry.id);
        expect(without).toEqual([]);
    });

    it('has every control a case is written for', () => {
        const known = new Set(onDisk.entries.map((entry) => entry.id));
        expect(Object.keys(cases).filter((id) => !known.has(id))).toEqual([]);
    });

    it('has a case for each edge of every free-text field', () => {
        const missing = onDisk.entries.flatMap((entry) =>
            (entry.edges ?? [])
                .filter((edge) => !cases[entry.id]?.some((one) => one.edge === edge))
                .map((edge) => `${entry.id}: ${edge}`),
        );
        expect(missing).toEqual([]);
    });
});

describe('the cases', () => {
    it('each hold what the page read in a browser', () => {
        const unread = all
            .filter(({ one }) => typeof one.editorWrites !== 'string' || one.document === undefined)
            .map(({ name }) => name);
        expect(unread).toEqual([]);
    });

    it('each hold the document that htmlToDoc makes of what the editor wrote', () => {
        const different = all
            .filter(({ one }) => typeof one.editorWrites === 'string')
            .filter(({ one }) => {
                let made: unknown = null;
                try {
                    made = htmlToDoc(one.editorWrites ?? '');
                } catch {
                    made = null;
                }
                return JSON.stringify(made) !== JSON.stringify(one.document);
            })
            .map(({ name }) => name);
        expect(different).toEqual([]);
    });

    it('each state a verdict', () => {
        const without = all
            .filter(({ one }) => !one.verdict || !VERDICTS.includes(one.verdict))
            .map(({ name }) => name);
        expect(without).toEqual([]);
    });

    it('kept: the document has every piece the case names, and none it says is gone', () => {
        const wrong = all
            .filter(({ one }) => one.verdict === 'kept')
            .filter(({ one }) => {
                const text = JSON.stringify(one.document);
                const holds = one.holds ?? [];
                const lacks = one.lacks ?? [];
                return (
                    one.document === null ||
                    holds.length + lacks.length === 0 ||
                    !holds.every((piece) => text.includes(piece)) ||
                    lacks.some((piece) => text.includes(piece))
                );
            })
            .map(({ name }) => name);
        expect(wrong).toEqual([]);
    });

    it('dropped: the case says why, and the document has none of the pieces it names', () => {
        const wrong = all
            .filter(({ one }) => one.verdict === 'dropped')
            .filter(({ one }) => {
                const text = JSON.stringify(one.document);
                return (
                    !one.reason ||
                    !one.holds?.length ||
                    one.holds.some((piece) => one.document !== null && text.includes(piece))
                );
            })
            .map(({ name }) => name);
        expect(wrong).toEqual([]);
    });

    it('not content: the case says what the control does instead, and the document is as it was', () => {
        const tables = new Set(onDisk.entries.filter((entry) => entry.table).map((entry) => entry.id));
        const wrong = all
            .filter(({ one }) => one.verdict === 'not content')
            .filter(({ id, one }) => {
                const before = htmlToDoc(one.setup ?? (tables.has(id) ? TABLE : TEXT));
                return !one.reason || JSON.stringify(one.document) !== JSON.stringify(before);
            })
            .map(({ name }) => name);
        expect(wrong).toEqual([]);
    });
});
