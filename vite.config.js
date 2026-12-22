import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Règles de sécurité de la page, posées seulement dans la version construite :
// le serveur de développement a besoin de ses propres scripts.
const csp = {
  name: 'csp',
  apply: 'build',
  transformIndexHtml: () => [{
    tag: 'meta', injectTo: 'head-prepend',
    attrs: { 'http-equiv': 'Content-Security-Policy', content: "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'none'" },
  }],
}

export default defineConfig({ plugins: [react(), csp], base: './', build: { outDir: 'dist' }, server: { port: 5173, strictPort: true } })
