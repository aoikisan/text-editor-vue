/**
 * A browser removes tabs and newlines from a URL, and control characters and spaces from
 * its ends, before it reads the scheme. The checks must see the value as the browser does,
 * or `java<tab>script:` passes as a relative URL.
 */
export function asBrowserReads(value: string): string {
    const trimmed = value.trim();
    let start = 0;
    let end = trimmed.length;
    while (start < end && trimmed.charCodeAt(start) <= 0x20) start += 1;
    while (end > start && trimmed.charCodeAt(end - 1) <= 0x20) end -= 1;
    return trimmed.slice(start, end).replace(/[\t\n\r]/g, '');
}
/** Whether an address is a `data:` URL, read as the browser reads it. */
export function isDataUrl(value: string): boolean {
    return /^data:/i.test(asBrowserReads(value));
}
export function isSafeUrl(
    value: string,
    options: { allowRelative: boolean; allowDataImage?: boolean },
): boolean {
    const trimmed = asBrowserReads(value);
    if (!trimmed) return false;
    if (/^(javascript|vbscript):/i.test(trimmed)) return false;
    if (/^data:/i.test(trimmed))
        return Boolean(
            options.allowDataImage && /^data:image\/(png|jpeg|gif|webp);base64,/i.test(trimmed),
        );
    if (/^(https?:|mailto:|tel:|blob:|#)/i.test(trimmed)) return true;
    return options.allowRelative && !/^[a-z][a-z\d+.-]*:/i.test(trimmed);
}
/** Last labels that name a file, not a host: `page.html` stays a relative address. */
const FILE_ENDINGS = new Set([
    'html',
    'htm',
    'php',
    'pdf',
    'png',
    'jpg',
    'jpeg',
    'gif',
    'webp',
    'svg',
    'txt',
    'js',
    'css',
    'json',
    'xml',
]);
const HOST_PATTERN =
    /^((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+)([a-z]{2,24})(?::\d{1,5})?(?:[/?#].*)?$/i;
/**
 * An address typed with no scheme that reads as a host (`example.com`,
 * `google.com/maps`) gets `https://`, so it does not become a relative address of the
 * page that shows it. An address that starts with `/`, `#`, `?` or `.`, one with a
 * scheme, and a file name such as `page.html` are returned as typed.
 */
export function withScheme(value: string): string {
    const trimmed = value.trim();
    const match = HOST_PATTERN.exec(trimmed);
    if (!match) return trimmed;
    const ending = (match[2] ?? '').toLowerCase();
    const oneDot = (match[1] ?? '').split('.').length === 2;
    if (oneDot && FILE_ENDINGS.has(ending)) return trimmed;
    return `https://${trimmed}`;
}
export function normalizeUrl(
    value: string,
    options: { relativeUrls: boolean; removeScriptHost: boolean; convertUrls: boolean },
): string {
    const trimmed = value.trim();
    if (
        !options.convertUrls ||
        options.relativeUrls ||
        /^(data:|blob:|#|mailto:|tel:)/i.test(trimmed)
    )
        return trimmed;
    try {
        const url = new URL(trimmed, window.location.href);
        return options.removeScriptHost && url.origin === window.location.origin
            ? `${url.pathname}${url.search}${url.hash}`
            : url.href;
    } catch {
        return trimmed;
    }
}
