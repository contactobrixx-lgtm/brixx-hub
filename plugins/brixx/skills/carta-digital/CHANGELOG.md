# Changelog · carta-digital

## 2.1.0 · 2026-12-31 (plugin brixx 1.11.0)
- La receta del 3D pasó a la skill nueva `tienda-3d` (`references/modelos.md`), dueña de todo el 3D de brixx; la carta la usa desde ahí.
- Cobro en línea (si el local lo pide) con las reglas de `tienda-ecommerce` (`references/checkout.md`).

## 2.0.0 · 2026-12-23 (plugin brixx 1.9.0)
- Pasa al plugin brixx (antes era una skill suelta del catálogo de la organización).
- **Integrada con la herramienta 3D de brixx**: Paso 7 bis (qué platos, modelos de Meshy a mano, medida real, compresión, "Ver en 3D" con la escena de estudio y "Ver en tu mesa") y `references/3d.md` con la receta completa (`estudio.js`, `model-viewer`, `gltf-transform`, `.usdz`, tipos en `vercel.json`, precios del catálogo).
- Dos caminos con la misma herramienta: carta a medida (esta skill) o carta rápida del hub (Plantillas 3D, `/cartas`).
- Se publica en el hub (`public/material/carta-<local>.html` + carpeta), ya no en Netlify; registro con ficha en Demos web por URL relativa, carpeta sin duplicar y en `contacto` (la demo no mueve de etapa), servicios de carta del catálogo y video en la carpeta del cliente.
