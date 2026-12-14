// Gives every relative import in the built type files the file it means, so that a
// project on TypeScript's NodeNext resolution can read them. vite-plugin-dts writes
// `from './types'`; NodeNext asks for `from './types.js'`, `'./doc/index.js'` or
// `'./Editor.vue.js'`. Run after `vite build`. An import that names no type file in
// dist stops the build.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');

/** Every .d.ts file under a folder. */
function typeFiles(folder) {
    return readdirSync(folder).flatMap((name) => {
        const path = join(folder, name);
        if (statSync(path).isDirectory()) return typeFiles(path);
        return name.endsWith('.d.ts') ? [path] : [];
    });
}

/** The specifier with the extension NodeNext needs, or null when it names no type file. */
function resolved(file, specifier) {
    const base = join(dirname(file), specifier);
    if (/\.(m?js)$/.test(specifier))
        return existsSync(base.replace(/\.(m?)js$/, '.d.$1ts')) ? specifier : null;
    if (existsSync(`${base}.d.ts`)) return `${specifier}.js`;
    if (existsSync(join(base, 'index.d.ts'))) return `${specifier.replace(/\/$/, '')}/index.js`;
    return null;
}

/** `from '...'`, `import '...'` and `import('...')`, in either quote. */
const RELATIVE = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])(\.{1,2}(?:\/[^'"]*)?)\2/g;

export function fixFile(file, text) {
    let count = 0;
    const fixed = text.replace(RELATIVE, (whole, lead, quote, specifier) => {
        const next = resolved(file, specifier);
        if (next === null)
            throw new Error(`${relative(root, file)}: '${specifier}' names no type file in dist`);
        if (next !== specifier) count += 1;
        return `${lead}${quote}${next}${quote}`;
    });
    return { fixed, count };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    if (!existsSync(dist)) throw new Error('dist is missing: run vite build first');
    const files = typeFiles(dist);
    if (!files.length) throw new Error('dist holds no .d.ts file');
    let total = 0;
    let changed = 0;
    for (const file of files) {
        const text = readFileSync(file, 'utf8');
        const { fixed, count } = fixFile(file, text);
        if (count) {
            writeFileSync(file, fixed);
            total += count;
            changed += 1;
        }
    }
    console.log(
        `fix-dts-imports: ${total} import(s) given an extension in ${changed} of ${files.length} type file(s)`,
    );
}
