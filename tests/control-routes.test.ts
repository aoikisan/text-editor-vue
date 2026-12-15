import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveLayout } from '../src/composables/useEditorCore';
import { EDITOR_PRESETS } from '../src/config/presets';
import {
    CHANGES_EACH_RUN,
    ROUTES,
    routeOfPath,
    routeResult,
    withRoute,
} from '../scripts/controls-routes.mjs';

/**
 * The routes of the controls page, step 10 of the frontend plan. The page draws the
 * editor once per layout and once per preset; a browser run on a route is recorded in
 * `controls/routes.json`. These tests hold that record: every route is in it, from a run
 * of every case, and no control a route draws wrote other HTML than `cases.json` has.
 */

interface RouteRecord {
    cases: number;
    driven: number;
    absent: string[];
    differs: { id: string; index: number; editorWrites: string }[];
}

const here = (name: string): string =>
    readFileSync(resolve(import.meta.dirname, 'controls', name), 'utf8');
const cases = JSON.parse(here('cases.json')) as Record<string, { editorWrites?: string }[]>;
const routes = JSON.parse(here('routes.json')) as Record<string, RouteRecord>;
const total = Object.values(cases).reduce((sum, own) => sum + own.length, 0);
const LAYOUTS = ['classic', 'compact', 'inline', 'panel'];

/** The ids of the controls a route's record calls absent, whole or by case. */
const absentIds = (route: string): Set<string> =>
    new Set((routes[route]?.absent ?? []).map((entry) => entry.split(' (case ')[0] ?? ''));

describe('the routes of the controls page', () => {
    it('are one per layout and one per preset', () => {
        for (const layout of LAYOUTS) expect(resolveLayout(layout)).toBe(layout);
        expect(ROUTES).toEqual([
            ...LAYOUTS.map((layout) => `layout/${layout}`),
            ...Object.keys(EDITOR_PRESETS).map((preset) => `preset/${preset}`),
        ]);
    });

    it('are read from the path of the page', () => {
        expect(routeOfPath('/layout/compact')).toBe('layout/compact');
        expect(routeOfPath('/preset/email/')).toBe('preset/email');
        expect(routeOfPath('/layout/wide')).toBeNull();
        expect(routeOfPath('/tests/controls/page/page.js')).toBeNull();
    });
});

describe('the recorded run of each route', () => {
    it('has every route, in order', () => {
        expect(Object.keys(routes)).toEqual(ROUTES);
    });

    it.each(ROUTES)(
        '%s: every case was run, and what was driven wrote the recorded HTML',
        (name) => {
            const record = routes[name];
            if (!record) throw new Error(`routes.json has no record of ${name}`);
            expect(record.cases).toBe(total);
            expect(record.differs).toEqual([]);
            expect(record.driven).toBeGreaterThan(0);
            expect(record.driven).toBeLessThanOrEqual(total);
            for (const id of absentIds(name)) expect(Object.keys(cases)).toContain(id);
        },
    );

    it.each(['layout/classic', 'preset/page'])('%s offers every control', (name) => {
        expect(routes[name]?.absent).toEqual([]);
        expect(routes[name]?.driven).toBe(total);
    });

    it.each(['layout/compact', 'layout/inline', 'preset/comment'])(
        '%s draws no menu bar, so no menu control is there',
        (name) => {
            const menus = Object.keys(cases).filter((id) => id.startsWith('menu.'));
            expect(menus.length).toBeGreaterThan(50);
            const absent = absentIds(name);
            expect(menus.filter((id) => !absent.has(id))).toEqual([]);
        },
    );
});

describe('how a run on a route is recorded', () => {
    const recorded = {
        'toolbar.bold': [{ editorWrites: '<p><b>a</b></p>' }],
        'menu.insert.anchor': [{ editorWrites: '<p id="one"></p>' }],
        'link.field.url': [{ editorWrites: '<p>1</p>' }, { editorWrites: '<p>2</p>' }],
    };
    const run = [
        { id: 'toolbar.bold', index: 0, editorWrites: '<p><b>a</b></p>' },
        { id: 'menu.insert.anchor', index: 0, editorWrites: '<p id="two"></p>' },
        { id: 'link.field.url', index: 0, editorWrites: '<p>1</p>' },
        { id: 'link.field.url', index: 1, editorWrites: '<p>2</p>' },
    ];

    it('finds nothing when every case wrote what is recorded', () => {
        expect(CHANGES_EACH_RUN).toContain('menu.insert.anchor');
        expect(routeResult(recorded, run)).toEqual({
            cases: 4,
            driven: 4,
            absent: [],
            differs: [],
        });
    });

    it('names a case that wrote other HTML', () => {
        const other = run.map((one) =>
            one.id === 'toolbar.bold' ? { ...one, editorWrites: '<p>a</p>' } : one,
        );
        expect(routeResult(recorded, other).differs).toEqual([
            { id: 'toolbar.bold', index: 0, editorWrites: '<p>a</p>' },
        ]);
    });

    it('names an absent control once, and by case when only some cases are absent', () => {
        const gone = [
            { id: 'toolbar.bold', index: 0, absent: 'Control not found: toolbar button "Bold"' },
            run[1],
            run[2],
            { id: 'link.field.url', index: 1, absent: 'Control not found: field "URL"' },
        ];
        expect(routeResult(recorded, gone)).toEqual({
            cases: 4,
            driven: 2,
            absent: ['toolbar.bold', 'link.field.url (case 2)'],
            differs: [],
        });
    });

    it('refuses a run that did not cover every case', () => {
        expect(() => routeResult(recorded, run.slice(1))).toThrow('3 of 4');
    });

    it('keeps the routes in their order and refuses a name that is not one', () => {
        const one = { cases: 4, driven: 4, absent: [], differs: [] };
        const file = withRoute(withRoute({}, 'preset/post', one), 'layout/compact', one);
        expect(Object.keys(file)).toEqual(['layout/compact', 'preset/post']);
        expect(() => withRoute({}, 'layout/wide', one)).toThrow('Not a route');
    });
});
