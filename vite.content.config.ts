import { defineConfig } from 'vite';
import { resolve } from 'node:path';

/**
 * Content script build. MV3 content scripts cannot be ES modules, so this
 * is bundled as a single IIFE with its CSS emitted as content.css.
 */
export default defineConfig({
  resolve: {
    alias: { '@': resolve(__dirname, 'src') },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    sourcemap: false,
    rollupOptions: {
      input: resolve(__dirname, 'src/content/index.ts'),
      output: {
        format: 'iife',
        inlineDynamicImports: true,
        entryFileNames: 'content.js',
        assetFileNames: 'content[extname]',
      },
    },
  },
});
