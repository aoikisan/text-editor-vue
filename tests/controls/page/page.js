// Drives every control of tests/controls/controls.json on the built editor, with the
// input of its cases in tests/controls/cases.json, and reads back what the editor wrote
// and the document made of it. A control that is not on the page stops the run with an
// error that names it. Served by scripts/controls-page.mjs, which writes the results
// into cases.json.
//
// With "?manual" in the address nothing runs by itself and the functions are on
// window.controls, to try one control at a time.
import { createApp, h, nextTick, ref } from 'vue';
import { Editor } from '/dist/text-editor-vue.js';
import { htmlToDoc } from '/dist/doc.js';

const TEXT = '<p>alpha beta gamma</p>';
const TABLE =
    '<table><tbody>' +
    [1, 2, 3]
        .map((row) => `<tr>${['a', 'b', 'c'].map((col) => `<td>${col}${row}</td>`).join('')}</tr>`)
        .join('') +
    '</tbody></table><p>after</p>';
/** The button that confirms a dialog, by the first part of an entry's id. */
const CONFIRM = {
    link: 'Save',
    media: 'Save',
    'table-properties': 'Apply',
    'cell-properties': 'Apply',
    source: 'Apply',
    image: 'Insert',
};

// At "/layout/<name>" or "/preset/<name>" the page draws that layout or preset. A run
// there writes no case: a control the route does not draw is noted as absent, and the
// server holds what the others wrote against cases.json.
const [routeKind, routeName] = location.pathname.split('/').filter(Boolean);
const route = routeKind === 'layout' || routeKind === 'preset' ? `${routeKind}/${routeName}` : null;

const model = ref('');
createApp({
    render: () =>
        h(Editor, {
            modelValue: model.value,
            'onUpdate:modelValue': (value) => (model.value = value),
            'aria-label': 'Page text',
            // Every control is on the page: the Bulma menu and panel, and the quick actions
            // in the static bar, which the page can find without a hover.
            init: {
                bulmaParts: true,
                quickActions: 'static',
                // The host's picture, so the image panel has "Choose a picture".
                imagePicker: () =>
                    Promise.resolve({
                        src: '/media/image/a/2026_12/hill.webp',
                        alt: 'A hill',
                        width: 640,
                        height: 480,
                    }),
                ...(route ? { [routeKind]: routeName } : {}),
            },
        }),
}).mount('#editor');

let printed = 0;
window.print = () => {
    printed += 1;
};
// "Open link" opens no tab during a run; the page counts the calls.
let opened = 0;
window.open = () => {
    opened += 1;
    return null;
};
// The page's clipboard is a stand-in: a run then needs no permission, gives the same
// result each time, and leaves the clipboard of the person at the machine alone. The
// browser's own cut, copy and paste commands are refused, so the editor takes the path
// it has for a browser that refuses them.
let clipboard = '';
Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
        writeText: async (value) => {
            clipboard = String(value);
        },
        readText: async () => clipboard,
    },
});
const nativeCommand = document.execCommand.bind(document);
document.execCommand = (name, ...rest) =>
    /^(cut|copy|paste)$/i.test(name) ? false : nativeCommand(name, ...rest);

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const frame = () => new Promise((done) => requestAnimationFrame(() => done()));
async function settle() {
    await nextTick();
    await frame();
    await frame();
    await wait(40);
}
const text = (element) => (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
const shown = (element) => element.getClientRects().length > 0;
const all = (selector, scope = document) => [...scope.querySelectorAll(selector)];

function must(found, what) {
    if (!found) throw new Error(`Control not found: ${what}`);
    return found;
}
function content() {
    return must(document.querySelector('#editor [contenteditable="true"]'), 'the editable area');
}
function press(element) {
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
        const Event = type.startsWith('pointer') ? PointerEvent : MouseEvent;
        element.dispatchEvent(new Event(type, { bubbles: true, cancelable: true, view: window }));
    }
}
function type(field, value) {
    const proto =
        field.tagName === 'TEXTAREA'
            ? HTMLTextAreaElement.prototype
            : field.tagName === 'SELECT'
              ? HTMLSelectElement.prototype
              : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(field, value);
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
}

