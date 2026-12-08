import { fileURLToPath, URL } from 'node:url';
import { existsSync, readFileSync, statSync } from 'node:fs';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';

export default defineConfig({
    plugins: [
        vue({
            script: {
                fs: {
                    fileExists: (file) => existsSync(file) && statSync(file).isFile(),
                    readFile: (file) => readFileSync(file, 'utf8'),
                },
            },
        }),
        dts({ tsconfigPath: './tsconfig.build.json', insertTypesEntry: true }),
    ],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    build: {
        lib: {
            // Two entries: the editor, and the document (schema and converters), which
            // loads no Vue component and no stylesheet so a server can import it.
            entry: {
                'text-editor-vue': fileURLToPath(new URL('./src/index.ts', import.meta.url)),
                doc: fileURLToPath(new URL('./src/doc/index.ts', import.meta.url)),
            },
            formats: ['es'],
            fileName: (_format, name) => `${name}.js`,
            cssFileName: 'style',
        },
        rollupOptions: { external: ['vue', 'zod'], output: { globals: { vue: 'Vue' } } },
        sourcemap: true,
    },
});
