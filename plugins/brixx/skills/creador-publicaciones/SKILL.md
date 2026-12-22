---
name: creador-publicaciones
description: Crea y corrige las publicaciones de redes (posts de imagen grande, carruseles y reels de Instagram) que van en el panel de redes de brixx o de un cliente, con las reglas de diseño y contenido que acordaron los socios. Usar para "armá publicaciones", "nuevo post / carrusel / reel", "corregí la publicación N", aplicar los cambios pedidos con "Editar" en /redes, o cuando el panel de redes (skill panel-redes) necesita sus posts.
---

# Creador de publicaciones (parte del panel de redes)

Arma lo que se ve en cada publicación del **panel de redes** (skill `panel-redes`): la portada de la grilla, las
láminas de un carrusel o el reel. El panel lee esas piezas desde su `config.json` (`img`, `slides`, `video` de cada
post). En brixx, el panel propio es `public/material/panel-redes/brixx/` y se ve en el hub en `/redes`.

**Esta skill se actualiza con cada corrección.** Cuando un socio corrige o mejora una publicación (en el chat o con
**Editar** en el post del panel), además de rehacer la pieza se suma la regla a "Reglas" (si es nueva o cambia una) y
se anota en `CHANGELOG.md`, subiendo la versión del plugin. No se deja una mejora solo en las imágenes.

## Reglas (lo que piden los socios)

**Contenido**
1. **Lo que se ve va con el título.** La imagen o el video muestran justo lo que dice el hook (nada de fondos lindos
   que no tienen que ver).