/** Puts the selection where a case asks for it. */
function select(how) {
    const root = content();
    const selection = window.getSelection();
    const range = document.createRange();
    root.focus();
    if (how === 'none') return;
    if (how.click) {
        // An image is chosen by a click on it, not by a range.
        press(must(root.querySelector(how.click), `the "${how.click}" to click`));
        return;
    }
    if (how === 'all') {
        range.selectNodeContents(root);
    } else if (how.cell) {
        const cell = must(root.querySelectorAll('tr')[how.cell[0]]?.cells[how.cell[1]], 'the table cell');
        range.selectNodeContents(cell);
        range.collapse(true);
    } else {
        const wanted = how.text ?? '';
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode();
        while (node && wanted && !node.data.includes(wanted)) node = walker.nextNode();
        node = must(node, `the text "${wanted}" to select`);
        const start = wanted ? node.data.indexOf(wanted) : 0;
        range.setStart(node, start);
        range.setEnd(node, how.caret ? start : start + wanted.length);
    }
    selection.removeAllRanges();
    selection.addRange(range);
}
/** Selects table cells the way a drag does. */
async function dragCells(from, to) {
    const rows = content().querySelectorAll('tr');
    const first = must(rows[from[0]]?.cells[from[1]], 'the first cell of the drag');
    const last = must(rows[to[0]]?.cells[to[1]], 'the last cell of the drag');
    // The editor follows a drag over cells by its pointer events, and finds the cell
    // under the pointer from the point, so each event carries the middle of its cell.
    const fire = (target, name) => {
        const box = target.getBoundingClientRect();
        target.dispatchEvent(
            new PointerEvent(name, {
                bubbles: true,
                cancelable: true,
                view: window,
                button: 0,
                buttons: name === 'pointerup' ? 0 : 1,
                clientX: box.left + box.width / 2,
                clientY: box.top + box.height / 2,
            }),
        );
    };
    fire(first, 'pointerdown');
    fire(last, 'pointermove');
    await settle();
    fire(last, 'pointerup');
    await settle();
    // A drag that selected nothing would be read as "the control ignores the selection".
    const shown = all('.erag-table-cell-selection').length;
    if (first !== last && shown < 2)
        throw new Error(`The drag from ${from} to ${to} selected ${shown} cell(s), not two or more`);
}
async function setup(html, how) {
    const root = content();
    root.innerHTML = html;
    root.dispatchEvent(new InputEvent('input', { bubbles: true }));
    await settle();
    if (how.cells) {
        select({ cell: how.cells[0] });
        await settle();
        await dragCells(how.cells[0], how.cells[1]);
    } else {
        select(how);
    }
    await settle();
}

// A small edit opens as a popin, at what it edits; a large task as a drawer beside the
// content; every other dialog is a modal.
const dialog = () => all('.erag-dialog, [data-erag-popin], .erag-drawer--dialog').find(shown);
const TITLE_CLOSE = '.erag-dialog__close, .erag-popin__close, .erag-drawer__close';
const panel = () => all('[role="group"][aria-label="Insert image"]').find(shown);
const surface = () => dialog() ?? panel();

async function toolbar(label, tag = 'button') {
    const find = (name, kind) => all(`.erag-toolbar ${kind}[aria-label="${name}"]`).find(shown);
    let control = find(label, tag);
    if (!control && label !== 'More') {
        // A control the toolbar has no room for is in the row that More opens.
        press(must(find('More', 'button'), `the toolbar's More button, to reach ${label}`));
        await settle();
        control = find(label, tag);
    }
    return must(control, `toolbar ${tag} "${label}"`);
}
function popover() {
    return must(all('.erag-toolbar__popover').find(shown), 'the toolbar popover');
}
const CHECK_MARK = String.fromCharCode(0x2713);
function byName(buttons, name) {
    const names = name.split(' or ');
    const label = (button) => button.getAttribute('aria-label') ?? button.getAttribute('title');
    return (
        buttons.find((button) => names.includes(label(button) ?? '')) ??
        buttons.find((button) => names.includes(text(button))) ??
        // A chosen option carries a check mark beside its text.
        buttons.find((button) => names.includes(text(button).split(CHECK_MARK).join('').trim()))
    );
}
async function menu(path, index) {
    const top = must(
        all('.erag-menubar__button').find((button) => button.getAttribute('aria-label') === path[0]),
        `menu "${path[0]}"`,
    );
    press(top);
    await settle();
    let container = must(top.parentElement.querySelector(':scope > .erag-menu'), `the open menu "${path[0]}"`);
    let button = null;
    for (const label of path.slice(1)) {
        const entry = must(
            all(':scope > .erag-menu__entry', container).find(
                (candidate) => text(candidate.querySelector(':scope > button .erag-menu__label')) === label,
            ),
            `menu item "${path.join(' > ')}"`,
        );
        button = entry.querySelector(':scope > button');
        container = entry.querySelector(':scope > .erag-menu');
    }
    if (index !== undefined) {
        const entries = all(':scope > .erag-menu__entry', must(container, `the items of "${path.join(' > ')}"`));
        button = must(entries[index], `item ${index} of "${path.join(' > ')}"`).querySelector(':scope > button');
    }
    button = must(button, `menu item "${path.join(' > ')}"`);
    if (button.getAttribute('aria-disabled') === 'true')
        throw new Error(`Control is disabled: menu item "${path.join(' > ')}"`);
    press(button);
}

