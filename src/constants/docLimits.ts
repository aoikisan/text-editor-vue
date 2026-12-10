/**
 * The two limits of the document that a dialog of the editor can go over: the length
 * of an address and the length of a text. The schema takes its defaults from here, and
 * the dialogs refuse a value over them, because `htmlToDoc` refuses the whole document
 * for one such value, not only the value.
 */
export const MAX_URL_LENGTH = 2048;
export const MAX_TEXT_LENGTH = 100000;

/** The message of a dialog for a field whose value is over its limit. */
export function overLimitMessage(field: string, limit: number): string {
    return `${field} is over ${limit} characters, the most a document keeps.`;
}
