---
name: landing-alta-conversion
description: Diseña y publica landings para clientes de brixx o para brixx. Identifica cliente, rubro, producto o servicio y objetivo (venta, suscripción, recurso gratis, portfolio) y arma una landing de alta conversión, o la interactiva del hub para arquitectos, estudios e inmobiliarias. Usar para "landing", "página de ventas", "embudo", "landing de alta conversión", "landing premium", "landing para @marca" o para mejorar una que ya existe.
---

# Landings (alta conversión e interactivas)

Una sola skill para todas las landings de brixx (antes `landing-premium`, que se fusionó acá). Primero se identifica
**a quién**, **qué se ofrece** y **para qué** es la página; eso decide el camino y la estructura.

## 1. Identificar

Con lo que dé el usuario ("@marca" identifica al cliente), y sin preguntar lo que se puede investigar:

1. **Cliente.** Con el conector del hub: `buscar_cliente` (nombre, @usuario o web) y `leer_cliente` (carpeta,
   tipo de cliente, rubro, objetivos, soluciones, media). Si no existe y es para un cliente, `cargar_intervencion`
   con lo que se sabe (sin `prospecto_id`) crea la carpeta. Si no está el conector, seguir con lo del chat.
2. **Rubro y tipo** de cliente: comercio, creador, infoproductor o profesional (la regla del hub: de dónde sale su plata).
3. **Qué se ofrece**: infoproducto, producto físico, servicio o suscripción; precio, qué incluye, cómo se accede o se
   entrega, garantía, medios de pago y dónde se cobra (Hotmart, Mercado Pago, Tiendanube, Shopify, WhatsApp).
   Para productos físicos y servicios, el cobro (links de pago, carrito, envíos, cuotas, eventos del píxel) sigue
   `tienda-ecommerce/references/checkout.md`; si es una tienda con varios productos, va por la skill `tienda-ecommerce`
   y esta arma solo la landing de venta. Si el producto se luce en 3D ("Ver en tu casa"), lo suma la skill `tienda-3d`.
4. **Objetivo de la página**:
   - `venta`: que compre ahora.
   - `suscripcion`: que se suscriba (membresía, comunidad, software, abono mensual).
   - `recurso`: que deje su contacto a cambio de algo gratis (guía, clase, plantilla, lista de espera).
   - `portfolio`: que agende una charla o pida presupuesto después de ver los trabajos.

Preguntar **una sola vez, en un solo mensaje**, solo lo imprescindible que no se pueda investigar (precio, link de
pago, garantía, si hay testimonios reales). Si el usuario no está, avanzar con lo razonable y marcarlo en el borrador.

## 2. Elegir el camino

| Caso | Camino |
|---|---|
| Arquitecto, estudio, interiorista, desarrolladora o inmobiliaria que quiere mostrar un proyecto, unidades u obras | **Landing interactiva del hub** (sección 5): renders, planos, unidades con disponibilidad, mapa, visitas, revisión del cliente. |
| Todo lo demás (infoproductos, productos, servicios, suscripciones, lead magnets, portfolios de profesionales o creadores) | **Landing de alta conversión** (secciones 3 y 4). |

Si un estudio o una inmobiliaria quiere vender algo puntual con una página de ventas (un curso, una preventa con
fecha de cierre), va por alta conversión.

## 3. Investigar el mercado

Antes de escribir, correr la skill **`investigacion-mercado`** con el cliente, el producto y el objetivo. Devuelve
la carpeta `investigacion-<marca>/` con `investigacion.md` y `investigacion.json`. De ahí salen:

- las palabras del cliente ideal → **dolores** y **preguntas frecuentes**;
- la promesa que usa la competencia y el hueco que deja → **promesa de valor** diferente;
- precios del mercado y alternativas → **precio comparativo**;
- ofertas, bonos y garantías comunes → **oferta**, **bonos** y **garantía** al nivel del mercado o mejor;
- anuncios validados → ángulos y titulares (la landing y los anuncios dicen lo mismo);
- la identidad visual de la marca → colores, letras y fotos.

