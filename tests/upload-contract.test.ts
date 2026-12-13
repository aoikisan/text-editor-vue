// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { computed } from 'vue';
import { defaultEditorConfig, readUploadResponse } from '../src';
import { useEditorUpload } from '../src/composables/useEditorUpload';
import type { ResolvedEditorInit } from '../src/types';

describe('readUploadResponse', () => {
    it('gives the address of a stored file', () => {
        expect(readUploadResponse(true, 201, { url: '/media/a.png' })).toBe('/media/a.png');
    });

    it("throws a refusal with the endpoint's own sentence", () => {
        expect(() =>
            readUploadResponse(false, 422, { error: 'An SVG file is not accepted.' }),
        ).toThrow(new Error('An SVG file is not accepted.'));
    });

    it('throws a refusal with the status when its body has no sentence', () => {
        expect(() => readUploadResponse(false, 500, null)).toThrow(
            new Error('Image upload failed (500).'),
        );
        expect(() => readUploadResponse(false, 413, { error: '  ' })).toThrow(
            new Error('Image upload failed (413).'),
        );
    });

    it('throws when a stored file comes back with no address', () => {
        expect(() => readUploadResponse(true, 200, { path: '/a.png' })).toThrow(
            'did not contain a URL',
        );
    });
});

describe('the editor against an upload endpoint', () => {
    afterEach(() => vi.unstubAllGlobals());

    function uploaderAnswering(status: number, body: unknown) {
        const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
        vi.stubGlobal('fetch', fetchMock);
        vi.stubGlobal(
            'URL',
            Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }),
        );
        const config = computed(
            (): ResolvedEditorInit =>
                ({
                    ...defaultEditorConfig,
                    imagesUploadUrl: '/upload',
                }) as ResolvedEditorInit,
        );
        return { upload: useEditorUpload(config), fetchMock };
    }

    const png = () => new File([new Uint8Array([137, 80, 78, 71])], 'a.png', { type: 'image/png' });

    it('posts the file in the field named file and returns the address', async () => {
        const { upload, fetchMock } = uploaderAnswering(201, { url: '/media/a.png' });
        await expect(upload.upload(png())).resolves.toBe('/media/a.png');
        const body = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1]
            .body as FormData;
        expect(body.get('file')).toBeInstanceOf(File);
    });

    it("shows the endpoint's sentence for a refused file", async () => {
        const { upload } = uploaderAnswering(422, { error: 'The file is over 10 MB.' });
        await expect(upload.upload(png())).rejects.toThrow('The file is over 10 MB.');
        expect(upload.state.error).toBe('The file is over 10 MB.');
    });
});