async function drive(step, value) {
    if (step.type === 'toolbar-button') press(await toolbar(step.label));
    else if (step.type === 'toolbar-select') type(await toolbar(step.label, 'select'), step.value);
    else if (step.type === 'toolbar-dropdown') {
        press(await toolbar(step.label));
        await settle();
        press(must(byName(all('button', popover()), step.option), `"${step.option}" of ${step.label}`));
    } else if (step.type === 'toolbar-color') {
        press(await toolbar(step.label));
        await settle();
        const palette = popover();
        if (step.color === 'remove')
            press(must(palette.querySelector('.erag-color-palette__remove'), 'Remove color'));
        else if (step.color === 'custom')
            type(must(palette.querySelector('input[type="color"]'), 'Custom color'), value ?? '#336699');
        else
            press(must(palette.querySelector(`[aria-label="${step.color}"]`), `swatch ${step.color}`));
    } else if (step.type === 'menu') await menu(step.path, step.index);
    else if (step.type === 'bulma-insert') {
        press(must(document.querySelector('#editor [data-erag-bulma-insert]'), 'the Bulma button'));
        await settle();
        press(must(document.querySelector(`[data-erag-bulma-part="${step.part}"]`), `Bulma part ${step.part}`));
    } else if (step.type === 'bulma-panel') {
        await caretShown();
        const scope = must(document.querySelector('#editor .erag-bulma-panel'), 'the Bulma settings panel');
        const control = step.value
            ? scope.querySelector(`[data-erag-bulma-${step.control}="${step.value}"]`)
            : scope.querySelector(
                  `[data-erag-bulma-setting="${step.control}"], [data-erag-bulma-action="${step.control}"]`,
              );
        const found = must(control, `panel control ${step.control}${step.value ? `: ${step.value}` : ''}`);
        if (found.tagName === 'SELECT') type(found, value ?? '');
        else press(found);
    } else if (step.type === 'quick' || step.type === 'quick-select') {
        await caretShown();
        const name = step.type === 'quick' ? step.action : step.field;
        const found = must(
            document.querySelector(`#editor .erag-quick-actions [data-erag-quick="${name}"]`),
            `quick action ${name}`,
        );
        if (step.type === 'quick-select') type(found, step.value);
        else press(found);
    } else throw new Error(`No way to drive a ${step.type}`);
    await settle();
}

/** A field of the open dialog or panel, by the text of its label. */
async function field(label) {
    const scope = must(surface(), `the dialog or panel that has the field "${label}"`);
    if (scope === panel() && !scope.querySelector('input[type="text"]')) {
        press(must(byName(all('button', scope), 'Upload from URL'), 'Upload from URL'));
        await settle();
    }
    const own = all('input, select, textarea', scope).find(
        (element) => element.getAttribute('aria-label') === label,
    );
    if (own) return own;
    const holder = all('label', scope).find((candidate) => {
        const span = candidate.querySelector('[class$="label"]');
        return text(span ?? candidate) === label;
    });
    const control =
        holder?.querySelector('input, select, textarea') ??
        (holder?.getAttribute('for') ? document.getElementById(holder.getAttribute('for')) : null);
    return must(control, `field "${label}"`);
}
/** A long value is written in a case as what to repeat and how often. */
function expand(value) {
    return value && typeof value === 'object'
        ? (value.prefix ?? '') + value.repeat.repeat(value.times)
        : String(value);
}
async function enter(label, value) {
    const control = await field(label);
    if (control.type === 'checkbox') {
        if (control.checked !== Boolean(value)) press(control);
    } else type(control, expand(value));
    await settle();
}
function button(name) {
    const scope = must(surface(), `the dialog or panel that has the button "${name}"`);
    if (name === 'Close, in the title bar')
        return must(scope.querySelector(TITLE_CLOSE), 'the close button of the title bar');
    return must(byName(all('button', scope), name), `button "${name}"`);
}

