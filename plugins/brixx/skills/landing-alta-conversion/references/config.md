# config.json de la landing

Copiá `assets/ejemplo-venta.json` y cambiá todo. Un bloque que no está en el config no se dibuja. Las rutas de
imágenes y videos pueden ser locales (relativas al config: `armar_landing.py` las copia), URLs (`https://…`) o del
sitio (`/material/…`). Sin imagen se ve un recuadro con el texto alternativo: sirve para el borrador, no para publicar.

En los textos: `*palabras*` = resaltado con el color `resalte`, `**palabras**` = negrita, salto de línea = `\n`.

## General

| Campo | Qué es |
|---|---|
| `objetivo` | `venta` · `suscripcion` · `recurso` · `portfolio` (define el orden de los bloques y qué es obligatorio) |
| `orden` | opcional: lista de bloques para cambiar el orden de su objetivo |
| `marca.nombre`, `marca.logo` | nombre y logo (PNG/SVG, horizontal; sin logo va el nombre) |
| `marca.colores` | `fondo`, `texto`, `suave` (texto secundario), `superficie` (tarjetas), `superficie2` (secciones alternas), `borde`, `acento` (botones y detalles), `sobre_acento` (texto sobre el acento), `resalte` (subrayado de las palabras clave) |
| `marca.tipografia` | `titulos` y `texto`: nombres de Google Fonts (por defecto Bricolage Grotesque y Figtree) |
| `seo` | `titulo` (pestaña y al compartir), `descripcion`, `imagen` (1200×630 al compartir; si no, la de la promesa) |
| `seguimiento` | `meta_pixel` (id del píxel: PageView, ViewContent, InitiateCheckout al tocar comprar, Lead al dejar el formulario) y `ga4` |
| `cabecera_boton`, `boton_fijo` | textos del botón de arriba y de la barra fija del celular |

Las UTM y el `fbclid` con que llega la persona se pasan solos al link de compra (para saber de qué anuncio vino cada venta).

## Bloques

| Bloque | Campos |
|---|---|
| `barra` | `texto` |
| `promesa` | `antetitulo`, `titulo`, `resaltado` (palabras del título en el color de acento), `bajada`, `cta`, `tags` (si no, los 3 primeros de la oferta), `prueba` (puntaje o cantidad real), `imagen`, `imagen_alt`, `mockup` (true = la imagen es un mockup sin fondo), `formulario` (true = el formulario va acá; objetivos gratis) |
| `inspiracion` | `antetitulo`, `titulo`, `bajada`, `imagenes` [3 × {`src`, `texto`}] |
| `dolores` | `antetitulo`, `titulo`, `items` [frases], `cierre` |
| `como_funciona` | `antetitulo`, `titulo`, `bajada`, `video` {`tipo` youtube · vimeo · mp4, `src`, `poster`, `vertical`}, `imagen` (sin video), `pasos` [{`titulo`, `texto`}] |
| `validacion` | `antetitulo`, `titulo`, `bajada`, `numeros` [{`valor`, `texto`}], `resultados` [{`imagen`, `texto`, `quien`, `ejemplo`}] |
| `beneficios` | `titulo`, `items` [{`icono` (emoji, opcional), `titulo`, `texto`}] |
| `comparacion` | `titulo`, `alternativas` [{`nombre`, `precio`, `contras` []}], `nosotros` {`etiqueta`, `nombre`, `precio`, `pros` []} |
| `oferta` | `tope` (franja de arriba), `mockup`, `nombre`, `subtitulo`, `incluye` [], `precio` ("29.900"), `moneda` ("ARS"), `moneda_iso` (para el píxel), `periodo` ("mes", suscripción), `precio_antes` + `precio_antes_real` (de dónde sale ese precio: sin esto `--final` no arma), `precio_texto` (objetivos gratis: "Gratis"), `cuotas`, `ahorro`, `boton` {`texto`, `url` = checkout, WhatsApp o agenda}, `tags` [], `medios_pago` [] |
| `urgencia` | `tipo` `fecha` {`fin` ISO con zona horaria, `texto`, `despues`} · `cupos` {`total`, `quedan`, `texto`} · `texto` (solo un texto). Va pegada a la oferta. No existen contadores que se reinician |
| `bonos` | `titulo`, `items` [{`imagen`, `nombre`, `texto`, `valor` (tachado), `hoy` ("Gratis", "Incluido")}], `total` |
| `garantia` | `dias`, `titulo`, `texto` |
| `testimonios` | `titulo`, `items` [{`nombre`, `detalle`, `texto`, `foto`, `captura`, `estrellas` (1–5, 0 = sin estrellas), `ejemplo`}] |
| `portfolio` | `titulo`, `trabajos` [{`imagen`, `titulo`, `rubro`, `resultado`, `url`, `ejemplo`}] |
| `faq` | `titulo`, `items` [{`p`, `r`}] |
| `cta_final` | `titulo`, `texto`, `boton`, `tags` |
| `cierre` | `texto`, `contacto` {`whatsapp`, `instagram`, `email`}, `links` [{`texto`, `url`}], `legales` |
| `formulario` | `campos` [`nombre`, `email`, `whatsapp`], `accion` {`tipo`, `destino`, `mensaje`}, `exito`, `descarga` (link que aparece al terminar), `redirigir`, `privacidad` |

## Formulario (objetivos gratis)

Una página sola no guarda datos: el formulario los manda a otro lado.

- `whatsapp`: abre WhatsApp al número de `destino` con `mensaje` (`{nombre}`, `{email}`). Lo más simple para
  negocios chicos; el dato queda en el chat.
- `webhook`: manda los datos en JSON a `destino` (Make, Zapier, n8n, un Apps Script de Google Sheets o la
  automatización del email marketing). Es lo que hay que usar para armar una lista.
- `url`: lleva a `destino` con los datos en la dirección (un formulario de MailerLite o similar que los complete).

`ejemplo: true` en un testimonio, resultado o trabajo muestra la etiqueta "Ejemplo" en la página y hace fallar
`--final`: es para el borrador que se le muestra al cliente antes de tener el material real.
