export function cssUnit(value: number | string | undefined): string | undefined {
    if (value === undefined || value === '') return undefined;
    return typeof value === 'number' ? `${Math.max(0, value)}px` : value;
}
/**
 * A length as typed in a dialog. A number with no unit is not a length a browser takes,
 * so it is read as pixels; a value with a unit is returned as typed.
 */
export function withPixels(value: string | undefined): string {
    const trimmed = (value ?? '').trim();
    return /^\d+(?:\.\d+)?$/.test(trimmed) ? `${trimmed}px` : trimmed;
}
export function pixelValue(value: number | string | undefined, fallback: number): number {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    const parsed = typeof value === 'string' ? Number.parseFloat(value) : Number.NaN;
    return Number.isFinite(parsed) ? parsed : fallback;
}
