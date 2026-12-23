---
name: investigacion-mercado
description: Investiga el mercado de un producto, servicio o infoproducto (nicho, cliente ideal y sus palabras, tendencias, competencia, precios, ofertas, anuncios validados, calendario e identidad de la marca) y deja la investigación lista para la landing, la campaña de Meta Ads o la propuesta. Usar para "investigá el mercado de…", "analizá la competencia de @marca", o como primer paso de las skills landing-alta-conversion y campanas-meta-ads.
---

# Investigación de mercado

La usan otras skills como primer paso (`landing-alta-conversion` antes de escribir la página, `campanas-meta-ads` antes de elegir
productos y ángulos) o el usuario sola. Termina siempre con dos archivos en `investigacion-<marca>/`:
`investigacion.md` (para leer) y `investigacion.json` (para las otras skills), con las fuentes.

## 0. Antes de empezar

- **¿Ya hay una?** Si hay una investigación del mismo producto de los últimos 60 días (en el chat, en la carpeta
  `investigacion-<marca>/` o en el hub: el informe del agente **Competencia y contenido** o la carpeta del cliente
  con `leer_cliente`), usarla y completar solo lo que pida la skill que llama.
- **Datos de partida** (de lo que dé el usuario; "@marca" identifica al cliente): qué se vende, precio, a quién,
  país o ciudad, web, Instagram, página de ventas actual, competidores que ya conoce. Preguntar una sola vez, en un
  solo mensaje, solo lo que no se pueda investigar; si no responde, avanzar y marcar los supuestos.
- **Herramientas**: búsqueda y lectura web; Claude in Chrome o el navegador integrado para lo que no se lee con
  WebFetch (Instagram, Biblioteca de anuncios, Mercado Libre; cargar la skill del navegador antes del primer paso);
  el conector del hub (`buscar_cliente`, `leer_cliente`) para la carpeta y la media del cliente.

## 1. Nicho y cliente ideal

- **Nicho**: categoría, sub-nicho y en qué se diferencia el producto. Tamaño y momento del mercado si hay datos.
- **Cliente ideal**: quién compra (edad, situación, nivel de experiencia, poder de compra) y quién decide.
- **Sus palabras**: dolores, deseos, miedos y objeciones **como los dice la gente**, sacados de comentarios de
  Instagram y TikTok de la competencia, reseñas (Google Maps, Mercado Libre, Hotmart), foros, Reddit y preguntas
  frecuentes de otros. Anotar frases textuales con su fuente: son la materia prima de los dolores, las preguntas
  frecuentes y los ganchos.
- **Nivel de conciencia**: ¿sabe que tiene el problema? ¿conoce las soluciones? ¿conoce el producto? (define si la
  promesa arranca por el dolor, por el resultado o por la oferta).

## 2. Tendencias y calendario

- Qué se busca y qué se publica del tema ahora: Google Trends del país, temas y formatos que crecen en Instagram y
  TikTok, palabras que usa la gente.
- Estacionalidad y fechas comerciales cercanas (Hot Sale, CyberMonday, Black Friday, Día del Padre o de la Madre,
  Navidad, vuelta a clases, verano, Año Nuevo para infoproductos de hábitos).

## 3. Competencia (3 a 5 directas y 1 o 2 referentes)

Por cada una: nombre y link, **promesa principal** (el titular de su página), precio y cuotas, qué incluye, bonos,
garantía, medios de pago, embudo (anuncio → página → checkout, clase gratis, WhatsApp), **estructura de su
landing** (qué bloques tiene y cuáles le faltan), prueba social (cuánta y de qué tipo), tono e identidad visual,
y qué dicen sus clientes (lo bueno y las quejas).

Cerrar con **el hueco**: lo que nadie promete, nadie muestra o todos hacen mal, y cómo puede ocupar ese lugar el
producto (promesa más concreta, más prueba, mejor garantía, precio mejor explicado, formato distinto).

## 4. Precios y ofertas del mercado

