// Serves the page that drives every control of the built editor, and writes what the
// page reads back into tests/controls/cases.json.
//
//   npm run build
//   node scripts/controls-page.mjs        then open the address it prints in a browser
//
// The page presses each control of tests/controls/controls.json with the input of its
// cases, reads the HTML the editor wrote and the document made of it, and posts both
// here. This script prints one line per control and the count, and puts "editorWrites",
// "document" and "seen" into each case. It changes nothing else in a case.
//
// "?only=<pattern>" in the address drives only the controls whose id matches.
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serializeCases } from './controls-cases.mjs';

const root = normalize(fileURLToPath(new URL('..', import.meta.url)));
const casesFile = join(root, 'tests', 'controls', 'cases.json');
const port = Number(process.env.PORT ?? 4173);
const TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.map': 'application/json; charset=utf-8',
};

function record(body) {
    const { results, lines, controls } = JSON.parse(body);
    const cases = JSON.parse(readFileSync(casesFile, 'utf8'));
    let written = 0;
    for (const result of results) {
        const target = cases[result.id]?.[result.index];
        if (!target) throw new Error(`The page sent a case that is not in cases.json: ${result.id}`);
        target.editorWrites = result.editorWrites;
        target.document = result.document;
        if (result.seen === undefined) delete target.seen;
        else target.seen = result.seen;
        written += 1;
    }
    writeFileSync(casesFile, serializeCases(cases));
    for (const line of lines) console.log(line);
    console.log(`controls driven: ${lines.length} of ${controls} in the list`);
    console.log(`cases written: ${written}`);
    return { written };
}

const server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', `http://localhost:${port}`);
    if (request.method === 'POST' && url.pathname === '/observed') {
        let body = '';
        request.on('data', (chunk) => (body += chunk));
        request.on('end', () => {
            try {
                const done = record(body);
                response.writeHead(200, { 'content-type': TYPES['.json'] });
                response.end(JSON.stringify(done));
            } catch (error) {
                console.error(String(error));
                response.writeHead(500, { 'content-type': TYPES['.json'] });
                response.end(JSON.stringify({ error: String(error) }));
            }
        });
        return;
    }
    const path = url.pathname === '/' ? '/tests/controls/page/index.html' : url.pathname;
    const file = normalize(join(root, decodeURIComponent(path)));
    if (!file.startsWith(root + (root.endsWith(sep) ? '' : sep)) && file !== root) {
        response.writeHead(403).end();
        return;
    }
    if (!existsSync(file) || !statSync(file).isFile()) {
        response.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
        return;
    }
    response.writeHead(200, {
        'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
        'cache-control': 'no-store',
    });
    response.end(readFileSync(file));
});
server.listen(port, '127.0.0.1', () => {
    console.log(`open http://localhost:${port}/ in a browser; Ctrl+C stops this server`);
});
