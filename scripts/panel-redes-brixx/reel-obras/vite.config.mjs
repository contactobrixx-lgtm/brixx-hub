// Página de prueba para grabar el recorrido de Sauna Valli (Recorrido.tsx) como reel del post 9.
// Uso (desde la raíz del repo): npx vite --config scripts/panel-redes-brixx/reel-obras/vite.config.mjs
//   y después: node scripts/panel-redes-brixx/reel-obras/grabar.cjs <trabajo>/fr
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
const R = resolve(import.meta.dirname, '../../..')
export default {
  root: import.meta.dirname,
  publicDir: R + '/public',
  plugins: [
    react(),
    {
      // Sin Supabase: las rutas del material son del sitio
      name: 'sin-supabase',
      enforce: 'pre',
      resolveId(id) { if (id.endsWith('/lib/supabase')) return '\0sb' },
      load(id) { if (id === '\0sb') return 'export const supabase={storage:{from:()=>({getPublicUrl:(p)=>({data:{publicUrl:p}})})}}' },
    },
  ],
  resolve: { alias: { '@src': R + '/src' } },
  server: { port: 5199, fs: { allow: [R] } },
}
