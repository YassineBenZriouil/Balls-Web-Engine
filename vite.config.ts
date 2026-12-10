import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import wasm from 'vite-plugin-wasm';

export default defineConfig({
  // wasm(): Rapier's bundler build imports its .wasm as an ES module; the plugin
  // emits it as its own hashed asset (cached for a year) instead of inlined base64.
  plugins: [react(), tailwindcss(), wasm()],
  build: {
    rolldownOptions: {
      output: {
        // Keep React in its own long-lived chunk. motion is left to the default
        // splitting so it only loads with the lazy React Bits pieces (hero title,
        // header count); a manual group here makes the entry import it eagerly.
        // three.js and Rapier's JS glue get their own chunks too (the .wasm is a separate asset); both are
        // only imported by the lazily loaded 3D stage, so the page and the hero card
        // come up before them.
        codeSplitting: {
          groups: [
            { name: 'react', test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 30 },
            { name: 'three', test: /[\\/]node_modules[\\/]three[\\/]/, priority: 20 },
            { name: 'rapier', test: /[\\/]node_modules[\\/]@dimforge[\\/]/, priority: 20 },
          ],
        },
      },
    },
  },
});
