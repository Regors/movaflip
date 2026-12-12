import {defineConfig} from 'vite'

// Two pages: the editor window and the card shown over other applications.
export default defineConfig({
  build: {rollupOptions: {input: {main: 'index.html', card: 'card.html'}}}
})
