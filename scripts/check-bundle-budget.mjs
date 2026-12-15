// The bundle budget: what a page loads to show the editor, before any dialog is opened.
//
// That is the built entry and every file it imports statically, followed file by file.
// A file reached only through import() is loaded when its dialog opens and is not
// counted. The check exits 1 when the sum is over the budget, and 2 when it could not
// measure.
//
//   node scripts/check-bundle-budget.mjs [dist folder] [budget in bytes]
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Measured 2026-12-15 with the dialogs loaded on demand: 283,942 bytes in 7 files. It
// was 338,226 in 2 files before. The budget leaves about 2% of room.
const BUDGET = 290_000;
const ENTRY = 'text-editor-vue.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(process.argv[2] ?? join(root, 'dist'));
const budget = Number(process.argv[3] ?? BUDGET);

// A static import or re-export, as the build writes it: import{a}from"./x.js",
// import"./x.js", export{a}from"./x.js". import("./x.js") has a bracket and is not one.
const STATIC = /(?:^|[;\n}])\s*(?:import|export)\b(?:[^'"()]*?\bfrom)?\s*["']([^"']+)["']/g;

function measure() {
    if (!Number.isFinite(budget) || budget <= 0)
        throw new Error(`not a budget: ${process.argv[3]}`);
    if (!existsSync(join(dist, ENTRY))) throw new Error(`no ${ENTRY} in ${dist}; run the build`);
    const sizes = new Map();
    let externals = 0;
    const follow = (file) => {
        if (sizes.has(file)) return;
        const path = join(dist, file);
        if (!existsSync(path)) throw new Error(`${file} is imported and is not in ${dist}`);
        sizes.set(file, statSync(path).size);
        for (const match of readFileSync(path, 'utf8').matchAll(STATIC)) {
            if (match[1].startsWith('.'))
                follow(join(dirname(file), match[1]).replaceAll('\\', '/'));
            else externals += 1;
        }
    };
    follow(ENTRY);
    // The entry imports vue. Finding no such import means the pattern no longer reads
    // what the build writes, and the sum would be the entry alone.
    if (externals === 0) throw new Error('no import of a package was found in the entry');
    return sizes;
}

try {
    const sizes = measure();
    const total = [...sizes.values()].reduce((sum, size) => sum + size, 0);
    for (const [file, size] of sizes) console.log(`${String(size).padStart(8)}  ${file}`);
    const verdict = total > budget ? 'OVER' : 'within';
    console.log(
        `bundle budget: ${total} bytes in ${sizes.size} file(s), ${verdict} the budget of ${budget}`,
    );
    process.exitCode = total > budget ? 1 : 0;
} catch (error) {
    console.error(`bundle budget: could not measure: ${error.message}`);
    process.exitCode = 2;
}
