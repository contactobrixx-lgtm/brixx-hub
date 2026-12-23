# Estructura de una landing de alta conversión

Es la estructura que usó un infoproductor que vende mucho, adaptada a cada objetivo. Cada bloque responde la
pregunta que la persona se hace en ese momento de la lectura. Si un bloque no tiene material real, se saca: un bloque
flojo resta confianza.

## La regla de la confianza

La persona llega desconfiada, más todavía si no hay una marca personal detrás (no ve una cara conocida). Toda la
página trabaja para bajar esa desconfianza:

- **Marca coherente con lo que se vende**: colores, letra, fotos y tono salen de la identidad de la marca y del
  público (un curso de yoga no se ve como un software contable). Si la marca no tiene identidad, se propone una
  simple: 1 acento, 1 fondo, 1 letra de títulos.
- **Fotos reales** antes que fotos de banco. Personas reales usando el producto, el producto real, el local real.
- **Prueba en cada tramo**: números, resultados y testimonios aparecen antes de pedir la plata, no solo al final.
- **Cero letra chica sorpresa**: precio, qué incluye, cómo se accede, garantía y medios de pago, claros.
- **Nada inventado**: testimonios, resultados, cupos, fechas límite y precios tachados son reales o no van
  (ver "Reglas" en SKILL.md).

## Los bloques, en orden (objetivo venta)

| # | Bloque (`config`) | Qué responde | Cómo se escribe |
|---|---|---|---|
| 0 | Barra (`barra`) | ¿Esto es serio? | Una línea arriba de todo: un dato de confianza o la novedad ("Inscripciones abiertas · acceso inmediato"). |
| 1 | **Promesa de valor** (`promesa`) | ¿Qué gano yo? | **Resultado + tiempo + transformación** en el título: qué logra, en cuánto tiempo y cómo cambia su vida. Las palabras del resultado van *resaltadas*. Bajada de 1–2 oraciones que saca la objeción principal ("sin experiencia", "sin máquinas"). Botón + 3 tags + prueba social corta (puntaje, alumnos). La foto o el mockup va al lado (en el celular, abajo). Es lo que hace que siga leyendo: si el título no atrapa en 5 segundos, nada de lo que sigue importa. |
| 2 | **3 imágenes inspiracionales** (`inspiracion`) | ¿Cómo sería mi vida con esto? | Tres fotos del **después**, alineadas a la promesa, cada una con una frase corta en segunda persona ("El olor a pan casero un domingo"). Fotos de personas o escenas, no del producto. |
| 3 | **Dolores** (`dolores`) | ¿Esto es para mí? | 3–5 frases en las palabras del cliente ideal (salen de la investigación: comentarios, reseñas, preguntas). Específicas, en primera o segunda persona. Cierre que saca la culpa y presenta el método ("No es falta de talento: te falta un método"). |
| 4 | **Cómo funciona** (`como_funciona`) | ¿Cómo es por dentro? | Video explicativo o spoiler (una clase, el producto andando, el antes y después) de 1–3 min, y 3 pasos simples del recorrido. Sin video, una imagen del producto por dentro. |
| 5 | **Validación** (`validacion`) | ¿A otros les funcionó? | Números reales (alumnos, ventas, años, puntaje) + 3 resultados con foto (capturas, antes y después, el producto hecho por clientes). Quien lo ve siente que otros ya se arriesgaron a comprar: eso da seguridad. |
| 6 | **Beneficios** (`beneficios`) | ¿Qué me llevo en concreto? | 4–6 beneficios (no características): título corto + una línea. Refuerzan la validación. Grilla de 2 o 3. |
| 7 | **Precio comparativo** (`comparacion`) | ¿Es caro? | 1–2 alternativas que cuestan más o dan menos (un taller presencial, una consulta privada, seguir probando solo) contra el producto, que queda como la mejor opción. Precios reales del mercado, sacados de la investigación. |
| 8 | **Oferta: llamado a la acción 1** (`oferta`) | ¿Cuánto y cómo lo compro? | Mockup + nombre + qué incluye (3–6 ítems con lo importante en **negrita**) + precio en oferta (el anterior tachado solo si es real) + cuotas + tags (acceso inmediato, garantía, compra segura) + botón de compra + medios de pago. Es el corazón de la página: todos los botones anteriores bajan acá. |
| 9 | **Urgencia** (`urgencia`) | ¿Por qué ahora? | Solo si aplica y es real: fecha de cierre del precio o de inscripciones (cuenta regresiva) o cupos que de verdad se agotan. Va pegada a la oferta. |
| 10 | **Bonos** (`bonos`) | ¿Qué más me llevo? | 1–3 bonos con imagen, qué resuelve y su valor por separado tachado ("Incluido"). Cierra con el total de los bonos. |
| 11 | **Garantía** (`garantia`) | ¿Y si no me sirve? | Sello con los días + "Probalo X días sin riesgo" + cómo se pide la devolución (un mensaje, sin preguntas). Pasa el riesgo de quien compra a quien vende. |
| 12 | **Testimonios** (`testimonios`) | ¿Qué dicen los que ya compraron? | Carrusel de 3–8 (ocupa poco alto). Mejor capturas reales (WhatsApp, comentarios, reseñas) con nombre y de dónde es. Variados: edad, punto de partida, resultado. |
| 13 | **Preguntas frecuentes** (`faq`) | ¿Y si…? | 5–8 objeciones reales: experiencia previa, qué necesito, cuándo empiezo y por cuánto tiempo, cómo pago, garantía, soporte. Respuestas cortas que terminan empujando a comprar. |
| 14 | **Llamado a la acción 2** (`cta_final`) | Está bien, ¿y ahora? | Bloque de color: repite la promesa en una frase, contrasta "dentro de X días podés… / o podés seguir…", botón y tags. |
| 15 | **Cierre** (`cierre`) | ¿Quién está detrás? | Una frase de la marca, contacto (WhatsApp, Instagram, email), legales. |

