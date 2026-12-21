# config.json

Rutas de imagen relativas a la carpeta del config. Ver `assets/example_config.json`.

| Campo | Qué es |
|---|---|
| brand | Nombre de marca (hero y textos) |
| handle | @ sin la arroba (header, perfil, popups) |
| tagline | Subtítulo de perfil ("Marca \| Rubro") |
| key | Prefijo para localStorage; único por cliente (ej. `almala`) |
| colors | ink, cream, gold, gold2, goldd, dark: acento principal (gold), acento claro (gold2), acento oscuro (goldd), tarjeta oscura (dark), texto (ink), fondo claro (cream) |
| logo | PNG transparente en versión clara (se ve sobre fondo oscuro) |
| hero_photo | Foto de la tarjeta principal (recorte ~ 4:3, se usa con object-fit cover) |
| nonService | Nombres de posts que no son servicio (portada, contacto); no cuentan en "Servicios" |
| competencia | Opcional. `{fecha, funciona: [{usuario, que, ejemplo}], tendencias: [{titulo, detalle}]}` para "Lo que funciona en tu rubro" (`usuario` sin @, puede ir vacío; `fecha` es la etiqueta chica de arriba). Sin él, la tarjeta no va |
| snapshot | `{at, likes_comments:{n:[likes,comentarios]}}` leídos de Instagram |
| posts[] | `n` (1 = más nuevo), `name`, `file`, `hook`, `caption`, `tags`, `img` (la tapa), `date` (YYYY-MM-DD); opcionales `slides` (carrusel: lista de láminas 4:5, la primera suele ser la tapa), `video` (reel: mp4 9:16; `img` es su tapa) y `estado` (`pendiente` = propuesto, falta que lo aprueben; `programado`; sin él = publicado; los no publicados llevan en `date` el día propuesto) |
| est | Por n: `[gancho, demanda, replicabilidad, público, idea de réplica]` |
| hooks | Por n: lista de 3 hooks de réplica (preguntas a públicos vecinos) |

Posts con el mismo `date` se ordenan por n (n=1 arriba). Si faltan `est`/`hooks` de algún post el panel falla: completar los 12 o los que haya.