Si ya hay una investigación de los últimos 60 días del mismo producto (en el chat, en la carpeta o del agente
"Competencia y contenido" del hub), usarla y completar solo lo que falte.

## 4. Landing de alta conversión

La estructura, bloque por bloque, con qué responde cada uno y cómo cambia por objetivo y tipo de cliente, está en
`references/estructura.md`. Los campos del config, en `references/config.md`.

1. **Material.** Logo, fotos reales (producto, personas usándolo, el local o la persona), mockup del infoproducto,
   video explicativo o spoiler, capturas de testimonios y resultados (con permiso), link de pago. Desde la carpeta
   del cliente, la media del hub (`leer_cliente`), adjuntos, Drive o su web e Instagram. Lo que falte:
   - fotos inspiracionales o del producto: se pueden generar con IA (siempre como ilustración, nunca como
     "resultado de un cliente"), o pedir;
   - mockup: armarlo con la portada del producto;
   - testimonios y resultados: **no se inventan**. Si todavía no hay, van como `ejemplo: true` (la página muestra
     "Ejemplo" y no se puede publicar como final) o se saca el bloque.
2. **Copy.** Escribir bloque por bloque con `references/estructura.md` y la investigación: primero la promesa
   (resultado + tiempo + transformación, 3 versiones y elegir la más concreta), después el resto en orden. Español
   de Argentina con voseo, salvo que el público sea de otro país.
3. **Config.** Carpeta de trabajo `landing-<marca>/` con `config.json` (copiado de `assets/ejemplo-venta.json`) e
   `img/`. Colores y letras de la marca: `acento` con buen contraste para el texto del botón (`sobre_acento`).
4. **Armar.** `python3 -I <carpeta de la skill>/scripts/armar_landing.py landing-<marca>/config.json <salida>.html`.
   Lee los avisos: cada bloque recomendado que falta baja la conversión.
5. **Revisar** con Playwright en 390, 768 y 1440 px de ancho: sin scroll horizontal, sin errores de consola, todos
   los botones llevan a la oferta o al checkout, el formulario manda, la barra fija aparece en el celular después de
   la promesa, el video arranca al tocarlo. Mirar las capturas enteras antes de mostrarla (desactivar las
   transiciones para capturar).
6. **Mostrar el borrador** al usuario (SendUserFile con la página o las capturas) y ajustar.
7. **Publicar** en el hub (es la regla de brixx: la landing queda con link propio en brixx-hub):
   - armar con `--final` (no arma si quedan ejemplos, un precio tachado sin respaldo o una fecha límite vencida);
   - salida `public/material/landing-<marca>.html` y sus archivos en `public/material/landing-<marca>/` (el
     script los copia solo), en una rama con Pull Request, como todo cambio del repo;
   - link: `https://brixx-hub.vercel.app/material/landing-<marca>.html` (el de la preview de Vercel sirve para
     revisarla antes del "ok"). Usar `--url-base https://brixx-hub.vercel.app/material` para la imagen al compartir.
   - Si es de un cliente, sumar la ficha en **Demos web** del hub con su `cliente` igual al de la carpeta (así queda
     en su carpeta y en el pipeline).
   - Si el cliente la va a usar con su dominio o en Shopify, Tiendanube o Hotmart: el HTML es uno solo y se pega
     tal cual (con sus imágenes subidas ahí y las rutas cambiadas).
8. **Entregar**: el link, qué es supuesto o ejemplo y qué hay que reemplazar, y cómo medirla (píxel, UTM). Si va
   con anuncios, la skill `meta-ads` usa la misma investigación y repite la promesa y la oferta de la página.

## 5. Landing interactiva del hub (arquitectura e inmobiliarias)

brixx vende **landings interactivas premium**: Claude escribe el contenido en el idioma de los clientes del negocio
y el hub la dibuja con diseño de alta gama (portada con fotos o videos, secciones editoriales, mapa, reservas o
visitas y módulos por rubro). El cliente la revisa desde **su propio link**, deja notas y sube su material, y la
landing se rehace sola.

