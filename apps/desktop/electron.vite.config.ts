import { resolve } from 'node:path';
import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';

// Workspace packages ship TypeScript sources, so they must be bundled, not externalized.
const workspacePackages = ['@churchslide/core', '@churchslide/render', '@churchslide/storage'];

export default defineConfig({
  main: {
    build: {
      externalizeDeps: { exclude: workspacePackages },
    },
  },
  preload: {
    build: {
      // Sandboxed preload scripts must be CommonJS.
      rolldownOptions: {
        output: { format: 'cjs', entryFileNames: '[name].cjs' },
      },
    },
  },
  renderer: {
    plugins: [react()],
    build: {
      rolldownOptions: {
        input: {
          control: resolve(import.meta.dirname, 'src/renderer/control.html'),
          output: resolve(import.meta.dirname, 'src/renderer/output.html'),
        },
      },
    },
  },
});
