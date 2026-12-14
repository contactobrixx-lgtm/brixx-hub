import { defineConfig } from 'vite'

// La escena de estudio 3D (src/features/cartas/estudio.ts) compilada sola, con three.js adentro, para las cartas hechas
// a mano en public/material (carta-moritz.html, carta-eddies.html). Se rearma con `npm run build:estudio` al cambiar estudio.ts.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'public/material/comun',
    emptyOutDir: false,
    copyPublicDir: false,
    lib: { entry: 'src/features/cartas/estudio.ts', formats: ['es'], fileName: () => 'estudio.js' },
  },
})
