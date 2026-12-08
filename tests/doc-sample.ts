import type { Doc } from '../src/doc';

/** One document that holds every kind of node the shape names. */
export function sampleDoc(): Doc {
    return {
        version: 1,
        content: [
            {
                type: 'heading',
                level: 2,
                align: 'center',
                content: [{ type: 'text', text: 'Title' }],
            },
            {
                type: 'paragraph',
                content: [
                    { type: 'text', text: 'Plain ' },
                    { type: 'text', text: 'bold italic', marks: ['bold', 'italic'] },
                    { type: 'break' },
                    { type: 'text', text: 'red', color: 'rgb(255, 0, 0)', size: '18px' },
                    {
                        type: 'link',
                        href: 'https://example.com/a?b=1&c=2',
                        newTab: true,
                        content: [{ type: 'text', text: 'a link' }],
                    },
                    { type: 'image', src: '/images/one.png', alt: 'One', width: 120, height: 80 },
                ],
            },
            {
                type: 'quote',
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Quoted' }] }],
            },
            { type: 'codeBlock', text: 'if (a < b && c > d) { run(); }' },
            {
                type: 'list',
                kind: 'numbered',
                items: [
                    {
                        content: [
                            { type: 'paragraph', content: [{ type: 'text', text: 'First' }] },
                        ],
                    },
                ],
            },
            {
                type: 'list',
                kind: 'checklist',
                items: [
                    {
                        checked: true,
                        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Done' }] }],
                    },
                    {
                        checked: false,
                        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Open' }] }],
                    },
                ],
            },
            {
                type: 'table',
                rows: [
                    {
                        cells: [
                            {
                                header: true,
                                colspan: 2,
                                content: [
                                    {
                                        type: 'paragraph',
                                        content: [{ type: 'text', text: 'Head' }],
                                    },
                                ],
                            },
                        ],
                    },
                    {
                        cells: [
                            {
                                content: [
                                    { type: 'paragraph', content: [{ type: 'text', text: 'A' }] },
                                ],
                            },
                            {
                                content: [
                                    { type: 'paragraph', content: [{ type: 'text', text: 'B' }] },
                                ],
                            },
                        ],
                    },
                ],
            },
            { type: 'rule' },
        ],
    };
}

/** A document with one paragraph that holds the given inline nodes. */
export function paragraphOf(...content: unknown[]): unknown {
    return { version: 1, content: [{ type: 'paragraph', content }] };
}