En el celular, después de la promesa aparece una **barra fija abajo** con el precio y el botón (se esconde sobre la
oferta y el cierre). Los botones de antes de la oferta bajan a `#oferta`; el de la oferta y el final van al checkout.

## Según el objetivo

| Objetivo | Para | Cambia |
|---|---|---|
| `venta` | infoproducto, producto, servicio con precio cerrado | La estructura completa de arriba. |
| `suscripcion` | membresía, comunidad, software, club, abono | Precio con `periodo` ("mes"); la comparación es contra pagar cada cosa suelta; la garantía es "cancelás cuando quieras" o días de prueba; los bonos son de bienvenida. Sin precio (newsletter o lista gratis) se comporta como `recurso`. |
| `recurso` | lead magnet: guía, clase, plantilla, desafío, lista de espera | **Gratis a cambio del contacto**: `formulario` (nombre, email y/o WhatsApp) en la promesa y en la oferta; sin comparación, bonos ni garantía; validación y testimonios cortos. La meta es que deje el dato: la página es más corta (promesa, inspiración, dolores, qué vas a aprender, prueba, formulario, FAQ). Lo que pasa después (email con la descarga, WhatsApp) va en `formulario.exito`. |
| `portfolio` | profesional, estudio, agencia, freelancer, creador que vende servicios | La "oferta" es **agendar una charla** o pedir presupuesto (WhatsApp, Calendly); el bloque `portfolio` (trabajos con rubro y resultado) va después de los dolores; `como_funciona` es el proceso de trabajo; precio opcional ("desde…"). Si es un estudio de arquitectura o una inmobiliaria, ver "Landing interactiva" en SKILL.md. |

## Según el tipo de cliente

Es el mismo `tipo_cliente` del hub.

- **Infoproductor** (curso, ebook, mentoría grupal): promesa de transformación medible; el spoiler es una clase; la
  validación son alumnos y sus resultados; mockup del curso (pantallas, libro); garantía de 7 días (la que exige
  Hotmart como mínimo); checkout en Hotmart, Mercado Pago o la tienda.
- **Comercio** (producto físico): la promesa es el resultado de usar el producto; inspiración con el producto en
  uso; "cómo funciona" es el producto andando o cómo se compra y llega; validación con ventas y reseñas;
  comparación con la alternativa del mercado; tags de envío, cuotas y cambios.
- **Profesional** (vende su tiempo: coach, nutricionista, abogado): foto real de la persona en la promesa; dolores
  y proceso de trabajo; validación con casos y años; oferta = agendar la primera consulta; garantía como
  compromiso ("si en la primera sesión no te sirve, no la pagás") solo si la da de verdad.
- **Creador de contenido**: según lo que venda (un producto propio = venta o recurso; servicios para marcas =
  portfolio con números de su audiencia y casos de marcas).

## Copy

- Segunda persona y voseo para Argentina; en otro país, el registro de ese país. Frases cortas.
- Beneficios antes que características: "pan de verdad en tu casa", no "12 recetas en PDF".
- Concreto y con números reales: "en 21 días", "15 minutos de trabajo real".
- Un solo objetivo por página: un producto, una acción. Sin links que lleven a otro lado salvo los del pie.
- Botones que dicen lo que pasa: "Quiero mi lugar", "Descargar la guía", "Agendar una charla"; nunca "Enviar".
- Las palabras del cliente: los dolores y las preguntas frecuentes salen de lo que dice la gente en la investigación.
- Sin promesas médicas, de ingresos ni de resultados garantizados.
