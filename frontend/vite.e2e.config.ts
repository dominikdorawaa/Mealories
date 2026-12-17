import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  envDir: 'e2e',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [{ find: /^@clerk\/react$/, replacement: fileURLToPath(new URL('./e2e/clerkStub.tsx', import.meta.url)) }],
  },
})