/** Loops of a template: every cell of the grid, every character, every tab. */
async function each(entry, testCase) {
    const scope = must(dialog(), `the dialog of ${entry.id}`);
    const loop = entry.drive.each;
    if (/props\.size/.test(loop)) {
        const cells = all('button[aria-label*=" rows by "]', scope);
        let right = 0;
        for (const label of cells.map((cell) => cell.getAttribute('aria-label'))) {
            await setup(TEXT, { text: 'beta', caret: true });
            await drive(entry.drive.open);
            press(must(dialog()?.querySelector(`button[aria-label="${label}"]`), `grid cell ${label}`));
            await settle();
            const [rows, columns] = label.match(/\d+/g).map(Number);
            const made = content().querySelector('table');
            if (made && made.rows.length === rows && made.rows[0].cells.length === columns) right += 1;
        }
        return `${right} of ${cells.length} grid cells made the table they name`;
    }
    if (/categor/i.test(loop)) {
        const tabs = all('[aria-label$="categories"] button', scope);
        if (!tabs.length) throw new Error(`Control not found: the category tabs of ${entry.id}`);
        const counts = [];
        for (const tab of tabs) {
            press(tab);
            await settle();
            counts.push(`${text(tab)} ${all('button[title]', dialog()).length}`);
        }
        return `${tabs.length} tabs: ${counts.join(', ')}`;
    }
    const titles = [...new Set(all('button[title]', scope).map((one) => one.getAttribute('aria-label')))];
    if (!titles.length) throw new Error(`Control not found: the buttons of ${entry.id}`);
    let right = 0;
    for (const label of titles) {
        await setup(TEXT, { text: 'beta', caret: true });
        await drive(entry.drive.open);
        const one = must(
            all('button[title]', dialog()).find((candidate) => candidate.getAttribute('aria-label') === label),
            `"${label}" of ${entry.id}`,
        );
        const before = text(content());
        press(one);
        await settle();
        if (text(content()).length > before.length) right += 1;
        await cleanup();
    }
    void testCase;
    return `${right} of ${titles.length} inserted a character`;
}

/** Tells the editor where the caret is, as the click that put it there would. */
async function caretShown() {
    content().dispatchEvent(new MouseEvent('mouseup', { bubbles: true, view: window }));
    await settle();
}

async function cleanup() {
    for (let turn = 0; turn < 3 && surface(); turn += 1) {
        const open = surface();
        const close =
            open.querySelector(TITLE_CLOSE) ?? byName(all('button', open), 'Cancel image upload');
        if (close) press(close);
        await settle();
    }
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    const full = document.querySelector('#editor [class*="fullscreen"]');
    if (full) press(await toolbar('Fullscreen'));
    await settle();
}

/** What is on the screen after a control was used, for the controls that write nothing. */
function seen() {
    const parts = [];
    const open = dialog();
    if (open) {
        parts.push(`dialog "${open.getAttribute('aria-label')}"`);
        const problem = text(open.querySelector('[class*="error"], [role="alert"]'));
        if (problem) parts.push(`message "${problem}"`);
        const count = text(open.querySelector('.erag-find__count'));
        if (count) parts.push(`count "${count}"`);
    }
    if (panel()) parts.push('image panel');
    if (all('.erag-toolbar__popover').some(shown)) parts.push('toolbar popover');
    if (all('.erag-toolbar__overflow-row').some(shown)) parts.push('more row');
    if (all('.erag-menubar > .erag-menubar__entry > .erag-menu').some(shown)) parts.push('menu');
    if (document.querySelector('#editor [class*="fullscreen"]')) parts.push('fullscreen');
    if (printed) parts.push(`print called ${printed}`);
    if (opened) parts.push(`open called ${opened}`);
    if (clipboard !== clipboardBefore) parts.push(`clipboard "${clipboard}"`);
    return parts.join(', ');
}

