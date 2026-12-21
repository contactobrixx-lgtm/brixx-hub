# Panel de redes de brixx

El panel propio de brixx (`/redes` y `/redes/<token de brixx>`) no se arma desde Instagram: es un config fijo con 12
posts-catálogo (uno por servicio), en `public/material/panel-redes/brixx/` (`config.json`, `post-NN.jpg`, `hero.jpg`,
`logo.png`).

Para rehacer las imágenes: copiar esta carpeta a `<trabajo>/gen/`, editar `posts.json` (hook con `*acento*`, etiqueta,
fondo de `public/material/`, bajada) y correr

    node <trabajo>/gen/render.cjs <trabajo> <repo>/public/material
    node <trabajo>/gen/extra.cjs <trabajo>          # hero.jpg y logo_white.png

Las imágenes salen en `<trabajo>/images/` a 1080×1350; se pasan a 864×1080 al copiarlas al sitio. Los textos de cada
post (caption, hashtags, potencial y los 3 hooks de réplica) están en `public/material/panel-redes/brixx/config.json`.
Para ver el panel suelto: `python3 -I plugins/brixx/skills/panel-redes-brixx/scripts/build_panel.py config.json salida.html`
con las rutas de imagen relativas.

## Carruseles y reels (v1.3 de la plantilla)

Cada post muestra algo que tiene que ver con su título: de la identificación del problema a la solución.

- **Carruseles** (posts 1, 2, 5, 6, 7, 8, 10 y 12): `slides.json` (por post, una lista de láminas: título con
  `*acento*`, bajada y piezas: celular con chats o una charla de WhatsApp, captura en un celular o una compu, foto,
  panel, planilla, gráfico de anuncios, lista de pasos, notas y sellos; las rutas `M/` son de `public/material/` y
  `C/` de `<trabajo>/cap/`, capturas del propio panel) → `node <trabajo>/gen/slides.cjs <trabajo> <repo>/public/material`
  deja `post-NN-K.jpg` en `<trabajo>/slides/`. Se copian a 864×1080 y la primera es también `post-NN.jpg` (portada).
- **Reels** (posts 3, 4, 9 y 11): el post 9 graba el recorrido real de Sauna Valli (del plano a la obra y al lugar)
  con `reel-obras/` (servidor de prueba + `grabar.cjs`, 540 cuadros moviendo el scroll); los otros recortan videos de
  brixx (Eddie's, el tráiler de la Tienda 3D y el plan de Nueve). Las bases con el título salen de
  `node <trabajo>/gen/bases.cjs <trabajo> "$(cat bases-obras.json)"` (y `bases-reels.json`, con `<trabajo>` cambiado
  por la carpeta) y `reels.sh <trabajo>` arma los MP4 a 720×900 y su portada.

En `config.json`, `slides` (las láminas en orden) y `video` (el MP4) de cada post. El material de Sauna Valli, Drip y
los clientes que aparecen es de referencia: antes de publicar, cambiarlo por el propio o pedir permiso.
