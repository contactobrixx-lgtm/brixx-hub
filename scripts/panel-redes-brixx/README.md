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
