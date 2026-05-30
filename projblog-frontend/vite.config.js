// Vite config: enables the React plugin (JSX/Fast Refresh) and Tailwind v4.
// Vite is the dev server + bundler. It serves your code in dev with native
// ES modules (no bundling) — that's why it's so fast.
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
  },
})