- Rango de precios del producto y de **las alternativas** (lo que la persona haría si no compra: un taller
  presencial, una consulta privada, contratar a alguien, seguir probando solo, el producto importado). Sirve para
  el precio comparativo de la landing.
- Ofertas comunes: packs, 2x, % por transferencia, bonos, regalos, envío gratis, garantías, cuotas sin interés.
- Precio sugerido con su razón (físico: ≈ 2 a 2,2 × costo, redondeado a $X.900 y comparado con la competencia).

## 5. Anuncios validados

Biblioteca de anuncios de Meta (facebook.com/ads/library), país del cliente, por marca, competidores y palabras
clave. **Validado** = activo hace 30+ días, varias versiones del mismo creativo o el mismo ángulo repetido por
varios competidores. Anotar ángulo, formato, gancho, oferta y a qué página lleva. En Meta solo se mira: nunca se
crea, activa ni modifica nada.

## 6. Identidad de la marca

De la carpeta del cliente (archivos, media del hub), adjuntos, web e Instagram: logo, paleta (hex), letras, estilo
de fotos, tono de voz, promesa actual, productos destacados y temas que mejor le funcionan. Si no tiene identidad,
proponer una simple coherente con el nicho y el público (1 acento, 1 fondo, 1 letra de títulos). Nunca usar fotos de
personas públicas.

## 7. Conclusiones para usar

- 3 **promesas posibles** (resultado + tiempo + transformación), de la más concreta a la más amplia.
- Los 5 **dolores** y las 6–8 **objeciones** principales, con las palabras del cliente.
- **Ángulos** de comunicación (dolor / solución, oferta / urgencia, curiosidad / demostración) con los ganchos.
- **Oferta recomendada**: precio, qué incluye, bonos, garantía y urgencia real si la hay.
- **Riesgos y supuestos**: lo que no se pudo verificar, dicho como tal.

No inventar precios, métricas ni testimonios: lo que no se pudo verificar se dice. Citar las fuentes abiertas.

## Salida

`investigacion-<marca>/investigacion.md`: las secciones de arriba, con tablas para la competencia y los precios, y
"Fuentes" al final.

`investigacion-<marca>/investigacion.json`:

```json
{
  "marca": "", "producto": "", "fecha": "AAAA-MM-DD", "pais": "",
  "nicho": "", "cliente_ideal": { "quien": "", "nivel_conciencia": "", "dolores": [], "deseos": [], "objeciones": [], "frases": [{ "texto": "", "fuente": "" }] },
  "tendencias": [], "calendario": [{ "fecha": "", "motivo": "" }],
  "competencia": [{ "nombre": "", "url": "", "promesa": "", "precio": "", "incluye": [], "bonos": [], "garantia": "", "embudo": "", "landing": { "tiene": [], "falta": [] }, "prueba_social": "", "quejas": [] }],
  "hueco": "",
  "precios": { "rango": "", "alternativas": [{ "nombre": "", "precio": "", "contras": [] }], "ofertas_comunes": [], "sugerido": "", "razon": "" },
  "anuncios_validados": [{ "marca": "", "angulo": "", "formato": "", "gancho": "", "oferta": "", "destino": "" }],
  "identidad": { "logo": "", "colores": {}, "tipografias": [], "tono": "", "fotos": "" },
  "promesas": [], "angulos": [{ "tipo": "", "gancho": "" }],
  "oferta_recomendada": { "precio": "", "incluye": [], "bonos": [], "garantia": "", "urgencia": "" },
  "supuestos": [], "fuentes": [{ "titulo": "", "url": "" }]
}
```

Si la pidió el usuario directamente (no otra skill), entregar `investigacion.md` con SendUserFile y un resumen de 3
líneas: el hueco, la promesa recomendada y la oferta. Si es de un cliente del hub y el usuario lo pide, cargarla en
su carpeta con `cargar_intervencion` (texto) para que la síntesis la tome.
