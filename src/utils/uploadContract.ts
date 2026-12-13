/**
 * The contract between the editor and an image upload endpoint, when the editor posts the
 * file itself (`imagesUploadUrl`, with no `imagesUploadHandler`).
 *
 * The request is a `multipart/form-data` POST with the file in the field named by
 * `uploadFieldName` (`file` unless it is set), and the headers and credentials the
 * editor is given.
 *
 * The endpoint answers:
 * - a stored file: a 2xx status and an `UploadSuccess` body, the address the document
 *   will hold for the image;
 * - a refused file: a 4xx status, 422 for a file of a type or a size it does not take,
 *   and an `UploadRefusal` body, one sentence the editor shows the author as it is.
 */
export interface UploadSuccess {
    url: string;
}

export interface UploadRefusal {
    error: string;
}

/** The field the file is sent in when `uploadFieldName` is not set. */
export const DEFAULT_UPLOAD_FIELD_NAME = 'file';

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

/**
 * Reads an upload endpoint's answer as the contract above says. It returns the address of
 * a stored file and throws for a refusal, with the endpoint's own sentence when its body
 * has one, else with the status.
 */
export function readUploadResponse(ok: boolean, status: number, body: unknown): string {
    if (!ok) {
        const sentence = isRecord(body) && typeof body.error === 'string' ? body.error.trim() : '';
        throw new Error(sentence || `Image upload failed (${status}).`);
    }
    if (isRecord(body) && typeof body.url === 'string') return body.url;
    throw new Error(
        'The upload response did not contain a URL. Configure resolveUploadedImageUrl.',
    );
}
