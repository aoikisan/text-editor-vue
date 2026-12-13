// Writes the README's preset table from src/config/presets.ts, so the two cannot drift.
//
//   node scripts/presets-table.mjs           rewrites the table between the markers
//   node scripts/presets-table.mjs --check   exits 1 when the README table is stale
//
// The preset list is read with Node's type stripping. The table is formatted with the
// project's Prettier settings, as `npm run lint` would leave it.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as prettier from 'prettier';

const START = '<!-- presets:start -->';
const END = '<!-- presets:end -->';

const code = (value) => `\`${value}\``;

function toolbarCell(toolbar) {
    if (toolbar === true) return 'the default toolbar';
    return toolbar
        .split('|')
        .map((group) => group.trim())
        .filter(Boolean)
        .map(code)
        .join(', ');
}

function menusCell(menubar) {
    if (menubar === true) return 'all';
    if (menubar === false) return 'none';
    return menubar.map(code).join(', ');
}

function pluginsCell(plugins) {
    return plugins ? plugins.map(code).join(', ') : 'the default list';
}

/** The markdown table for a preset list, before Prettier aligns it. */
export function presetTable(presets) {
    const rows = [
        '| Preset | Purpose | Layout | Toolbar | Menus | Plugins |',
        '| --- | --- | --- | --- | --- | --- |',
    ];
    for (const [name, preset] of Object.entries(presets)) {
        rows.push(
            `| ${code(name)} | ${preset.purpose} | ${code(preset.layout ?? 'classic')} | ${toolbarCell(preset.toolbar)} | ${menusCell(preset.menubar)} | ${pluginsCell(preset.plugins)} |`,
        );
    }
    return rows.join('\n');
}

/** The README with the table between the markers replaced, formatted by Prettier. */
export async function readmeWithTable(readme, presets, readmePath) {
    const start = readme.indexOf(START);
    const end = readme.indexOf(END);
    if (start < 0 || end < start) throw new Error(`README has no ${START} ... ${END} markers`);
    const text = readme.replace(/\r\n/g, '\n');
    const from = text.indexOf(START) + START.length;
    const to = text.indexOf(END);
    const next = `${text.slice(0, from)}\n\n${presetTable(presets)}\n\n${text.slice(to)}`;
    const options = (await prettier.resolveConfig(readmePath)) ?? {};
    return prettier.format(next, { ...options, filepath: readmePath });
}

async function main() {
    const root = fileURLToPath(new URL('..', import.meta.url));
    const readmePath = `${root}README.md`;
    const { EDITOR_PRESETS } = await import(new URL('../src/config/presets.ts', import.meta.url));
    const readme = readFileSync(readmePath, 'utf8');
    const next = await readmeWithTable(readme, EDITOR_PRESETS, readmePath);
    if (process.argv.includes('--check')) {
        if (next !== readme.replace(/\r\n/g, '\n')) {
            console.error(
                'presets-table: the README preset table is stale; run npm run presets:table',
            );
            process.exitCode = 1;
            return;
        }
        console.log('presets-table: the README preset table is current');
        return;
    }
    writeFileSync(readmePath, next);
    console.log('presets-table: README preset table written');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
