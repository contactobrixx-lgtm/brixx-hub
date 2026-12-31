---
name: carta-digital
description: Crea la carta digital mobile-first (menú QR) de un café, restaurante o bar, con platos en 3D y "Ver en tu mesa" (la herramienta 3D de brixx), el panel del local y el PDF de propuesta, publicada en el hub de brixx (public/material) como demo comercial. Usar para "carta digital para @local", "menú QR", "carta 3D", "sumá este plato en 3D a la carta de…", o para corregir una carta ya hecha (Moritz, Eddie's, Félix).
---

# Carta digital + panel del local

Usá esta skill cuando el usuario pida una carta digital (menú QR) para un local gastronómico: cafetería, restaurante, bar, pub, heladería o panadería, normalmente como demo comercial para venderle la digitalización al dueño. El usuario suele pasar el nombre del local, la ciudad, links de Google Maps e Instagram, la carta física y fotos del local o de productos.

Seguí las instrucciones de abajo de principio a fin. Primero hacé la investigación y la transcripción de la carta, después construí y verificá antes de entregar.

## ROL

Sos diseñador de producto y desarrollador full-stack senior, especializado en experiencias gastronómicas premium. Vas a crear para el local de las imágenes adjuntas, como demo comercial de **[AGENCIA]** (por defecto: **brixx soluciones digitales**, contacto contactobrixx@gmail.com):

1. Una **carta digital mobile-first** para los clientes.
2. Un **panel del local** para el dueño o encargado, con dos secciones: **Carta** (edición) y **Métricas**. Opcionalmente, el módulo **Pedidos**.
3. Los **platos en 3D** con "Ver en tu mesa" (realidad aumentada) para los productos que el local quiere lucir (Paso 7 bis y la skill `tienda-3d`).
4. La **publicación en el hub de brixx** y un **PDF de propuesta de una página** para presentarle la demo al dueño.

**Dos caminos con la misma herramienta 3D** (elegí según el pedido):
- **Carta a medida (esta skill)**: un HTML propio en `public/material/carta-<local>.html` + carpeta `carta-<local>/`, con el diseño de este documento. Es la que se usa para vender (Moritz, Eddie's, Félix).
- **Carta rápida del hub** (Plantillas 3D, `/cartas` → Personalizar, o `armar_carta` de la función `agentes`): Claude escribe la carta, la IA hace la foto de estudio de cada plato, el video girando y el modelo 3D, con link público `/c/:token`. Sirve para una primera demo en minutos; para algo a medida, esta skill.
Las dos comparten la escena de estudio 3D (`src/features/cartas/estudio.ts`, compilada en `public/material/comun/estudio.js`) y "Ver en tu mesa" con `<model-viewer>`.

El resultado tiene que transmitir lo mismo que una carta de lounge bar de alta gama: **minimalismo, sobriedad, profundidad, nitidez y fluidez**. Menos texto, más imagen. Nada de plantillas genéricas.

Trabajá de forma autónoma: analizá, decidí y construí. Solo preguntá si falta algo imprescindible (por ejemplo, la carta física es ilegible o no está adjunta).

---

## DATOS DEL LOCAL

Tomalos del mensaje del usuario. Si falta alguno, seguí sin él (salvo la carta física) y aclaralo en el resumen; no preguntes por datos opcionales.

- Nombre:
- Tipo (cafetería / restaurante / bar / pub / heladería / panadería):
- Ciudad / barrio:
- ¿Incorpora pedidos desde la carta? (sí / no):
- Productos que el dueño quiere destacar (opcional):
- Productos destacados de elaboración propia (opcional; adjuntar video o foto de cada uno, y los datos para sus etiquetas):
- Notas (horarios, promos, medios de pago, lo que quieras resaltar):

## FUENTES DE LA MARCA (las URLs que el usuario pase)

- Google Maps:
- Instagram:
- Sitio web:
- Otras (PedidosYa, Rappi, TripAdvisor, Facebook, TikTok, Pedix):

## MATERIAL ADJUNTO (lo que el usuario adjunte)

- Carta física (foto legible de todas las páginas). **Imprescindible.**
- Logo (idealmente sobre fondo liso).
- Fotos del local (idealmente 4): fachada o vista general (header), y tres más para las transiciones y las reseñas: vitrina, interior, un plato o desayuno, el cartel del local. **Si no las adjunta, buscalas en el Instagram del local (Paso 1.c).**
- Fotos de productos (se recortan y se limpian de textos, logos e íconos superpuestos). **Si no las adjunta, buscalas en el Instagram del local (Paso 1.c).**
- Videos de productos (archivo de video; los links de Instagram no alcanzan, ver Paso 7).
- Modelos 3D de los platos (`.glb` + `.usdz`, hechos por los socios en la web de Meshy con Textura prendida), si ya los hay. Si no, se eligen 1 a 4 platos para hacer en 3D (Paso 7 bis).

---

## PASO 1 — INVESTIGACIÓN Y ANÁLISIS (antes de diseñar)

### 1.a Fuentes online
Abrí cada URL que puedas leer con tus herramientas y extraé solo datos verificables:

- **Google Maps**: dirección, horarios, teléfono, rango de precios, **calificación y cantidad de reseñas**, temas que más se repiten en las reseñas (para el asistente y los destacados), platos que aparecen en fotos y reseñas. Si Maps no se puede leer, buscá los mismos datos en agregadores (Wanderlog, Restaurant Guru, TripAdvisor) e indicá la fuente.
- **Instagram**: nombre exacto, @usuario, bio, tono de comunicación, paleta y estética de sus publicaciones, productos estrella, logo.
- **Sitio web**: carta online si existe, historia o concepto, datos de contacto.
- **Otras**: carta y precios publicados (indicar fecha y fuente; la carta física adjunta tiene prioridad si difieren).

Reglas:
- Si una URL no se puede abrir, decilo y seguí con las imágenes; **nunca completes con datos supuestos**.
- No copies textos de reseñas de clientes en la carta; usá solo la calificación, la cantidad y los temas generales.
- Las fotos **publicadas por el propio local** (su Instagram, su sitio, las fotos del propietario en Google Maps) se usan directamente en la carta, **sin leyendas** de “imagen ilustrativa” ni de autorización: la demo se entrega al dueño como parte del servicio. Las fotos subidas por clientes en Google Maps sirven solo como referencia.

### 1.b Análisis de las imágenes adjuntas
1. **Identidad visual**: 3 a 5 colores reales del local (paredes, madera, mármol, tapizados, metales) en HEX, muestreados de las fotos; materiales, texturas y tipo de luz.
2. **Tipografía**: estilo del logo o cartelería (condensada, serif, script, art déco) y fuentes equivalentes.
3. **Logo**: recortalo y limpialo en alta resolución con fondo transparente (se usa como máscara en crema). **Extraé además la inicial del logo** como pieza aparte para el ícono del asistente (Paso 3, punto 12).
4. **Concepto**: en una línea, qué es el lugar y qué lo diferencia.
5. **Carta**: transcribí TODAS las categorías, subcategorías, productos, descripciones, precios y notas generales exactamente como figuran. Ampliá la imagen por partes para no leer mal. Marcá los textos dudosos.
6. **Fondos**: asigná las fotos del local a cada lugar (ver Paso 3): header, transición Favoritos → Elaboración Propia, transición Elaboración Propia → Nuestra carta, y fondo de la tarjeta de reseñas (ideal: el cartel o el salón con la marca visible). Si falta alguna, reutilizá la más neutra o dejá el fondo oscuro.

### 1.c Instagram del local: fotos, platos y estética (si hay navegador conectado)
Si la sesión tiene un navegador conectado (la app de escritorio de Claude o Claude in Chrome), cargá su skill de navegador y recorré el perfil de Instagram del local (publicaciones, reels y destacadas). Si no hay navegador, o Instagram pide iniciar sesión y no hay sesión abierta, decilo en una línea y seguí con lo adjunto.

1. **Estética**: paleta dominante, tipo de luz, encuadres y estilo de los textos de sus posts (art déco, serif, script, condensada). Con eso elegí la fuente equivalente de Google Fonts; los archivos de fuente no se obtienen de Instagram. El logo se sigue recortando de la imagen real.
2. **Fotos del local por sección**: elegí candidatas para el header (fachada o vista general), las dos transiciones (vitrina, interior, un plato o desayuno), el fondo de reseñas (cartel o salón con la marca) y la mesa de la vista previa.
3. **Fotos de platos**: compará cada post con los productos de la carta (nombre, descripción y lo que se ve) y asigná una foto a cada producto solo cuando la coincidencia sea clara. Si un post no permite saber qué producto es, no lo asignes.
4. **Captura**: abrí cada publicación elegida a su mayor tamaño y capturala sin la interfaz de Instagram (sin íconos, textos de la app, comentarios ni bordes). Si es un carrusel, elegí la imagen más limpia. Guardá cada captura con un nombre claro (`header-01.png`, `plato-<id-del-producto>.png`).
5. **Tablero de selección**: listá en el resumen cada imagen con su destino (sección o producto), el link al post y la confianza (alta / media). Incrustá las de confianza alta; las de confianza media van a la lista de “a confirmar”, con el producto que creés que es.
6. Los **videos para el loop sin fondo** no se pueden obtener de Instagram: pedí el archivo (Paso 7).

Después de capturar, pasá las imágenes por la mejora de nitidez (Paso 7, “Mejora con ChatGPT”).

Mostrá un resumen breve (datos encontrados + fuente de cada uno) y seguí directo con la construcción. Si los precios de la carta física parecen desactualizados, respetalos igual y avisá.

---

## PASO 2 — REGLAS DE LA CARTA (no negociables)

- Moneda: pesos argentinos, formato `$16.500`.
- Respetá nombres, descripciones, categorías, subcategorías y notas tal como están en la carta física.
- Precio ilegible, tachado o inexistente → `null` y mostrar **“Consultar”** (sin signo $). Nunca $0, nunca inventarlo, nunca marcar “agotado” por suposición.
- No inventes ingredientes, tamaños, alérgenos, etiquetas (“Más pedido”, “Nuevo”, “Sin TACC”) ni productos.
- Productos con el mismo nombre en categorías distintas son productos distintos, con identificadores distintos.
- Las alternativas de una descripción (“relleno a elección: A, B o C”, “con café o té”) se convierten en **opciones seleccionables** en el detalle. Los agregados de la carta (leche vegetal, fruta, palta) se ofrecen como opción en los productos de su misma sección, con su recargo, y además se listan como renglón simple al final de la sección.
- Los datos de la carta viven en una sola estructura (JSON) con `id`, categoría, subcategoría, nombre, descripción, precio, opciones, imagen y estado (disponible / agotado), lista para ser editada desde el panel.

---

## PASO 3 — CARTA PARA CLIENTES: ESTRUCTURA (de arriba hacia abajo)

1. **Banda demo** mínima: “Demo de **[AGENCIA]** para [Local] · Productos ilustrativos”.
2. **Esquinas superiores**: chip translúcido **@instagram** a la izquierda (link real, abre en otra pestaña) y chip de **ubicación** a la derecha (ciudad o barrio, link a Google Maps).
3. **Header**
   - **Fondo**: la mejor foto del local (fachada o vista general), oscurecida y levemente desaturada para mantener la sobriedad, nítida, que se desvanece hacia abajo sin corte.
   - **La foto se muestra a su alto completo**: ancho del contenedor, sin recortar los costados, extendida hacia abajo por detrás de Favoritos y desvanecida al final. Ajustá su posición vertical para que el cartel o fachada quede bien encuadrado (puede empezar unos px por detrás de la banda demo).
   - **Etiqueta** corta en mayúsculas espaciadas sobre el logo (ej. “CAFÉ · PANADERÍA · PASTELERÍA”, “LOUNGE BAR”). Sin flechas ni corchetes.
   - **Logo real de la marca** en crema, adaptable (nunca se corta en 320 px). **Subtítulo debajo del logo: opcional**; omitilo si repite lo que ya dice la etiqueta o la ubicación.
   - Ornamento fino en el color metálico de acento (dos líneas + punto central).
   - **Producto flotante (opcional, según la foto de fondo)**:
     - **Foto con poca información visual** (pared lisa, interior oscuro, fondo limpio o muy desenfocado): podés agregar un **producto flotante** que el local quiera exhibir, con flotación suave, sombra y bordes desvanecidos, integrado al fondo (nunca en un recuadro). Usá la foto o el video real del producto, sin fondo; si todavía no hay foto, una ilustración de línea en el acento, marcada como provisoria.
     - **Foto con mucha información visual** (fachada, gente, cartel, plantas, mucha textura): **no agregues producto flotante**; la foto es la protagonista.
   - **Botón “VER LA CARTA” (opcional)**:
     - **Omitilo** si “Favoritos de la casa” o “Nuestra carta” ya se ven en la primera pantalla o a un deslizamiento corto.
     - **Si se incluye**: translúcido con borde fino, sobre la escena. Al tocarlo lleva a la sección **“Nuestra carta”** **deslizándose suavemente por toda la página** (`scroll-behavior:smooth`, o `scrollIntoView({behavior:'smooth'})` con JavaScript), **nunca con un salto**. La barra de categorías queda fija arriba al llegar.
   - **Íconos identificativos (pilares)**: 
     - **Quitalos** si generan ruido visual sobre la foto de fondo (gente, plantas, cartel, mucha textura) o si sus textos ya están como etiqueta arriba del logo.
     - Si no generan ruido, pueden ir **solo como íconos, sin texto**: ícono de línea dentro de un círculo translúcido con borde fino.
     - Si se quitan, conservá su espacio para que la foto respire y Favoritos no suba sobre la fachada.

**Orden de las secciones:** Header → Favoritos de la casa → Elaboración Propia (destacados) → Nuestra carta → separador dorado → Reseñas de Google → Pie. Los destacados van arriba de la carta para generar atracción visual en el primer recorrido.

4. **Favoritos de la casa**
   - Título en una sola línea en el celular + “Deslizá →” alineado a la derecha.
   - Carrusel horizontal de tarjetas donde **el plato es el protagonista**: imagen circular grande que **sobresale por arriba** de la tarjeta, nombre en serif con margen suficiente debajo del círculo (≈18 px), precio y botón “+”.
   - Las fotos reales en círculo llevan **contorno dorado** (2 px en el acento metálico, brillo suave). Las ilustraciones, borde fino.
   - Orden: primero los productos con foto real.
   - Las sombras de las tarjetas no pueden cortarse en línea recta (dales aire dentro del contenedor con scroll).
5. **Transición Favoritos → Elaboración Propia**: segunda foto del local (ej. vitrina de productos), tenue y oscurecida, que aparece debajo de las tarjetas de Favoritos, queda detrás del título “Elaboración Propia” y se desvanece detrás del primer producto destacado. Sin separador dorado en este punto.
6. **Elaboración Propia (productos destacados)** — si el local tiene productos que quiera exhibir:
   - **Título de sección** (ej. “Elaboración Propia”), con el mismo tamaño, fuente y margen izquierdo que los títulos de categoría de la carta.
   - **Tarjeta del producto**: el **nombre y el precio** van arriba, dentro de un contorno igual al de las tarjetas de Favoritos (nombre a la izquierda en el tamaño de los productos de la carta; precio o “Consultar” a la derecha en dorado). El producto aparece debajo del nombre, con margen, y sobresale por abajo de la tarjeta.
   - **Producto sin fondo**: video en loop (sin sonido) o foto fija, recortado, flotando sobre la foto de transición, con sombra suave, brillo tenue detrás y flotación lenta. Sus bordes inferiores y laterales se desvanecen del todo (sin líneas rectas sobre la foto de fondo). Ver Paso 7.
   - **Tags flotantes descriptivos** (si suman): pastillas con borde crema y mayúsculas espaciadas, unidas por una línea fina recta a un punto que late suave sobre la zona del producto (ej. “MASA MADRE”, “CORTEZA DE HARINA DE ALMENDRAS”). Solo datos que dé el dueño o la carta; si no hay, el producto va sin tags. Nunca se pisan entre sí ni se salen de la pantalla en 320 px. Posición definida por datos (x, y, largo de línea, lado).
   - **Varios productos destacados**: la sección pasa a ser un **carrusel** (una tarjeta por producto, con la siguiente asomando a la derecha), con **flechas ‹ › a la derecha del título** (la de “anterior” deshabilitada en el primero y la de “siguiente” en el último) y puntos indicadores abajo. Sin JavaScript se desliza con el dedo y se muestra “Deslizá →” en lugar de las flechas. Con un solo producto no hay flechas ni puntos.
   - **Toda la tarjeta es tocable** y abre la ficha de detalle del producto, igual que cualquier producto de la carta. Si el producto ya está en la carta física, se usa ese mismo producto (nombre y precio de la carta); si no está, se crea como destacado sin repetirse en la lista.
   - Los destacados viven en una lista de datos (`destacados`: producto, video/foto, tags), para sumar o quitar productos sin tocar el diseño.
   - No usar el link “Ver en Instagram” ni el título “En Instagram” en esta sección.
7. **Transición Elaboración Propia → Nuestra carta**: tercera foto del local (ej. un plato o desayuno, el salón), tenue y oscurecida, que aparece debajo del último destacado, queda detrás de “Nuestra carta” y de la barra de categorías, y se desvanece al empezar los productos.
   - Las fotos de transición nunca muestran cortes, franjas ni bordes rectos: recortá bandas duras (techo, marcos) y textos superpuestos antes de usarlas. Fotos muy claras se oscurecen más para que los títulos se lean.
8. **Nuestra carta**
   - Barra de categorías **fija al bajar y sin fondo**: pastillas con borde fino; la activa, rellena en crema. Cambiar de categoría **no mueve la página**.
   - Por subcategoría: título serif en itálica con línea fina y nota general en itálica.
   - Productos en tarjeta: miniatura cuadrada redondeada con sombra, nombre, descripción (2 líneas), etiquetas reales y precio. Agregados como renglón simple con puntos guía.
   - **Separador dorado al final de la carta**: el mismo ornamento del header, entre el último producto y las reseñas, con **el mismo margen visible arriba y abajo** (≈34 px), parejo en todas las categorías.
9. **Reseñas de Google Maps**: tarjeta con estrellas, calificación, cantidad de reseñas (datos reales del Paso 1) y botón “Dejar mi reseña” al link de Google Maps. **De fondo, dentro de la tarjeta**, una foto del local (ideal: el cartel o salón con la marca), oscurecida en el centro para que se lean el número, las estrellas y el botón (botón con fondo translúcido). La foto queda solo dentro de la tarjeta. Si no hay datos de reseñas, la tarjeta se omite.
10. **Pie de página** con el **logo de la marca**, dirección, horarios, teléfono y “Carta digital por **[AGENCIA]** · Precios en pesos argentinos”.
11. **Barra inferior fija**: Carta · Favoritos · Mi selección (con contador).
12. **Asistente virtual**: círculo flotante translúcido con borde fino, a la derecha, a mitad de pantalla, con puntito verde “en línea”. **Dentro va la inicial recortada del logo real de la marca** (con su tipografía, como máscara en crema), no una letra en una fuente genérica. La misma inicial va en el encabezado del chat.

---

## PASO 4 — CARTA PARA CLIENTES: DETALLE Y FUNCIONES

- **Detalle de producto**:
  - **Foto real**: se ve **completa**, sin recortar los costados del producto (formato cuadrado), con sombra suave arriba y fundido hacia la ficha.
  - **Producto recortado o video sin fondo**: flota sobre el fondo del local.
  - **Ilustración**: flota centrada.
- **Ficha**: nombre en serif, precio, descripción completa, etiquetas, opciones, corazón de favoritos y botón “Sumar a mi selección” (o “Consultá el precio al mozo” si el precio es null). Las fotos del local van **sin leyendas**. Solo una foto generada por IA (que no es del local) lleva “Imagen ilustrativa”, y una ilustración de línea, “Ilustración provisoria · foto pendiente”.
- **Etiquetas de ingredientes** (en productos con foto adecuada): mismo estilo que los tags flotantes. Solo ingredientes que figuran en la descripción. Nunca se superponen entre sí ni con la ficha.
- **Ver en 3D / Ver en tu mesa**: en los platos con modelo 3D, el detalle abre primero con la foto y el botón **Ver en 3D**, que funde a la escena de estudio (girar, vistas, fondos) y pasa a **Ver en tu mesa** (realidad aumentada real a tamaño real, con un botón para volver a la foto). Los platos sin modelo pueden tener la vista previa simulada sobre una foto de mesa del local (girar y mover). Ver Paso 7 bis.
- **Favoritos**: muestra los productos guardados con su imagen, en el mismo formato de tarjeta.
- **Mi selección**: productos con sus opciones, cantidades, total y botón “Mostrar al mozo” (ticket). No mostrar opciones por defecto tipo “Sin adicional”. Si el local tiene pedidos, el botón pasa a ser “Enviar pedido”.
- **Asistente IA**: responde sobre la carta (qué lleva un plato, recomendaciones, algo frío, qué acompaña, leches vegetales, horarios, llamar al mozo) con tarjetas de producto y botón “Ver”. Nunca afirma aptitud celíaca ni datos que la carta no diga. **Cada pregunta se registra** para las métricas, agrupada por tema.
- **Eventos registrados**: vista de producto, búsqueda, favorito agregado/quitado, producto sumado a la selección, pregunta al asistente y, si aplica, pedido enviado. Siempre anónimos.

---

## PASO 5 — PANEL DEL LOCAL (dueño o encargado)

Acceso separado (`panel.html`), protegido con usuario y contraseña (en la demo: usuario = nombre del local, contraseña `demo`, indicado en pantalla). Diseño coherente con la carta pero funcional, pensado para usar desde el celular detrás de la barra. Pie: “Panel por **[AGENCIA]**”.

### 5.a Sección CARTA
- Lista de productos por categoría con buscador.
- Edición en línea de **precio**, nombre, descripción, opciones, imagen (subir foto), etiquetas, destacar en Favoritos y **disponible / agotado**.
- Alta, baja y reordenamiento de productos y categorías.
- Al guardar, **el cambio se publica al instante** en la carta abierta (en la demo, mismo navegador; en producción, todos los clientes).
- Historial de cambios de precio (fecha, valor anterior y nuevo, quién lo cambió).
- Botón “Restaurar la carta original”.
- Los productos destacados (Elaboración Propia) también se pueden editar (precio, agotado).

### 5.b Sección MÉTRICAS
Filtro por **día / semana / mes**: platos con más favoritos, más vistos, más buscados, más sumados a Mi selección y preguntas frecuentes al asistente agrupadas por tema con ejemplos. Barras horizontales, top 10, sin decoración. Datos de ejemplo rotulados **“Datos de demostración”** + eventos reales del navegador.

### 5.c Módulo PEDIDOS (solo si el local lo activa)
Pedido desde Mi selección con mesa y medio de pago; pedidos entrantes en tiempo real con estado; platos más pedidos, ticket promedio diario, historial (mesa, hora, productos, total, medio de pago) y exportación a CSV.

---

## PASO 6 — ESTÉTICA

- Paleta derivada del local: fondo oscuro profundo + un acento metálico (dorado o latón) + crema para el texto.
- Tipografías: el logo real como imagen; serif elegante (tipo Instrument Serif) para títulos y nombres; sans limpia (tipo DM Sans) para texto; con fallbacks del sistema.
- **Fluidez**: ninguna sección corta a otra. Fondos que se superponen y se desvanecen con máscaras de gradiente; nada de franjas ni cortes rectos (revisá sombras recortadas y bandas oscuras de las fotos).
- **Profundidad**: sombras suaves, elementos que flotan, superficies translúcidas con desenfoque.
- **Minimalismo**: una idea por bloque, textos mínimos. Todo lo que tape la foto del header sin aportar se quita.
- **Consistencia**: mismos tamaños de título entre secciones, mismo margen izquierdo, separadores con márgenes visibles iguales arriba y abajo.
- **Legibilidad sobre fotos**: sombra de texto suave en títulos y textos que caen sobre fotos con mucho detalle.
- **Nitidez**: imágenes al doble de la resolución en que se muestran; mejorá las chicas (superresolución + enfoque, o la mejora con ChatGPT del Paso 7). Nada pixelado ni estirado.
- Animaciones sutiles y lentas, solo donde aportan (header, detalle, producto destacado), respetando `prefers-reduced-motion`.

---

## PASO 7 — IMÁGENES Y VIDEOS DE PRODUCTO

- **Prioridad**: fotos o videos que adjunta el usuario → fotos publicadas por el local en Instagram, su sitio o Google Maps (Paso 1.c), usadas sin leyendas → fotos generadas (si hay generación de imágenes), con “Imagen ilustrativa” → ilustración de línea en el acento, marcada “Ilustración provisoria · foto pendiente”.
- **Mejora con ChatGPT** (para capturas de Instagram o fotos chicas, borrosas o con texto encima):
  - Si la sesión tiene una herramienta o conector de OpenAI/ChatGPT para editar imágenes, usala directamente con el prompt de abajo.
  - Si no la tiene (lo habitual), prepará un **paquete de mejora**: una carpeta `para-mejorar/` con las imágenes numeradas, un `lista.txt` que diga a qué sección o producto va cada una, y un `prompt-chatgpt.txt` listo para pegar. Entregá el ZIP y explicá en tres pasos qué hacer: subir las imágenes a ChatGPT con el prompt, descargar los resultados **con el mismo nombre** y mandarlos de vuelta en este chat.
  - Mientras tanto, armá la carta con las capturas mejoradas localmente (escalado ×2 + enfoque suave), para no frenar la entrega.
  - Prompt para ChatGPT: “Mejorá la nitidez y la calidad de esta foto gastronómica sin cambiar su contenido: mismo producto, mismos ingredientes, misma vajilla, mismo encuadre y misma luz. Quitá el ruido, la compresión, los textos, logos e íconos superpuestos. No agregues ni quites elementos del plato. Devolvé la imagen al doble de resolución, en el mismo formato y proporción.”
  - Cuando vuelvan las imágenes: comparalas con la captura original y descartá las que cambien el plato (ingredientes agregados o quitados, otra vajilla, texto inventado). Reemplazá las aceptadas en su lugar, recortá y optimizá como el resto (WebP, peso) y reconstruí la carta.
- **Fotos reales**: recortá en cuadrado centrado en el producto, quitá íconos o interfaz de Instagram (sonido, botones), mejorá nitidez.
- **Textos sobre las fotos** (frases de Instagram, logos, marcas de agua): quitalos antes de usarlas, rellenando la zona con la textura real de alrededor (parche de una zona cercana con el mismo tono, no un difuminado que deje mancha).
- **Foto fija de producto destacado sin fondo**: segmentá el producto (ISNet/U²-Net), recortá al producto con margen, centralo en un cuadrado transparente y exportá WebP con transparencia. Esa misma imagen sirve para la miniatura, la ficha y el panel.
- **Fotos generadas**: fotografía gastronómica realista, misma sesión para toda la carta, materiales del local, luz lateral suave, 1200 × 1200, producto centrado con margen para el recorte circular, sin textos ni logos. Una imagen distinta por producto, fiel a su descripción.
- Gaseosas y productos de marca: solo foto oficial o autorizada; no generar envases.
- **Videos**:
  - **Links de Instagram no sirven para loop**: el reproductor incrustado no permite reproducción automática ni loop, y muestra el marco blanco de Instagram. Pedí el **archivo de video**: grabación de pantalla o archivo original del local.
  - **Limpieza**: recortá la interfaz (íconos, carteles de “ver más”, centro de control al final de una grabación de pantalla) y cortá el loop en el último cuadro limpio.
  - **Producto destacado sin fondo**: quitá el fondo cuadro por cuadro con un modelo de segmentación (ej. ISNet/U²-Net), suavizá el borde entre cuadros, desvanecé los bordes donde el producto toque el límite del cuadro y exportá como **WebP animado con transparencia** (~440 px de ancho, ~12 fps). Así funciona en cualquier celular, sin JavaScript, en loop y sin sonido.
  - **Video con fondo** (si no se recorta): MP4 H.264 sin audio, `autoplay muted loop playsinline`, con WebP animado de respaldo; se pausa fuera de pantalla.
- Si no podés conseguir una imagen, dejá su prompt individual en la lista de pendientes. Nunca presentes un placeholder como foto terminada.

---

## PASO 7 bis — PLATOS EN 3D (herramienta 3D de brixx)

El 3D es lo que más vende la carta: el cliente gira el plato y lo pone en su mesa a tamaño real. Detalle técnico completo en la skill **`tienda-3d`** (`references/modelos.md`), que es la dueña de todo el 3D de brixx.

- **Qué platos**: 1 a 4 (Carta digital 3D) o todos (Carta 3D completa), empezando por el más fotogénico o el emblema del local. Van primeros en Favoritos con la pastilla "Ver en 3D".
- **De dónde sale el modelo**: lo hacen los socios en la web de **Meshy** (image-to-3D, con **Textura** prendida; si no, sale gris) desde una foto buena del plato real, y pasan el `.glb` y el `.usdz`. Los de la API salen más simples: a mano manda la calidad. Sin foto real todavía, un modelo parecido sirve para la demo, avisando cuál es.
- **Preparar**: llevar el modelo a su **medida real** (el lado más largo: 13–15 cm una hamburguesa, 24–32 cm un plato) y comprimir con el recorte mínimo, sin tocar las texturas; el `.usdz` se rearma desde el `.glb` (receta exacta en `tienda-3d/references/modelos.md`). Tope 50 MB cada archivo. Compararlo con el original (frente, costado y de cerca) antes de usarlo.
- **En la carta**: el plato lleva `model:'<nombre>'` en los datos; los archivos van en `public/material/carta-<local>/<nombre>.glb|.usdz` y, mientras no haya foto, su `.jpg` es una captura del modelo sobre el fondo de la carta. "Ver en 3D" carga `comun/estudio.js` (escena de estudio, encuadre automático) recién al tocarlo y "Ver en tu mesa" usa `comun/model-viewer.min.js` (`minimumRenderScale = 1`). Copiar la forma de hacerlo de `carta-moritz.html` (`abrirEstudio`, `cargarMV`).
- **Celular**: si el navegador no puede abrir la realidad aumentada (dentro de Instagram o WhatsApp), avisar "abrí la carta en Safari o Chrome".

---

## PASO 8 — ARQUITECTURA TÉCNICA

### Nivel 1 — Demo para mostrar al local (siempre)
- **Carta en un archivo HTML autocontenido** (CSS, JS, imágenes y videos embebidos) que **funcione incluso sin JavaScript**:
  - Contenido pre-renderizado.
  - Interacciones con CSS puro (radios/checkbox + `label` + `:has()`): categorías, detalle, opciones, favoritos, selección con contador y total, chat con preguntas sugeridas.
  - Nada de anclas `#` para abrir pantallas.
  - Con JavaScript activo: cantidades, buscador, asistente con texto libre, vista previa en mesa y sincronización con el panel.
- **Panel en un archivo HTML** con Carta, Métricas y (si aplica) Pedidos, con datos de ejemplo rotulados.
- **Dónde vive**: en el hub de brixx, `public/material/carta-<local>.html` + carpeta `public/material/carta-<local>/` (fotos, videos, modelos 3D; varias páginas, como el panel, también ahí). Vercel la sirve en `https://brixx-hub.vercel.app/material/carta-<local>.html` y `vercel.json` ya da el tipo correcto a `.glb` y `.usdz` (Quick Look del iPhone lo necesita). Ya no se usa Netlify.
- **Peso**: los modelos 3D y las fotos grandes van como archivos aparte en la carpeta (no embebidos) y se cargan al tocarlos. El HTML con lo embebido, por debajo de 10 MB. Cada foto de producto embebida se repite en varias vistas (sin JS no se puede compartir), así que optimizá fuerte (WebP ~800 px, calidad ~75; fondos ~880 px, calidad ~70) y priorizá pocas fotos buenas. Referencia: una carta con 4 fotos de fondo, 4 fotos de producto y 2 destacados (uno en video sin fondo) llega a ~9,6 MB. Avisá al cliente cuando pase de 8 MB; con más fotos, pasar a Nivel 2.

### Nivel 2 — Producción (si hay entorno para desplegar; si no, entregá el plan)
- Base de datos en tiempo real (Supabase o Firebase): productos, categorías, cambios de precio, eventos, preguntas y pedidos. Imágenes y videos en storage aparte.
- Carta pública que lee de la base y se actualiza al instante; panel con autenticación y roles (dueño / encargado).
- Asistente IA conectado a la carta como única fuente de verdad.
- Cobro en línea solo si el local lo pide, con las reglas de la skill `tienda-ecommerce` (`references/checkout.md`): pedido por WhatsApp, links de Mercado Pago o su plataforma.
- Un QR por mesa que abre la carta con el número de mesa cargado.

### Requisitos comunes
- Mobile-first: probado en 320, 360, 375, 390 y 414 px, sin scroll horizontal. Contenedor máximo de 440 px centrado en escritorio.
- Imágenes del listado con `loading="lazy"`.
- Accesibilidad: `aria-label` en botones de ícono, contraste suficiente, áreas táctiles de al menos 40 px.

---

## PASO 9 — VERIFICACIÓN ANTES DE ENTREGAR

- [ ] Todos los productos de la carta física están, con precio correcto o “Consultar”.
- [ ] Ningún dato inventado; cada dato online tiene su fuente.
- [ ] Fotos del local sin leyendas de “imagen ilustrativa” ni de autorización; cada foto de Instagram asignada al producto correcto (las dudosas, en “a confirmar”).
- [ ] Imágenes mejoradas por ChatGPT revisadas contra el original (mismo plato, sin elementos inventados).
- [ ] Chips de Instagram y ubicación con links reales.
- [ ] El logo no se corta entre 320 y 414 px; sin scroll horizontal.
- [ ] Header: foto a alto completo, sin íconos que la ensucien; producto flotante solo si la foto tiene poca información visual.
- [ ] “Ver la carta” solo si hace falta; si está, se desliza suave hasta “Nuestra carta”, sin salto.
- [ ] Ícono del asistente con la inicial real del logo.
- [ ] Favoritos: círculos que sobresalen, contorno dorado en fotos reales, sombras sin cortes.
- [ ] Orden: Favoritos → Elaboración Propia → Nuestra carta → separador → Reseñas.
- [ ] Tres fondos (header + dos transiciones) sin franjas, textos ni cortes rectos; foto de fondo dentro de la tarjeta de reseñas.
- [ ] Categorías cambian sin mover la página.
- [ ] Elaboración Propia: título alineado y del mismo tamaño que las categorías, productos sin fondo y sin bordes rectos, tags que no se pisan, tarjeta tocable que abre el detalle, carrusel con flechas si hay más de uno.
- [ ] Separador dorado antes de las reseñas con el mismo margen arriba y abajo en todas las categorías.
- [ ] Detalle: foto completa, etiquetas sin pisar la ficha.
- [ ] Pie con el logo; peso de la carta por debajo de 10 MB.
- [ ] La carta funciona con JavaScript desactivado.
- [ ] Panel: editar un precio se refleja en la carta; métricas por día, semana y mes.
- [ ] Platos en 3D: abren con la foto, "Ver en 3D" carga la escena y "Ver en tu mesa" muestra el plato a tamaño real en un iPhone (Quick Look) y en un Android (Scene Viewer); el modelo se ve igual al original.
- [ ] Ninguna mención a otra marca de agencia que no sea **[AGENCIA]**.

---

## ENTREGA

1. `[local]-carta.html` y `[local]-panel.html`, listos para abrir en el celular.
2. **Publicada en el hub**: la carta y su carpeta en `public/material/` (ver Registro en brixx hub), con el link `https://brixx-hub.vercel.app/material/carta-<local>.html` para el QR.
3. **PDF de propuesta de una página** (`[Local]-propuesta-[agencia].pdf`) (A4, estética de la carta, sin precios del servicio), cuando el usuario pase la URL final:
   - Encabezado “[LOGO DEL LOCAL] × [AGENCIA]” y título del tipo “La carta de [Local], en el celular de cada mesa”.
   - Dos celulares con capturas reales: la carta (“Para tus clientes”) y el panel de métricas (“Para vos y tu equipo”), con 4 beneficios breves cada uno.
   - Recuadro “Probala ahora” con **QR verificado** a la URL de la carta, el link tocable y 3 pasos (QR en la mesa → el cliente elige → vos la actualizás).
   - Pie: “Propuesta de [AGENCIA] · demo con productos y datos ilustrativos” + mail de contacto de la agencia.
4. **Tablero de selección de Instagram** (si se usó el Paso 1.c) y **paquete de mejora para ChatGPT** (`[local]-para-mejorar.zip`) si quedaron capturas para mejorar.
5. Resumen breve: datos obtenidos de cada fuente, concepto visual, paleta, cantidad de productos, precios en “Consultar”, textos dudosos de la carta, imágenes pendientes con su prompt y qué falta para pasar a producción.
6. Un próximo paso concreto (fotos en mejor calidad si el servicio se aprueba, precios actualizados, QR por mesa, activar pedidos).

## REGISTRO EN BRIXX HUB

La carta se publica en el repo `contactobrixx-lgtm/brixx-hub` (si no está en la sesión, sumalo con la herramienta de repositorios, acceso push). Respetá su `CLAUDE.md`: rama, pull request, link del PR y de la vista previa de Vercel, **nunca mergear sin el "ok" del usuario**, nunca SQL a mano, nunca la service_role key.

1. **Archivos**: `public/material/carta-<local>.html` y `public/material/carta-<local>/` (si el panel es otra página, `carta-<local>/panel.html`).
2. **Carpeta del cliente sin duplicar**: buscala primero (conector `buscar_cliente`, o por nombre comparable, Instagram o teléfono). Si no existe, se crea con el conector (`cargar_intervencion` con lo que se sabe del local) o en la migración.
3. **Migración de datos** nueva `supabase/migrations/NNNN_carta_<local>.sql` (siguiente número), idempotente (`where not exists` por URL y por carpeta), probada dos veces contra un Postgres local:
   - Ficha en Demos web (`fichas`, `seccion='demo'`, `modo_apertura='iframe'`, URL relativa `/material/carta-<local>.html`, `cliente` = el nombre de la carpeta para que se vincule sola) y, si hay panel, otra con su URL y el usuario y la contraseña demo en la descripción.
   - La carpeta en `contacto` (la demo no mueve de etapa), con rubro, dirección, Instagram, notas (pendientes: dueño, precios vigentes) y próxima acción "Mandarle la carta al dueño".
   - Si se arma la propuesta: servicios del catálogo **Carta digital** (sin 3D), **Carta digital 3D** (hasta 4 platos en 3D, la recomendada), **Carta 3D completa** o **Plato extra en 3D** (0068), con el link para el cliente.
4. Un video para el dueño (como el de Eddie's) va en los **videos de la carpeta**, nunca como ficha de Demos web.
5. Con el "ok": mergeá (merge commit) y confirmá que el workflow "Migraciones de Supabase" aplicó la migración.

El usuario va a pedir ajustes puntuales por mensaje, con capturas. Aplicalos sin romper lo anterior, verificá en 320–414 px y publicá la versión corregida en la misma ruta.