Se hace con el **conector del hub** (`buscar_cliente`, `cargar_intervencion`, `armar_landing`, `estado_landing`,
`mejorar_landing`). Si no está, pedirle al usuario que agregue el conector en Claude (en el hub: "Conectar con
Claude", junto a la cuenta) y parar.

| Variante | Para | Qué suma |
|---|---|---|
| `arquitectura` | estudios, arquitectos, interioristas | obras del estudio (portfolio), la mirada y el proceso, primera reunión |
| `inmobiliaria` | desarrolladoras, inmobiliarias, real estate | unidades con disponibilidad, filtros, plano y plan de pago; avance de obra; mapa con el entorno; visitas al showroom u obra |
| `general` | otro negocio que quiere una demo interactiva | mapa, reservas con pago de prueba, catálogo |

Si no se pasa, sale del rubro de la carpeta. Un arquitecto que vende las unidades de su propio proyecto va como `inmobiliaria`.

1. **Cliente.** `buscar_cliente`; si no existe, `cargar_intervencion` con todo lo que se sabe y el id de la carpeta
   sale de `estado_intervencion`.
2. **Datos reales.** Nombre del proyecto, ubicación, unidades o tipologías (m², dormitorios, precio o "consultar",
   cuáles están vendidas), entrega, amenities, financiación, idioma de sus compradores. Lo que no se sepa lo
   inventa Claude creíble (la landing dice que es una demo).
3. **Material.** Link de una carpeta de **Google Drive** con renders, planos, fotos y videos, compartida como
   "Cualquier persona con el enlace". Hasta 12 archivos por vez; videos de hasta 50 MB. Los planos van en la ficha
   de cada unidad.
4. **Armar.** `armar_landing` con `prospecto_id`, `que_mostrar` (1 a 3 oraciones: qué se vende), `plantilla`,
   `drive` e `indicaciones` (los datos del paso 2). Tarda 1 a 2 minutos.
5. **Revisar.** `estado_landing` hasta "Lista". Pasarle al usuario el **link público** (`/d/…`) para mostrarla y el
   **link de revisión** (`/r/…`) para el cliente: ahí, en su idioma, deja cambios, links de Drive y sube fotos o
   videos, y la landing se actualiza sola (hasta 8 pedidos por día).
6. **Mejorar.** `mejorar_landing` con `pedido` y/o `drive`. Lo anterior queda guardado en el hub ("Volver a antes
   de esto" en el material de la demo).

Reglas de este camino: nunca datos de contacto reales del cliente ni precios que el usuario no dio; nada se cobra ni
se guarda en las reservas ni en el plan de pago (es una demo); los videos 3D con IA se piden desde el hub, foto por
foto (necesitan la clave de Runway, Higgsfield o Hailuo con saldo; sin eso, la portada mueve las fotos con el
efecto cine); el precio del servicio sale del catálogo del hub (Inicio → Propuestas → Servicios).

## Reglas (las dos landings)

- **Nada que parezca real sin serlo.** Testimonios, resultados, reseñas, números de alumnos o ventas, logos de
  clientes y capturas son reales y con permiso, o van como ejemplo visible y no se publican así. No se escriben
  testimonios con nombres inventados.
- **Precio tachado** solo si se vendió de verdad a ese precio (`precio_antes_real` dice cuál y hasta cuándo).
- **Urgencia** solo real: una fecha de cierre que se cumple (la página cambia sola al vencer) o cupos que de verdad
  se agotan. Nunca contadores que se reinician.
- **Garantía** solo la que el vendedor cumple (Hotmart exige 7 días como mínimo).
- Sin promesas médicas, de ingresos ni de resultados garantizados; los resultados de otros van como experiencias,
  no como lo que le va a pasar a todos.
- Nunca una página que imite a otra marca u organización real, ni con la marca de un cliente sin que él lo sepa.
- Los posts, anuncios y la landing de un mismo lanzamiento dicen la misma promesa, el mismo precio y la misma oferta.
