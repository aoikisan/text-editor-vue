// Runs the controls page on its routes in headless Chrome, one route after the other,
// and prints the line the page's server writes for each.
//
//   npm run build
//   node scripts/controls-routes-run.mjs                    every route
//   node scripts/controls-routes-run.mjs layout/compact     the routes named
//
// It starts scripts/controls-page.mjs itself, on PORT (4173 when unset), and stops it
// at the end. Each run is recorded in tests/controls/routes.json by that server; no
// case in cases.json changes. A route takes some minutes.
//
// CHROME names the browser to run when it is not in one of the usual places.
// ROUTE_TIMEOUT is the number of seconds one route may take (1800 when unset).
//
// Exit 0: every route asked for was recorded and none wrote other HTML than cases.json
// has. Exit 1: a route differs, or gave no result. Exit 2: the run could not start.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROUTES } from './controls-routes.mjs';

const root = normalize(fileURLToPath(new URL('..', import.meta.url)));
const port = Number(process.env.PORT ?? 4173);
const timeout = Number(process.env.ROUTE_TIMEOUT ?? 1800) * 1000;
const BROWSERS = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
];

function stop(message) {
    console.error(message);
    process.exit(2);
}

const routes = process.argv.slice(2);
const unknown = routes.filter((route) => !ROUTES.includes(route));
if (unknown.length > 0)
    stop(`Not a route of the controls page: ${unknown.join(', ')}. Routes: ${ROUTES.join(', ')}`);
const asked = routes.length > 0 ? routes : ROUTES;

if (!existsSync(join(root, 'dist', 'text-editor-vue.js')))
    stop('dist/text-editor-vue.js is not there: run "npm run build" first');
if (!Number.isFinite(timeout) || timeout <= 0) stop('ROUTE_TIMEOUT is not a number of seconds');

const browser = process.env.CHROME ?? BROWSERS.find((path) => existsSync(path));
if (!browser || !existsSync(browser))
    stop(`No Chrome found${process.env.CHROME ? ` at ${process.env.CHROME}` : ''}: set CHROME`);

// The server's output is the record of the run: one "route <name>: ..." line per route.
let output = '';
let serverExit = null;
const server = spawn(process.execPath, [join(root, 'scripts', 'controls-page.mjs')], {
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
});
server.stdout.on('data', (chunk) => (output += chunk));
server.stderr.on('data', (chunk) => (output += chunk));
server.on('exit', (code) => (serverExit = code ?? 1));

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Waits until the server's output has a line that starts with `start`, and returns it. */
async function lineStarting(start, limit) {
    const end = Date.now() + limit;
    while (Date.now() < end) {
        const line = output.split(/\r?\n/).find((own) => own.startsWith(start));
        if (line) return line;
        if (serverExit !== null) return null;
        await pause(500);
    }
    return null;
}

const profile = mkdtempSync(join(tmpdir(), 'controls-routes-'));
let failed = 0;
let notStarted = null;
try {
    if (!(await lineStarting('open http://', 15000)))
        notStarted = `The page server did not start on port ${port}:\n${output.trim()}`;
    for (const route of notStarted ? [] : asked) {
        const began = Date.now();
        const errorsBefore = output.split('Error').length;
        const chrome = spawn(
            browser,
            [
                '--headless=new',
                '--disable-gpu',
                '--no-first-run',
                `--user-data-dir=${profile}`,
                '--window-size=1280,900',
                `http://localhost:${port}/${route}`,
            ],
            { stdio: 'ignore' },
        );
        const gone = new Promise((resolve) => chrome.on('exit', resolve));
        chrome.on('error', (error) => (output += `\nError: the browser did not run: ${error}\n`));
        // The page posts once, at the end of its run; a failed post is an "Error" line.
        let line = null;
        const end = Date.now() + timeout;
        while (Date.now() < end && serverExit === null) {
            line = output.split(/\r?\n/).find((own) => own.startsWith(`route ${route}:`)) ?? null;
            if (line || output.split('Error').length > errorsBefore) break;
            await pause(1000);
        }
        chrome.kill();
        await Promise.race([gone, pause(10000)]);
        const seconds = Math.round((Date.now() - began) / 1000);
        const differ = line ? Number(/, (\d+) differ$/.exec(line)?.[1] ?? NaN) : NaN;
        if (line && differ === 0) {
            console.log(`${line} (${seconds} s)`);
        } else if (line) {
            failed += 1;
            console.log(`${line} (${seconds} s) - FAILED: see tests/controls/routes.json`);
        } else {
            failed += 1;
            const error = output.split(/\r?\n/).findLast((own) => own.includes('Error'));
            console.log(
                `route ${route}: NO RESULT after ${seconds} s${error ? ` - ${error}` : ''}`,
            );
        }
    }
} finally {
    server.kill();
    try {
        rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
    } catch {
        console.error(`The browser profile could not be removed: ${profile}`);
    }
}
if (notStarted) stop(notStarted);
console.log(`routes run: ${asked.length}, failed: ${failed}`);
process.exitCode = failed > 0 ? 1 : 0;