2. **Del problema a la solución.** Un carrusel arranca identificando el dolor del público ("la bandeja de WhatsApp
   llena") y termina en el resultado ("el asistente contestando", "el resumen del día") y un CTA.
3. **La primera lámina tiene que atrapar.** Imagen grande, emocional o sorprendente, con el hook encima, que invite a
   deslizar. Una lámina con un calendario vacío "no transmite nada".
4. **Sin clientes sin permiso.** Ni nombres, ni logos, ni cuentas de clientes en los posts de la agencia, salvo que
   lo aprueben. Usar una marca genérica ("tumarca.", "Punto Cel") o nombres inventados ("Martín", "Diego"). Los videos
   de clientes solo en los tramos donde no se los ve, o rearmados sin la marca (`scripts/sin-marca.py` para capturas).
   Revisar cada cuadro y cada lámina antes de entregar (también encabezados de WhatsApp, saludos del panel, URLs).
5. **Material propio de brixx.** Usar los videos, demos y grabaciones que hicimos (recorridos, tráileres, cartas 3D,
   paneles), no imágenes de stock.
6. **Pregunta como hook** al público ("¿Tenés un bar y…?"), corta, con la palabra clave resaltada en el acento.
   Caption: qué hace, para quién, y "Escribinos y…". Sin precios.

**Formatos**
7. **Alternar en la grilla** posts con **imagen grande** y el título encima (estilo portada) y posts con **piezas
   dentro** (celulares con chats, paneles, planillas, gráficos). Nunca toda la grilla igual.
8. **Reels a pantalla completa.** El reel es el video en 9:16 (720×1280), sin un "post" alrededor ni un video dentro
   de un marco dentro de otro fondo. Si el video original es 4:5, va sobre su propio fondo desenfocado. Su **portada**
   (lo que ve la grilla, 4:5) es la pregunta + una imagen que identifica el reel (un cuadro del video o una imagen
   alineada con él), magnética para entrar a verlo.
9. **Tamaños:** se dibuja a 1080×1350 y se publica a 864×1080 (JPEG calidad ~4 de ffmpeg); láminas de carrusel 4:5,
   hasta 10; reels MP4 H.264 `yuv420p` `+faststart`, sin la voz si nombra a un cliente.
10. **Identidad de brixx** en los posts de brixx (feed 2027, aprobado por los socios): fondos casi negros (`#04060D`)
    con luz azul profunda (`#0B2487` → `#1B45C9`), nunca el azul pleno de punta a punta; el azul vivo queda en el
    isotipo. Títulos en Outfit 500 con la palabra clave en degradado azul claro. Tarjetas de vidrio oscuro, celulares
    y monitores de titanio en perspectiva, pantallas que se despegan en capas. En el panel de un cliente, su paleta
    (ver `panel-redes/references/design-system.md`).
11. **Piezas grandes y legibles.** Las tarjetas y celulares ocupan el cuadro (zoom `z` 1.12–1.2); nada de piezas
    chicas con mucho vacío. El texto propio del video no se tapa con el título.
12. **Sin número a la vista.** El llamado es "Escribinos por WhatsApp"; el número o el link van en el perfil.
13. **Sin marcas de terceros**, tampoco en las cosas que aparecen en escena (etiquetas de ropa o bolsos, carteles,
    autos). Mirar los objetos de cerca antes de usarlos; si tienen marca, cambiarlos por uno propio modelado en 3D.
14. **Arquitectura que parezca real**: antes y después con la misma cámara, tomas o renders de verdad, planos legibles.
15. **Archivos nuevos con nombre nuevo.** Al cambiar un post no se pisa el archivo de otro: la cola de `/redes`
    publica por ruta, y uno ya aprobado saldría con la imagen nueva y el texto viejo.

## Herramientas

- `assets/post.html` + `scripts/render.cjs`: post de **imagen grande** (fondo a todo el cuadro con velo, hook, etiqueta,
  pie con descripción y flecha). Datos en `<trabajo>/gen/posts.json` [{n, name, bg, tag, hook, desc}] (`bg` relativo a
  la carpeta de material). `node <trabajo>/gen/render.cjs <trabajo> <material>` → `<trabajo>/images/post-NN.jpg`.
- `assets/slides.html` + `scripts/slides.cjs`: **láminas** con `window.pintar(x)`: `t` (hook con `*acento*`), `size`
  ('' | xl | m | chico), `tag`, `k` ("1 / 3"), `sub` + `subY`, `fondo` (imagen a todo el cuadro), `pie` ('desliza' o
  el texto del CTA) y `v`, las piezas: `chats` (lista de chats en un celular), `chat` (charla de WhatsApp), `celcap`
  (captura en un celular), `pc` (captura en una compu), `foto`, `etiq`, `html`, `panel`, `planilla`, `ads` (gráfico,
  etiquetas en `ejes`), `lista`, `sello`, `nota`; cualquiera acepta `z` (zoom) y `sc` (escala). Datos en
  `<trabajo>/gen/slides.json` {"NN": [lámina, …]}, rutas `M/` (material) y `C/` (`<trabajo>/cap/`).
  `node <trabajo>/gen/slides.cjs <trabajo> <material> [NN]` → `<trabajo>/slides/post-NN-K.jpg`.
- `scripts/sin-marca.py`: tapa el logo de un cliente en capturas con una marca genérica (ajustar `CAJAS`).
- Reels con ffmpeg: recortar tramos con `trim` + `concat`; 9:16 con `scale=720:1280`; 4:5 sobre fondo desenfocado
  (`split` → `boxblur` + `overlay`); con imágenes en bucle siempre `-t` en las entradas y en la salida. Las escenas
  hechas en HTML (los videos a mano de brixx) se pueden rearmar con otro nombre y renderizar solo los tramos que
  hacen falta (ejemplo: `scripts/panel-redes-brixx/reel-explica/` del repo del hub).
- El feed actual de brixx (18 piezas) está hecho con Remotion en el estudio de video de los socios (`herramientas/video-studio`,
  fuera del repo). En `scripts/panel-redes-brixx/` del repo del hub quedan los datos del feed anterior, como ejemplo de estas
  herramientas.

Uso: copiar `assets/*` y `scripts/*` a `<trabajo>/gen/` junto con `posts.json` / `slides.json`.

## Flujo

1. **Qué hay que hacer**: posts nuevos (servicio, público, hook) o correcciones. En el hub, las pendientes de
   **Editar** se leen con la herramienta `correcciones_redes` del conector `brixx_hub` (sin id).
2. **Elegir formato** por la regla 7 (imagen grande, carrusel o reel) y el material propio que muestra el título.
3. **Armar** con las herramientas; revisar las capturas (todas las láminas y cuadros del reel cada ~1 s) buscando
   nombres de clientes y texto tapado.
4. **Cargar** en el `config.json` del panel (`img`, `slides`, `video`, caption y hashtags) y probar el panel (skill
   `panel-redes`): grilla con los íconos de carrusel/reel, popup con flechas o reel en 9:16, a 1440, 768 y 390 px.
5. **Cerrar**: marcar hechas las correcciones (`correcciones_redes` con su `id`) y **actualizar esta skill** (Reglas
   + `CHANGELOG.md` + versión del plugin).

## Publicar

Armar no es publicar. En la cuenta de un cliente se publica solo con el visto bueno explícito del socio, por post o
por lote, y nunca escribiendo contraseñas. En el hub, `/redes` publica solo lo que un socio programó.
