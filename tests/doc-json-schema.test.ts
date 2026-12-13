import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { docJsonSchema } from '../src/doc';

describe('docJsonSchema', () => {
    it('matches the doc.schema.json in the tree (run npm run build and npm run doc:schema when it does not)', () => {
        const file = JSON.parse(readFileSync('doc.schema.json', 'utf8'));
        expect(file).toEqual(docJsonSchema());
    });

    it('is draft 2020-12 and closes the document object', () => {
        const schema = docJsonSchema();
        expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
        expect(schema.required).toEqual(['version', 'content']);
        expect(schema.additionalProperties).toBe(false);
    });

    it('carries a limit given to it, such as a shorter text', () => {
        const text = JSON.stringify(docJsonSchema({ maxTextLength: 77 }));
        expect(text).toContain('"maxLength":77');
        expect(JSON.stringify(docJsonSchema())).not.toContain('"maxLength":77');
    });
});
