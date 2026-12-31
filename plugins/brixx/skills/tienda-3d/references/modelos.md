# Platos y productos en 3D: la herramienta 3D de brixx

Lo mismo sirve para las cartas a medida (`public/material/carta-<local>.html`), las cartas y tiendas del hub (`/cartas`, `/c/:token`) y los productos de la Tienda 3D.

## Piezas

| Pieza | Dónde | Qué hace |
|---|---|---|
| Escena de estudio | `src/features/cartas/estudio.ts` → `public/material/comun/estudio.js` (`npm run build:estudio`, `vite.estudio.config.ts`) | three.js con luz de estudio (reflejos de `RoomEnvironment`, luz cálida con sombra suave, relleno y contraluz), sombra en el piso, cámara que entra con un vuelo y gira sola hasta que la tocan, vistas General / Frente / Detalle con encuadre automático y fondos con fundido. Se crea al tocar "Ver en 3D" y se destruye al cerrar. **Rearmar `estudio.js` cada vez que cambie `estudio.ts`.** |
| Ver en tu mesa | `public/material/comun/model-viewer.min.js` (copia local de `@google/model-viewer`) | Realidad aumentada: `ar-modes="webxr scene-viewer quick-look"`, `ios-src` con el `.usdz`. Poner `ModelViewerElement.minimumRenderScale = 1` (si no, baja la resolución y se ve pixelado) y `ar` como booleano. |
| Tipos de archivo | `vercel.json` | `.usdz` = `model/vnd.usdz+zip` y `.glb` = `model/gltf-binary` (ya está). |
| Carta del hub | `agentes/cartas.ts`, `features/cartas/` | Fotos de estudio (Hailuo o Runway), video girando, modelo con Meshy o Tripo (`modelo_plato`) o subido a mano (`modelo_real_plato`), escena con `Visor3D`. |

Ejemplo completo de carta a medida con 3D: `public/material/carta-moritz.html` (`abrirEstudio`, `cargarMV`, platos con `model` en los datos) y `carta-eddies.html` (riel "Miralas en 3D", fondos Negro / Rojo / Crema).

## Modelos a mano (lo que prefieren los socios)

Medidas de referencia de ropa y objetos: una prenda, su largo (remera 70 cm, campera 75, pantalón 100); un bolso, su lado más largo (30–45 cm); un objeto de deco, su alto.

1. El socio hace el modelo en la web de **Meshy** (image-to-3D) desde la mejor foto del plato real, con **Textura** prendida, y pasa el `.glb` y el `.usdz`.
2. **Medida real primero** (el lado más largo): hamburguesa 13–15 cm, plato o tabla 24–32 cm (en Moritz: hamburguesa 15, pancakes 24, avocado toast 26, lomo y croissants 32). Escalar **antes** de cuantizar (después se apaga el brillo).
3. **Comprimir con el recorte mínimo**, sin tocar las texturas:
   `gltf-transform optimize entrada.glb salida.glb --simplify-ratio 0 --simplify-error 0.0001 --texture-compress false --compress quantize`
   Si el original es chico, sin simplificar. Sin meshopt (no depender de su decodificador).
4. **`.usdz` desde el `.glb` sin cuantizar**: exportar con `USDZExporter` de three.js (texturas de 2048) y pasarlo a binario (`.usdc` con `usd-core`, `UsdUtils.CreateNewARKitUsdzPackage`).
5. Quedan de 7 a 25 MB el `.glb` y de 11 a 32 MB el `.usdz` (tope 50 MB). Un original de 100 MB se baja con el recorte mínimo y el mapa de relieve en JPEG de calidad 95 a la misma resolución.
6. **Comparar con el original** (frente, costado y de cerca) antes de cargarlo. La calidad manda: tiene que verse como si el plato estuviera ahí.

## En la carta

- Datos del plato: `model: '<nombre>'` → `carta-<local>/<nombre>.glb` y `.usdz`. Mientras no tenga foto, su `.jpg` es una captura del modelo sobre el fondo de la carta.
- Detalle: primero la foto y el botón **Ver en 3D** → funde a la escena de estudio → **Ver en tu mesa** (con botón para volver a la foto).
- Favoritos: los platos en 3D van primeros con la pastilla "Ver en 3D".
- `model-viewer` se monta solo para la realidad aumentada y se abre con `activateAR()` desde el botón propio.
- Navegador dentro de Instagram o WhatsApp: no abre la realidad aumentada; avisar "abrí la carta en Safari o Chrome".

## Precios (catálogo del hub, 0068)

Carta digital USD 250 + 25/mes (sin 3D) · **Carta digital 3D** USD 500 + 50/mes (hasta 4 platos en 3D, la recomendada) · Carta 3D completa USD 800 + 70/mes (todos en 3D desde fotos de los platos reales, dominio propio y QR diseñados) · Plato extra en 3D USD 70. Los precios vigentes son los del catálogo del hub: leerlos de ahí.
