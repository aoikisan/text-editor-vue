/**
 * A browser removes tabs and newlines from a URL, and control characters and spaces from
 * its ends, before it reads the scheme. The checks must see the value as the browser does,
 * or `java<tab>script:` passes as a relative URL.
 */
function asBrowserReads(value: string): string {
    const trimmed = value.trim();
    let start = 0;
    let end = trimmed.length;
    while (start < end && trimmed.charCodeAt(start) <= 0x20) start += 1;
    while (end > start && trimmed.charCodeAt(end - 1) <= 0x20) end -= 1;
    return trimmed.slice(start, end).replace(/[\t\n\r]/g, '');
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
