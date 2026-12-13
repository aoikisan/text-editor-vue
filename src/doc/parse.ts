import type { z } from 'zod';
import { createDocSchema, docSchema, type Doc, type DocLimits } from './schema';

/**
 * What kind of fault an issue is, as an API answers it. A shape fault is a value of the
 * wrong type, a missing field or a field the schema does not have: the request is
 * malformed, 400. A rule fault is a value of the right type that the schema does not
 * allow (over a limit, an unsafe address, an unknown kind of node, a Bulma part in an
 * older document): the request is well formed and breaks a rule, 422.
 */
export type DocIssueKind = 'shape' | 'rule';

export interface DocIssue {
    kind: DocIssueKind;
    /** Where the fault is, from the document's root. */
    path: (string | number)[];
    message: string;
}

export type ParseDocResult =
    { ok: true; doc: Doc } | { ok: false; status: 400 | 422; issues: DocIssue[] };

/** The codes of issues that are a value of the right type outside what is allowed. */
const RULE_CODES = new Set([
    'too_big',
    'too_small',
    'invalid_value',
    'invalid_format',
    'not_multiple_of',
    'custom',
]);

function valueAt(root: unknown, path: PropertyKey[]): unknown {
    let value = root;
    for (const key of path) {
        if (value === null || typeof value !== 'object') return undefined;
        value = (value as Record<PropertyKey, unknown>)[key];
    }
    return value;
}

function kindOf(issue: z.core.$ZodIssue, input: unknown): DocIssueKind {
    if (RULE_CODES.has(issue.code)) return 'rule';
    if (issue.code !== 'invalid_union') return 'shape';
    // An unknown kind of node: a string the discriminator does not list is a rule fault,
    // anything else in that place is a value of the wrong type.
    if (issue.errors.length === 0)
        return typeof valueAt(input, issue.path) === 'string' ? 'rule' : 'shape';
    // A union of literals, such as the version: every branch refused the value itself.
    return issue.errors.every((branch) => branch.every((inner) => inner.code === 'invalid_value'))
        ? 'rule'
        : 'shape';
}

/**
 * Checks a value against the document schema and says how an API should answer it. A
 * document that passes comes back as version 3, whatever version it was saved as. A
 * value that fails comes back with every issue, each marked as a shape or a rule fault,
 * and with the status to answer: 400 when any issue is a shape fault, else 422.
 */
export function parseDoc(value: unknown, limits?: Partial<DocLimits>): ParseDocResult {
    const result = (limits ? createDocSchema(limits) : docSchema).safeParse(value);
    if (result.success) return { ok: true, doc: result.data };
    const issues = result.error.issues.map((issue): DocIssue => ({
        kind: kindOf(issue, value),
        path: issue.path.map((key) => (typeof key === 'symbol' ? String(key) : key)),
        message: issue.message,
    }));
    return {
        ok: false,
        status: issues.some((issue) => issue.kind === 'shape') ? 400 : 422,
        issues,
    };
}
