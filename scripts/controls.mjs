// Writes tests/controls/controls.json, the list of the editor's controls, from the
// package's configuration and the templates of its dialogs.
//
//   node scripts/controls.mjs          write the list
//   node scripts/controls.mjs --check  exit 1 when the file on disk is not the list
//
// "npm test" makes the same comparison, so a stale file fails the build either way.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const target = fileURLToPath(new URL('../tests/controls/controls.json', import.meta.url));
const check = process.argv.includes('--check');

const server = await createServer({
    root,
    configFile: false,
    logLevel: 'error',
    server: { middlewareMode: true, ws: false, hmr: false },
    optimizeDeps: { noDiscovery: true },
    appType: 'custom',
});
try {
    const { buildControlList, serializeControlList } = await server.ssrLoadModule(
        '/tests/controls/build-list.ts',
    );
    const list = buildControlList();
    const text = serializeControlList(list);
    if (check) {
        let current = null;
        try {
            current = readFileSync(target, 'utf8').replace(/\r\n/g, '\n');
        } catch {
            current = null;
        }
        if (current !== text) {
            console.error('tests/controls/controls.json is stale: run "npm run controls"');
            process.exitCode = 1;
        } else {
            console.log(`controls.json is current: ${list.entries.length} controls`);
        }
    } else {
        writeFileSync(target, text);
        console.log(`wrote tests/controls/controls.json: ${list.entries.length} controls`);
    }
} finally {
    await server.close();
}
