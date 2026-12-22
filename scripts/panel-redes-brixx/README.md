# Panel de redes de brixx

El panel propio de brixx (`/redes` y `/redes/<token de brixx>`) no se arma desde Instagram: es un config fijo con 18
posts-catálogo en `public/material/panel-redes/brixx/`: `config.json`, `hero.jpg`, `logo.png`, las imágenes 4:5
(`pNN-….jpg`, `rNN-….jpg` = portadas de reels, 864×1080) y los reels (`rNN-….mp4`, 720×1280). El número del archivo es
el orden de publicación (01 = el primero que sale); en `config.json`, `n` va al revés (1 = el más nuevo).

Se publica lunes, miércoles y viernes del 4 de enero al 12 de febrero de 2027. Todos entran con `estado: pendiente`.

**Fuente:** los posts y reels están hechos con Remotion en el estudio de video de los socios
(`herramientas/video-studio`, fuera de este repo), con voz de `generar_voz` y música compuesta en código. Las pantallas,
los nombres y los precios son inventados. Las reglas de diseño están en la skill `creador-publicaciones`.

**Antes de publicar el reel de arquitectura (`r11-arquitectos`) y el post `p18-video`:** usan tomas de una casa tomadas
de un video de referencia; pedir permiso a su autor o cambiarlas por una obra propia.

**Al cambiar un post, usar un nombre de archivo nuevo:** la cola publica por ruta.

## Feed anterior (12 posts, diciembre de 2026)

Lo que sigue describe cómo se hizo el feed que este reemplazó; sus datos (`posts.json`, `slides.json`, `reels.sh`…) quedan
como ejemplo de las herramientas de la skill y sus imágenes, en el historial de git.

Los posts se arman con la skill **`creador-publicaciones`** del plugin (`plugins/brixx/skills/creador-publicaciones/`:
reglas, `post.html`, `slides.html`, `render.cjs`, `slides.cjs` y `sin-marca.py`); acá quedan los datos y los reels de
brixx. Cada corrección que se aplica actualiza esa skill (reglas + CHANGELOG).

Para rehacer las imágenes: copiar a `<trabajo>/gen/` los `assets/` y `scripts/` de la skill y esta carpeta, editar `posts.json` (hook con `*acento*`, etiqueta,
fondo de `public/material/`, bajada) y correr

    node <trabajo>/gen/render.cjs <trabajo> <repo>/public/material
    node <trabajo>/gen/extra.cjs <trabajo>          # hero.jpg y logo_white.png

Las imágenes salen en `<trabajo>/images/` a 1080×1350; se pasan a 864×1080 al copiarlas al sitio. Los textos de cada
post (caption, hashtags, potencial y los 3 hooks de réplica) están en `public/material/panel-redes/brixx/config.json`.
Para ver el panel suelto: `python3 -I plugins/brixx/skills/panel-redes/scripts/build_panel.py config.json salida.html`
con las rutas de imagen relativas.

## Carruseles y reels (v1.3 de la plantilla)

Cada post muestra algo que tiene que ver con su título: de la identificación del problema a la solución.

**Sin clientes (regla):** los posts de brixx no muestran nombres ni logos de clientes sin su permiso. Se usa una
marca genérica o un nombre inventado: `sin-marca.py` (de la skill) tapa el logo del catálogo de un cliente con "tumarca."
(`python3 -I sin-marca.py <repo>/public/material/video-nueve/catalogo <trabajo>/cap`, quedan `cap/cat-*.jpg`) y en
los paneles el dueño es "Martín".

**Variedad en la grilla:** se alternan posts con una imagen grande y el título encima (las portadas de los reels y la
del post 8, con `posts.json` + `render.cjs`, fondos de `<trabajo>/bgs/`) y posts con piezas dentro (las láminas).

- **Carruseles** (posts 1, 2, 5, 6, 7, 8, 10 y 12): `slides.json` (por post, una lista de láminas: título con
  `*acento*`, bajada y piezas: celular con chats o una charla de WhatsApp, captura en un celular o una compu, foto,
  panel, planilla, gráfico de anuncios, lista de pasos, notas y sellos; las rutas `M/` son de `public/material/` y
  `C/` de `<trabajo>/cap/`, capturas del propio panel y las del catálogo sin marca) →
  `node <trabajo>/gen/slides.cjs <trabajo> <repo>/public/material [NN]` deja `post-NN-K.jpg` en `<trabajo>/slides/`.
  Se copian a 864×1080 y la primera es también `post-NN.jpg` (portada). La primera lámina tiene que atrapar: el post 8
  abre con la portada de imagen grande (la chica de noche con el celular, del tráiler de la Tienda 3D) en lugar de su
  lámina 1.
- **Reels** (posts 3, 4, 9 y 11): a pantalla completa, 720×1280 (9:16), sin marco de post adentro; la portada (la que
  ve la grilla, 4:5) es la pregunta + una imagen que identifica el reel (la hamburguesa, la mano con el celular y el
  bolso en la cama, la sauna, el asistente por dentro). El 3 usa tramos del video de Eddie's sin su nombre; el 4, el
  tráiler de la Tienda 3D (marca inventada); el 9 graba el recorrido de Sauna Valli con `reel-obras/` (servidor de
  prueba + `grabar.cjs`, 540 cuadros moviendo el scroll); el 11 rearma escenas del video de Nueve sin el cliente
  (`reel-explica/preparar.sh <trabajo>`, servir `<trabajo>/web` en el puerto 8766 y
  `node reel-explica/tramos.cjs <trabajo>/reel-11.mp4 "13-21.5,67-83,85-90,101-107.5"`). `reels.sh <trabajo>` arma
  los cuatro MP4.

**Editar desde el panel:** en `/redes`, cada post abierto en grande tiene **Editar**: la mejora queda en
`redes_correcciones` (vista "Cambios" de la página y, desde Claude Code, la herramienta `correcciones_redes` del
conector, que también la marca hecha). Se aplica acá y se vuelven a subir las imágenes o el reel.

En `config.json`, `slides` (las láminas en orden) y `video` (el MP4) de cada post. El material de Sauna Valli, Drip y
los clientes que aparecen es de referencia: antes de publicar, cambiarlo por el propio o pedir permiso.
