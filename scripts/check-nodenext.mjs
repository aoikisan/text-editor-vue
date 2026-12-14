// Type-checks a one-file project that uses the built package under TypeScript's NodeNext
// resolution, as a project of type "module" on Node does. Exit 1 on any type error, or
// when tsc did not read the package's type files. Run after `npm run build`.
import { spawnSync } from 'node:child_process';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    rmSync,
    symlinkSync,
    unlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tsc = join(root, 'node_modules', 'typescript', 'bin', 'tsc');

/** The type files the check must have read, or it proves nothing. */
const MUST_READ = [
    'dist/text-editor-vue.d.ts',
    'dist/doc.d.ts',
    'dist/src/index.d.ts',
    'dist/src/doc/index.d.ts',
];

if (!existsSync(tsc)) {
    console.error(`check-nodenext: ${tsc} is missing; run npm install first`);
    process.exit(1);
}
if (!existsSync(join(root, 'dist', 'doc.d.ts'))) {
    console.error('check-nodenext: dist/doc.d.ts is missing; run npm run build first');
    process.exit(1);
}

const consumer = mkdtempSync(join(tmpdir(), 'nodenext-consumer-'));
const scope = join(consumer, 'node_modules', '@aoikisan');
const link = join(scope, 'text-editor-vue');
let code = 1;
try {
    mkdirSync(scope, { recursive: true });
    symlinkSync(root, link, 'junction');
    writeFileSync(
        join(consumer, 'package.json'),
        JSON.stringify({ name: 'consumer', private: true, type: 'module' }),
    );
    writeFileSync(
        join(consumer, 'tsconfig.json'),
        JSON.stringify({
            compilerOptions: {
                module: 'NodeNext',
                moduleResolution: 'NodeNext',
                target: 'ES2022',
                strict: true,
                noEmit: true,
                skipLibCheck: false,
                types: [],
            },
            files: ['index.ts'],
        }),
    );
    writeFileSync(
        join(consumer, 'index.ts'),
        [
            "import * as editor from '@aoikisan/text-editor-vue';",
            "import * as doc from '@aoikisan/text-editor-vue/doc';",
            'export const seen = [Object.keys(editor).length, Object.keys(doc).length];',
            '',
        ].join('\n'),
    );
    const run = spawnSync(process.execPath, [tsc, '-p', 'tsconfig.json', '--listFiles'], {
        cwd: consumer,
        encoding: 'utf8',
    });
    const out = `${run.stdout}${run.stderr}`;
    const read = out.split(/\r?\n/).map((line) => line.replaceAll('\\', '/').toLowerCase());
    const base = root.replaceAll('\\', '/').toLowerCase();
    const unread = MUST_READ.filter((file) => !read.includes(`${base}/${file}`.toLowerCase()));
    const errors = out.split(/\r?\n/).filter((line) => /error TS\d+/.test(line));
    if (errors.length) console.error(errors.join('\n'));
    if (unread.length) console.error(`check-nodenext: tsc did not read ${unread.join(', ')}`);
    if (run.status === 0 && !errors.length && !unread.length) {
        console.log(
            `check-nodenext: the package type-checks under NodeNext (${MUST_READ.length} entry files read)`,
        );
        code = 0;
    } else console.error(`check-nodenext: ${errors.length} type error(s), tsc exit ${run.status}`);
} finally {
    // Remove the link alone first, so that nothing below it in the package is touched.
    if (existsSync(link)) unlinkSync(link);
    if (!existsSync(link)) rmSync(consumer, { recursive: true, force: true });
}
process.exitCode = code;
