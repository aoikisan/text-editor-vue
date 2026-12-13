import { describe, expect, it } from 'vitest';
import { parseDoc } from '../src/doc';

const paragraph = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] });

function refused(value: unknown) {
    const result = parseDoc(value);
    if (result.ok) throw new Error('the value passed, and a refusal was expected');
    return result;
}

describe('parseDoc', () => {
    it('gives a valid document back as version 3', () => {
        const result = parseDoc({ version: 3, content: [paragraph('Hello')] });
        expect(result).toEqual({ ok: true, doc: { version: 3, content: [paragraph('Hello')] } });
    });

    it('raises a version 1 and a version 2 document to version 3, content unchanged', () => {
        for (const version of [1, 2]) {
            const result = parseDoc({ version, content: [paragraph('Old')] });
            expect(result).toEqual({ ok: true, doc: { version: 3, content: [paragraph('Old')] } });
        }
    });

    it('answers 400 for a shape fault: a missing field', () => {
        const result = refused({ version: 3 });
        expect(result.status).toBe(400);
        expect(result.issues).toEqual([
            expect.objectContaining({ kind: 'shape', path: ['content'] }),
        ]);
    });

    it('answers 400 for a shape fault: a text of the wrong type', () => {
        const result = refused({
            version: 3,
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 5 }] }],
        });
        expect(result.status).toBe(400);
        expect(result.issues[0]).toMatchObject({ kind: 'shape' });
    });

    it('answers 400 for a field the schema does not have', () => {
        const result = refused({ version: 3, content: [{ ...paragraph('x'), extra: 1 }] });
        expect(result.status).toBe(400);
    });

    it('answers 400 for a node kind that is not a string', () => {
        expect(refused({ version: 3, content: [{ type: 5 }] }).status).toBe(400);
    });

    it('answers 422 for a rule fault: a text over its limit', () => {
        const limited = parseDoc(
            { version: 3, content: [paragraph('a'.repeat(11))] },
            {
                maxTextLength: 10,
            },
        );
        if (limited.ok) throw new Error('the text over the limit passed');
        expect(limited.status).toBe(422);
        expect(limited.issues[0]).toMatchObject({ kind: 'rule' });
    });

    it('answers 422 for an unsafe address, an unknown node kind and a wrong version', () => {
        const link = {
            type: 'paragraph',
            content: [
                {
                    type: 'link',
                    href: 'javascript:alert(1)',
                    content: [{ type: 'text', text: 'x' }],
                },
            ],
        };
        expect(refused({ version: 3, content: [link] }).status).toBe(422);
        expect(refused({ version: 3, content: [{ type: 'marquee' }] }).status).toBe(422);
        expect(refused({ version: 9, content: [] }).status).toBe(422);
    });

    it('answers 422 for a Bulma part in a version 2 document', () => {
        const result = refused({
            version: 2,
            content: [{ type: 'heading', level: 1, size: 2, content: [] }],
        });
        expect(result.status).toBe(422);
        expect(result.issues[0]).toMatchObject({ kind: 'rule', path: ['version'] });
    });

    it('answers 400 when a shape fault and a rule fault come together', () => {
        const result = refused({
            version: 3,
            content: [
                { type: 'paragraph', content: [{ type: 'text', text: 5 }] },
                { type: 'marquee' },
            ],
        });
        expect(result.issues.map((issue) => issue.kind).sort()).toEqual(['rule', 'shape']);
        expect(result.status).toBe(400);
    });
});
