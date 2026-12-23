# Changelog panel-redes

## v1.6.1 — 2026-12-23
- La lista del día muestra el estado real de cada post (Por aprobar, Programado o Publicado); antes decía siempre "Publicado".

## v1.6 — 2026-12-21
- Estado de cada post (`estado` opcional): sin él = publicado; `pendiente` (de aprobación) o `programado`. En el calendario: tilde verde = publicado, reloj verde = programado, reloj amarillo = pendiente de aprobación (con la leyenda). En la grilla, un reloj chico abajo a la derecha (amarillo o verde); en el popup, "Pendiente de aprobación · propuesto para…" o "Programado para…". En el resumen, Publicados cuenta solo lo publicado y "Por aprobar" reemplaza a Ideas.
- La grilla muestra hasta 9 publicaciones (3 filas) y el resto con scroll vertical, siempre lo último arriba.
- Los ítems del calendario suman el estado "Pendiente de aprobación".

## v1.5 — 2026-12-21
- Nuevo orden: grilla del perfil a la izquierda y calendario a la derecha en la misma fila (el calendario estira sus días hasta el alto de la grilla); abajo, análisis de publicaciones a la izquierda y la tarjeta nueva **Lo que funciona en tu rubro** a la derecha (config `competencia`: lo que les funciona a los referentes y las tendencias, del análisis de Competencia y contenido). Sin `competencia`, el análisis va a todo el ancho.

## v1.4.1 — 2026-12-21
- La skill pasa a llamarse `panel-redes` (antes `panel-redes-brixx`). La creación de publicaciones se separa en la
  skill `creador-publicaciones`, que se actualiza con cada corrección.

## v1.4 — 2026-12-21
- Reels a pantalla completa: en el popup el video va en 9:16 (en el celular, hasta el 78% del alto) y el botón dice "Descargar reel"; en la grilla sigue la portada 4:5 (pregunta + imagen que identifica el reel).
- Criterio de contenido: los posts de la agencia no muestran nombres ni logos de clientes sin su permiso (marca genérica o nombre inventado), y la grilla alterna posts con imagen grande y posts con piezas dentro.

## v1.3 — 2026-12-21
- Carruseles y reels: cada post puede traer `slides` (láminas en orden: flechas, puntos y descarga de cada una en el popup) o `video` (MP4 que se reproduce solo, sin sonido y en bucle, con la imagen como portada). La grilla marca cuál es carrusel y cuál reel.
- `build_panel.py` embebe las láminas (720 px) y copia los videos a `<salida>-videos/`.
- El panel de brixx pasa a carruseles "del problema a la solución" y reels con videos de brixx (el recorrido de Sauna Valli para la landing de arquitectos).

## v1.2 — 2026-12-21
- El fondo (degradado y resplandores) y el lateral de Replicar salen de los colores de la marca (`cream`, `gold`, `gold2`, `goldd`) en lugar del beige fijo: con la paleta de Almalá se ve igual y con la de brixx queda en su azul.
- Análisis sin likes ni comentarios leídos (marca nueva, cuenta que no se puede leer): dice "Potencial estimado" en lugar de mostrar NaN.
- Primer panel propio: brixx (12 posts-catálogo con sus servicios).

## v1.1 — 2026-12-17
- Pasa a ser la herramienta "Estudio de contenido con IA" del hub y entra al plugin brixx.
- El hub arma el panel solo desde la carpeta del cliente (Instagram por la API de Meta + análisis de Competencia y contenido) y lo publica en `/redes/<token>`.

## v1.0 — 2026-12-17 (base: panel de @espacio.almala)
- Estructura bento (header centrado, hero, fila de 4 tarjetas, calendario ancho, grilla + análisis).
- Calendario con miniaturas, tilde verde (publicados), reloj amarillo (programados), popup "+" para agregar/editar.
- Grilla estilo Instagram (nuevo arriba) con buscador y popup de post.
- Análisis top 5 / Ver + (10) con puntaje potencial + repercusión; lectura de likes/comentarios desde IG.
- Replicar: popup con 3 hooks y recomendación IA (ahora / programar).
- Tarjeta "Próxima acción" (reemplaza "Próxima publicación") y "Plan de contenido".
- Script build_panel.py + config.json parametrizable (marca, colores, logo, posts, estimaciones, hooks).
