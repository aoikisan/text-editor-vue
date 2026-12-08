// How tests/controls/cases.json is written: one control per block, one case per line,
// so a change to one case is one changed line.
export function serializeCases(cases) {
    const blocks = Object.entries(cases).map(([id, own]) => {
        const lines = own.map((one) => `    ${JSON.stringify(one)}`);
        return `  ${JSON.stringify(id)}: [\n${lines.join(',\n')}\n  ]`;
    });
    return `{\n${blocks.join(',\n')}\n}\n`;
}
