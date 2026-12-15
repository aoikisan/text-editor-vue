// The routes of the controls page, and how a run on one of them is recorded in
// tests/controls/routes.json.
//
// A route draws the editor in one layout or one preset. The run presses the same
// controls with the same cases as the page without a route, and records two things: the
// controls that route does not offer, and the cases where it wrote something other
// than the HTML recorded in cases.json.

/** One route per layout and one per preset, in the order the file keeps them. */
export const ROUTES = [
    'layout/classic',
    'layout/compact',
    'layout/inline',
    'layout/panel',
    'preset/comment',
    'preset/post',
    'preset/page',
    'preset/email',
];

/** Controls that write the time of the run or a random id; their HTML is not compared. */
export const CHANGES_EACH_RUN = [
    'menu.insert.anchor',
    'menu.insert.date-time.0',
    'menu.insert.date-time.1',
    'menu.insert.date-time.2',
    'menu.insert.date-time.3',
    'menu.insert.date-time.4',
];

/** The route a path of the page's server names, or null: "/layout/compact". */
export function routeOfPath(path) {
    const name = path.split('/').filter(Boolean).join('/');
    return ROUTES.includes(name) ? name : null;
}

/**
 * What a run on a route found. `results` has one entry per case of `cases`, either
 * `{ id, index, absent }` for a control the route does not draw or
 * `{ id, index, editorWrites }` for one it does.
 */
export function routeResult(cases, results) {
    const total = Object.values(cases).reduce((sum, own) => sum + own.length, 0);
    if (results.length !== total)
        throw new Error(
            `A route is recorded from a run of every case: ${results.length} of ${total} came in`,
        );
    const missing = new Map();
    const differs = [];
    for (const result of results) {
        const recorded = cases[result.id]?.[result.index];
        if (!recorded)
            throw new Error(`The page sent a case that is not in cases.json: ${result.id}`);
        if (result.absent !== undefined) {
            missing.set(result.id, [...(missing.get(result.id) ?? []), result.index]);
        } else if (
            !CHANGES_EACH_RUN.includes(result.id) &&
            result.editorWrites !== recorded.editorWrites
        ) {
            differs.push({ id: result.id, index: result.index, editorWrites: result.editorWrites });
        }
    }
    // A control with every case absent is named once; one with some is named per case.
    const absent = [...missing].flatMap(([id, indexes]) =>
        indexes.length === cases[id].length
            ? [id]
            : indexes.map((index) => `${id} (case ${index + 1})`),
    );
    return { cases: total, driven: total - [...missing.values()].flat().length, absent, differs };
}

/** routes.json with `result` in the place of `route`, the routes in their fixed order. */
export function withRoute(routes, route, result) {
    if (!ROUTES.includes(route)) throw new Error(`Not a route of the controls page: ${route}`);
    const next = { ...routes, [route]: result };
    return Object.fromEntries(
        ROUTES.filter((name) => next[name]).map((name) => [name, next[name]]),
    );
}

export function serializeRoutes(routes) {
    return `${JSON.stringify(routes, null, 2)}\n`;
}
