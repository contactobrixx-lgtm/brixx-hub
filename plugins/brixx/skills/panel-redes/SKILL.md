---
name: panel-redes
description: Diseña y genera el panel de redes sociales (dashboard HTML bento con calendario, grilla de Instagram, análisis top de posts y réplicas con hooks) personalizado para una marca cliente de brixx soluciones digitales.
---

# Panel de redes (herramienta para clientes)

Las publicaciones del panel (portadas, carruseles y reels) las arma la skill **`creador-publicaciones`**, que guarda
las reglas de contenido y diseño que acordaron los socios y se actualiza con cada corrección.

Es la herramienta **"Estudio de contenido con IA"** del hub de brixx (Proyectos → Herramientas): el mismo producto, para usar en brixx y para venderles a los clientes como servicio o producto con IA.

Producto de **brixx soluciones digitales**: un panel HTML autocontenido, con la marca del cliente, para planificar y analizar su Instagram. Nació para @espacio.almala (Almalá Espacio Creativo) y es la base reutilizable para nuevos clientes.

## Qué incluye el panel (v1.4, ver CHANGELOG.md)
- Header: tag con logo + @handle (izquierda), menú centrado (Resumen, Calendario, Grilla, Análisis), botón "Nueva publicación".
- Hero: "Bienvenido, <Marca>", píldoras de estado (Publicados, Programados, Ideas, Avance) y números grandes.
- Fila 1 (bento): foto de la marca, Actividad semanal, Próxima acción (post con más potencial sin replicar, botón Replicar), Plan de contenido (checklist oscuro).
- Fila 2: grilla del perfil a la izquierda y calendario a la derecha (en pantallas angostas, uno abajo del otro). Grilla: hasta 9 publicaciones (3 filas) con scroll, lo último arriba. Calendario: por día, miniaturas + tilde verde (publicados), reloj verde (programados) y reloj amarillo (pendientes de aprobación, `estado: pendiente` en el post). El "+" abre un popup para agregar/editar. Guardado en localStorage.
- Grilla del perfil como en Instagram (nuevo arriba, antiguo abajo) con buscador y popup de post (← → Esc, copiar caption, descargar).
- Fila 3: análisis de publicaciones a la izquierda y **Lo que funciona en tu rubro** a la derecha (config `competencia`, del último análisis de Competencia y contenido: hasta 5 cosas que les funcionan a los referentes y las tendencias; sin datos, la tarjeta no va y el análisis ocupa todo el ancho). Análisis de publicaciones: top 5 (Ver + hasta 10), puntaje = potencial estimado (35%) + repercusión real (65%), métricas generales sutiles, botón **Replicar** → popup con 3 hooks nuevos y recomendación IA (publicar ahora / programar con fecha y hora).

## Desde el hub (lo más rápido)
Si el cliente tiene carpeta en el hub y una cuenta de Instagram de empresa o creador, el panel se arma solo: en la carpeta, bloque **Instagram** → ícono **Panel de redes**. El hub lee sus últimas 12 publicaciones con la API de Meta (imagen, caption, me gusta y comentarios), copia las imágenes, toma el último análisis de **Competencia y contenido** si existe, y Claude escribe el nombre corto de cada post, el potencial, los 3 hooks de réplica y la paleta. El panel queda en el link `/redes/<token>` (se puede compartir con el cliente) y se rehace con el mismo ícono. El de brixx es la demo de la herramienta. La plantilla del hub es `public/material/panel-redes/plantilla.html`: es la misma `assets/panel_template.html` de esta skill; si cambia una, copiar la otra.

El flujo de abajo (a mano, con `build_panel.py`) sigue sirviendo para cuentas personales (Meta no deja leerlas) o marcas sin feed, con posts-catálogo diseñados primero.

## Flujo para un cliente nuevo
1. **Recolectar** (preguntar solo lo que falte): nombre de marca, @handle de Instagram, tagline, logo (PNG sin fondo; la versión clara/blanca va en el header), colores de marca, foto principal, servicios/ofertas y público de cada uno, y las publicaciones ya existentes (imagen, hook, caption, hashtags). Si no hay posts, se diseñan primero con la skill `creador-publicaciones`.
2. **Armar `config.json`** copiando `assets/example_config.json` y completando todo. Detalle de campos en `references/config-schema.md`. Las imágenes van en `images/` junto al config (posts 4:5, logo claro PNG, foto hero).
3. **Estimar potencial** por post (`est`): `[gancho, demanda, replicabilidad, público, idea de réplica]`, 0-100 cada puntaje (ver rúbrica en `references/scoring-and-hooks.md`) y **3 hooks de réplica por post** (`hooks`) para públicos vecinos del mismo nicho.
4. **Generar**: `python3 -I scripts/build_panel.py config.json salida.html`. Si faltan placeholders el script falla; no ignorarlo.
5. **Verificar** con Playwright: abrir en 1440x900 y 390x844, sin errores de consola, top 5 con imágenes, Replicar abre 3 hooks, "+" del calendario abre el popup, agregar un ítem cambia contadores. Mirar capturas antes de entregar.
6. **Entregar** el HTML con SendUserFile (render) y, si el cliente lo pide, como artefacto publicado.

## Métricas reales
- Cuenta **personal**: solo se leen likes y comentarios (instagram.com/<handle>, abrir cada post y leer og:description con "X likes, Y comments", con Claude in Chrome y la sesión del usuario). Guardarlos en `snapshot.likes_comments` con fecha/hora. No inventar alcance, guardados ni compartidos.
- Cuenta **profesional**: usar Instagram Graph API (insights: reach, saves, shares). Requiere vincular página de Facebook y un token que pone el cliente; Claude nunca ingresa credenciales. Un HTML solo no consulta Instagram: hace falta un servicio chico que guarde el token y entregue un JSON (ver `references/metrics.md`).
- El panel es una foto del momento: para actualizarla se vuelve a leer el perfil y se regenera.

## Publicar
- "Programar" y "Publicar ahora" del panel solo cargan ítems en el calendario/cola; no publican en Instagram.
- Publicar en la cuenta del cliente (Chrome + subida 4:5 + caption) requiere el visto bueno explícito del usuario en el chat, por post o por lote. Nunca ingresar contraseñas: el login lo hace el usuario. Avisar que automatizar por web puede disparar verificaciones y recomendar Meta Business Suite para programar.

## Posts-catálogo (si el cliente no tiene feed)
Se arman con la skill **`creador-publicaciones`** (reglas, plantillas y flujo de correcciones). Resumen:
Cada post = imagen de fondo representativa de un uso/servicio + **hook en grande** como pregunta al público ("¿Sos X y necesitás Y?"), logo sutil en una esquina, formato 1080x1350. Tipografía pesada y apretada, acento en cursiva serif en palabras clave, paleta de marca. Detalle en `references/design-system.md`.

## Principios de diseño (no negociables)
- Mínimo peso visual: quitar texto explicativo salvo que sea esencial; tipografía fina (pesos 300-600).
- Sin información redundante entre bloques (ej. no dos tarjetas con la misma lista).
- Todo editable por el usuario sin pedirle a Claude cada retoque.

## Mantener esta skill actualizada
Cada mejora de diseño o estructura del panel se hace sobre `assets/panel_template.html` (placeholders `__X__` intactos) y, si cambian campos, sobre `build_panel.py` y `references/config-schema.md`. Luego: subir versión y anotar el cambio en `CHANGELOG.md`, regenerar el panel de ejemplo para probar, y volver a empaquetar la skill completa (carpeta entera como `.skill`) para que reemplace la anterior. No dejar mejoras solo en el HTML de un cliente.
