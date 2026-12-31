# Changelog landing-alta-conversion

## 1.11.0 · 2026-12-31
- Productos físicos y servicios: el cobro sigue las reglas de `tienda-ecommerce` (`references/checkout.md`); los infoproductos siguen con Hotmart o Mercado Pago como antes. El 3D premium se pide a `tienda-3d`.

## 1.10.0 · 2026-12-23
- La skill pasa a llamarse `landing-alta-conversion` (antes `landings`): se cita con `/landing-alta-conversion`. Hace lo mismo: landings de alta conversión y la interactiva del hub para arquitectos, estudios e inmobiliarias. Referencias actualizadas en `investigacion-mercado`, `meta-ads`, la plantilla, el script y CLAUDE.md.

## v1.0 — 2026-12-23
- Skill nueva que junta todas las landings de brixx: identifica cliente, rubro, producto o servicio y objetivo
  (`venta`, `suscripcion`, `recurso`, `portfolio`) y elige el camino.
- **Fusiona `landing-premium`**: su flujo con el conector del hub (`armar_landing`, `estado_landing`,
  `mejorar_landing`, link de revisión) queda como "Landing interactiva del hub" para arquitectos, estudios,
  desarrolladoras e inmobiliarias, sin cambios.
- **Landing de alta conversión**: la estructura de un infoproductor que vende mucho (promesa resultado-tiempo-
  transformación, 3 imágenes inspiracionales, dolores, cómo funciona, validación, beneficios, precio comparativo,
  oferta, urgencia, bonos, garantía, testimonios en carrusel, preguntas frecuentes, segundo llamado a la acción y
  cierre), con variantes por objetivo y por tipo de cliente (`references/estructura.md`).
- `assets/plantilla.html` (una sola página, mobile-first, colores y letras de la marca, barra fija de compra en el
  celular, video que carga al tocar, cuenta regresiva con fecha real, formulario para recursos gratis, píxel de Meta
  y GA4, UTM al checkout) + `scripts/armar_landing.py` (valida, copia las imágenes y arma; `--final` no publica con
  ejemplos, precios tachados sin respaldo ni fechas vencidas) + `assets/ejemplo-venta.json`.
- Se conecta con la skill nueva `investigacion-mercado` antes de escribir.
- Se publican en el hub: `public/material/landing-<marca>.html`.
