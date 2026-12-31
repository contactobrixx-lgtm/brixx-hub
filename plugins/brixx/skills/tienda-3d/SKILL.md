---
name: tienda-3d
description: La herramienta 3D premium de brixx: productos, prendas o platos en 3D con escena de estudio, "Ver en tu casa / Ver en tu mesa" (realidad aumentada a tamaño real), perchero 3D y looks para indumentaria, y las Plantillas 3D del hub (/cartas, link público /c/:token). Se suma a cualquier página (tienda ecommerce, landing, carta digital, catálogo) cuando le suma a la marca; hoy se usa sobre todo con marcas de ropa. Usar para "tienda 3D para @marca", "producto en 3D", "ver en tu casa", "realidad aumentada", "perchero", "modelo 3D de…", "sumá el 3D a…".
---

# Tienda 3D (herramienta premium)

Es **la dueña de todo el 3D de brixx**: las demás skills (`tienda-ecommerce`, `landing-alta-conversion`,
`carta-digital`, `catalogo-cotizador`) no explican el 3D, lo piden acá. No depende del tipo de cliente: se suma a
cualquier página cuando el producto se luce mejor girando o puesto en la casa del cliente.

## 1. ¿Suma el 3D?

| Sí | No (o todavía no) |
|---|---|
| Ropa y accesorios de una marca que quiere destacarse (perchero, looks) | Cientos de productos que cambian todas las semanas |
| Objetos donde el tamaño importa: deco, muebles, bolsos, calzado, electro chico | Repuestos y productos que se compran por código (va mejor `catalogo-cotizador`) |
| Platos emblema de un bar o restaurante (con `carta-digital`) | Servicios sin un objeto que mostrar |
| Lanzamiento de un producto estrella (en una landing) | Sin fotos buenas del producto real (primero las fotos) |

Pocos productos en 3D muy bien hechos venden más que muchos mediocres: arrancar por 1 a 4, los más fotogénicos.

## 2. Elegir el camino

| Caso | Camino |
|---|---|
| Demo rápida o tienda chica de ropa u objetos | **Tienda 3D del hub** (`/cartas` → tipo `tienda`, diseño `urbana` para moda o `running` para deportiva): Claude escribe la tienda, la IA hace las fotos sin fondo y los modelos, link público `/c/:token` y `/c/:token?p=<id>` por producto (para el QR al lado del artículo). |
| Plantilla general por rubro (marca inventada) | **Plantillas 3D** del hub (`/cartas`, agrupadas por rubro); **Personalizar** arma la de una marca y va a Demos web y a su carpeta. |
| Página a medida (tienda propia, landing, carta) | La **escena de estudio** (`public/material/comun/estudio.js`) + "Ver en tu casa" con `model-viewer`, como en `carta-moritz.html`. |
| La marca ya vende en Tiendanube o Shopify | Tienda 3D del hub (o una página a medida) y el botón de compra lleva a la ficha de su tienda (`tienda-ecommerce`). |

## 3. Modelos

- **A mano** (lo que prefieren los socios, sale mejor): el socio los hace en la web de Meshy con **Textura** prendida
  y pasa el `.glb` y el `.usdz`. Receta exacta (medida real, compresión, `.usdz`, comparar con el original) en
  `references/modelos.md`.
- **Automáticos** desde el hub: con `MESHY_API_KEY` o `TRIPO_API_KEY` (secrets de Supabase), las prendas con foto
  sin fondo se piden solas al abrir la tienda (alta definición). Las que fallan no se reintentan solas (cuestan crédito).
- **Medida real siempre**: el modelo se lleva a su tamaño real antes de usarlo, así "Ver en tu casa" lo muestra tal cual.
- Tope 50 MB por archivo; `vercel.json` ya sirve `.glb` y `.usdz` con su tipo (Quick Look del iPhone lo necesita).

## 4. Indumentaria (diseño urbana)

- **Perchero 3D**: las prendas cuelgan de perfil y la elegida gira de frente; con modelo `.glb` se dibuja en 3D de
  verdad (`perchero3d.ts`); sin modelo, la foto sin fondo con volumen.
- **Fotos sin fondo**: las fotos de su web pasan a sin fondo con IA (OpenAI con fondo transparente o Gemini); las
  que tienen pared o piso con textura no se recortan (cuelgan enmarcadas).
- **Probate el look**: fotos de cuerpo entero con sus prendas y "Comprar el look". **Identidad**: logo de su
  Instagram, foto del local de fondo, paleta oscura si la marca es oscura (como Reebs).
- Ejemplos: Drip Store (demo de los socios) y Reebs (`public/material/tienda-reebs/`).

## 5. Verificar antes de entregar

- [ ] El modelo se ve igual al producto real (frente, costado y de cerca).
- [ ] "Ver en tu casa" lo muestra a tamaño real en un iPhone (Quick Look) y en un Android (Scene Viewer).
- [ ] Dentro de Instagram o WhatsApp avisa "abrí en Safari o Chrome".
- [ ] Carga rápido en el celular: primero la foto, el 3D recién al tocarlo.

## Reglas

- En las demos, marca y productos **inventados**: nunca marcas reales ni logos de terceros en las fotos.
- Las claves (Meshy, Tripo, OpenAI, Gemini) viven solo como secrets de Supabase; los socios las usan a través del hub.
- Precios: los del catálogo del hub (Carta digital 3D, Carta 3D completa, Plato extra en 3D, Tienda 3D): leerlos de ahí.
