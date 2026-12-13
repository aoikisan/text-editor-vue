// Writes doc.schema.json, the document as JSON Schema, from the built `doc` entry. With
// --check it writes nothing and exits non-zero when the file in the tree is missing or
// differs from what the schema gives now. Run after `npm run build`.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const file = resolve('doc.schema.json');
const check = process.argv.includes('--check');
const { docJsonSchema } = await import(pathToFileURL(resolve('dist/doc.js')).href);
const text = `${JSON.stringify(docJsonSchema(), null, 4)}\n`;

if (!check) {
    writeFileSync(file, text);
    console.log(`doc-schema: wrote ${file}`);
} else {
    let current = null;
    try {
        current = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
    } catch {
        current = null;
    }
    if (current === null) {
        console.error(`doc-schema: ${file} is missing; run npm run doc:schema`);
        process.exitCode = 1;
    } else if (current !== text) {
        console.error(`doc-schema: ${file} is stale against the schema; run npm run doc:schema`);
        process.exitCode = 1;
    } else {
        console.log(`doc-schema: ${file} is current`);
    }
}