let byId = new Map();
let clipboardBefore = '';
async function runCase(entry, testCase) {
    printed = 0;
    opened = 0;
    clipboard = clipboardBefore = testCase.clipboard ?? '';
    await cleanup();
    const how = testCase.select ?? (entry.table ? { cell: [0, 0] } : { text: 'beta' });
    await setup(testCase.setup ?? (entry.table ? TABLE : TEXT), how);
    // Controls a case uses first, by id: what Undo takes back, what Redo brings back.
    for (const id of testCase.first ?? [])
        await drive(must(byId.get(id), `the control "${id}" that a case uses first`).drive);
    const step = entry.drive;
    let note = '';
    if (step.type === 'each') {
        await drive(step.open);
        note = await each(entry, testCase);
    } else if (step.type === 'field' || step.type === 'option' || step.type === 'button') {
        await drive(step.open);
        for (const [label, value] of Object.entries(testCase.fill ?? {})) await enter(label, value);
        if (step.type === 'field') await enter(step.field, testCase.value ?? '');
        if (step.type === 'option') await enter(step.field, step.value);
        const confirm =
            step.type === 'button' ? step.button : (testCase.confirm ?? CONFIRM[entry.id.split('.')[0]]);
        if (confirm) press(button(confirm));
        await settle();
        if (testCase.then) {
            press(button(testCase.then));
            await settle();
        }
    } else {
        await drive(step, testCase.value);
    }
    await wait(testCase.wait ?? 0);
    await settle();
    note = [note, seen()].filter(Boolean).join('; ');
    const editorWrites = model.value;
    let made = null;
    try {
        made = htmlToDoc(editorWrites);
    } catch (error) {
        // The schema's first complaint, on one line: where in the document, and what.
        const issue = error.issues?.[0];
        const why = issue ? `${issue.path.join('.')}: ${issue.message}` : error.message;
        note = [note, `no document: ${why}`].filter(Boolean).join('; ');
    }
    await cleanup();
    return { editorWrites, document: made, ...(note ? { seen: note } : {}) };
}

async function run(only) {
    const status = document.querySelector('#status');
    const log = document.querySelector('#log');
    const load = async (name) => (await fetch(`/tests/controls/${name}`, { cache: 'no-store' })).json();
    const list = await load('controls.json');
    const cases = await load('cases.json');
    byId = new Map(list.entries.map((entry) => [entry.id, entry]));
    const results = [];
    const lines = [];
    const entries = list.entries.filter((entry) => !only || only.test(entry.id));
    for (const [number, entry] of entries.entries()) {
        const own = cases[entry.id] ?? [];
        status.textContent = `${number + 1} of ${entries.length}: ${entry.id}`;
        for (const [index, testCase] of own.entries()) {
            try {
                results.push({ id: entry.id, index, ...(await runCase(entry, testCase)) });
            } catch (error) {
                if (route && error.message.startsWith('Control not found')) {
                    results.push({ id: entry.id, index, absent: error.message });
                    continue;
                }
                status.textContent = `Stopped at ${entry.id}, case ${index}: ${error.message}`;
                throw error;
            }
        }
        lines.push(`${number + 1}. ${entry.id} | ${own.length} case(s)`);
        log.textContent = lines.join('\n');
    }
    status.textContent = `${lines.length} controls driven, ${results.length} cases read.`;
    return { results, lines, controls: list.entries.length };
}

async function runAndSend() {
    // "?only=<pattern>" drives the controls whose id matches it, and no others.
    const only = new URLSearchParams(location.search).get('only');
    const outcome = await run(only ? new RegExp(only) : undefined);
    const body = JSON.stringify(route ? { ...outcome, route } : outcome);
    const response = await fetch('/observed', { method: 'POST', body });
    const answer = await response.json();
    const written = route
        ? ` Route ${route}: ${answer.driven} of ${answer.cases} cases driven, ${answer.differs} differ.`
        : ` Written to cases.json: ${answer.written}.`;
    document.querySelector('#status').textContent +=
        response.ok ? written : ` Not written: ${answer.error}`;
}

window.controls = { run, runAndSend, runCase, setup, drive, cleanup, seen, model, content, htmlToDoc };
await settle();
if (!new URLSearchParams(location.search).has('manual')) await runAndSend();
