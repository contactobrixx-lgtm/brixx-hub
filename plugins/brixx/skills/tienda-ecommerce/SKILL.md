---
name: tienda-ecommerce
description: Arma la tienda online de un cliente de brixx que vende productos físicos o servicios: elige el formato (tienda propia en el hub, la plataforma que ya usa el cliente o la Tienda 3D), fichas de producto, carrito, envíos, cuotas, cobro (Mercado Pago, Tiendanube, Shopify o WhatsApp) y medición de las ventas, con una landing de alta conversión adelante si suma. Es la dueña de las reglas de cobro que usan las otras skills. Usar para "tienda online para @marca", "ecommerce", "vender online", "carrito", "checkout", "cobrar con Mercado Pago", "conectar Tiendanube / Shopify" o para mejorar una tienda que ya existe.
---

# Tienda ecommerce

Para comercios que venden **productos físicos o servicios** por internet. Primero se entiende qué vende el cliente,
cómo cobra hoy y cómo entrega; eso decide el formato. Las demás piezas no se repiten acá: se usan las skills que ya
las hacen.

| Pieza | Dónde vive |
|---|---|
| Cobro, carrito, envíos, cuotas y medición | **Acá**: `references/checkout.md` (la usan también `landing-alta-conversion`, `carta-digital` y `catalogo-cotizador`) |
| Landing de venta (el enfoque psicológico: promesa, dolores, oferta, garantía) | Skill **`landing-alta-conversion`** |
| Investigación de mercado (competencia, precios, palabras del cliente) | Skill **`investigacion-mercado`** |
| Venta mayorista con precios por cantidad | Skill **`catalogo-cotizador`**: se suma solo si el cliente vende por mayor |
| Productos en 3D, "Ver en tu casa", perchero de ropa | Skill **`tienda-3d`**: herramienta premium, solo si le suma a la marca |
| Campañas para llevar gente a la tienda | Skill **`meta-ads`** |

## 1. Identificar

1. **Cliente.** Con el conector del hub: `buscar_cliente` y `leer_cliente` (carpeta, tipo de cliente, rubro,
   objetivos, soluciones, media). Un cliente tiene **una sola carpeta**: si no existe, `cargar_intervencion` sin
   `prospecto_id` la crea; si existe, se usa esa.
2. **Qué vende**: cuántos productos (5, 50, 500), variantes (talle, color), si son físicos o servicios, precio
   promedio y si tiene stock real.
3. **Cómo cobra y entrega hoy**: WhatsApp y transferencia, Mercado Pago, una tienda en Tiendanube o Shopify,
   local físico; si envía (a dónde, con qué correo o moto) o solo retira.
4. **Si vende por mayor** (técnicos, revendedores, comercios): entonces suma `catalogo-cotizador`.
5. **Identidad**: logo, colores, fotos reales de producto (la media de la carpeta suele tenerlas).

Preguntar **una sola vez, en un solo mensaje**, solo lo que no se pueda investigar (cómo cobra, si envía, precios
reales). Lo que falte va como ejemplo marcado en el borrador.

## 2. Elegir el formato

| Caso | Formato |
|---|---|
| Ya tiene Tiendanube o Shopify andando | **Se queda con su plataforma**: brixx suma lo que le falta adelante (landing, Tienda 3D, campañas) y los botones llevan a su carrito. No se migra una tienda que funciona. |
| Pocos productos (hasta ~30), vende por WhatsApp o Mercado Pago y no quiere pagar abono de plataforma | **Tienda propia en el hub** (`public/material/tienda-<marca>.html` + carpeta): fichas, carrito y cobro según `references/checkout.md`. |
| Ropa, deco, objetos de diseño: marca que quiere destacarse | **Tienda 3D del hub** (skill `tienda-3d`): perchero, looks, "Ver en tu casa". Puede convivir con su plataforma (el botón de compra lleva a su carrito). |
| Muchos productos (cientos), stock que cambia todos los días, varias sucursales | **Plataforma** (Tiendanube o Shopify, la que prefiera el cliente) y brixx arma la marca, la landing y las campañas. Una tienda propia con ese volumen se vuelve un sistema de gestión. |
| Vende por mayor | Cualquiera de las de arriba **+ `catalogo-cotizador`** (dentro de la tienda o aparte). |

La decisión va con el porqué en una línea, para que el socio la explique al cliente.

## 3. Armar

1. **Investigación.** Si no hay una de los últimos 60 días, correr `investigacion-mercado` (competencia, precios,
   cómo venden los referentes del rubro).
2. **Catálogo de productos.** Nombre, precio, precio anterior (solo si es real), variantes, descripción corta en el
   tono de la marca, foto principal y medida. Fotos reales siempre que haya; si no, de ejemplo y avisándolo.
3. **Fichas de producto.** Foto grande (galería si hay más), nombre, precio y cuotas, variantes, botón de compra
   fijo en el celular, envío y cambios en una línea, y 3–5 puntos de por qué conviene. Nada de texto largo.
4. **Landing adelante** (si suma: lanzamiento, producto estrella, campaña): con `landing-alta-conversion`, objetivo
   `venta`, y el botón de compra lleva a la ficha o al carrito.
5. **Cobro, carrito, envíos y cuotas**: según `references/checkout.md`.
6. **Medición**: píxel de Meta y GA4 con los eventos de `references/checkout.md`, y UTM en los links de las campañas.
7. **Tienda 3D** (si la marca la pide o es indumentaria / deco): con `tienda-3d`.

Diseño: mobile-first (la mayoría compra desde el celular), rápida (fotos WebP de ~1200 px, nada embebido pesado),
con la identidad de la marca del cliente.

## 4. Publicar y registrar

- **Tienda propia**: `public/material/tienda-<marca>.html` + `public/material/tienda-<marca>/` en el hub (Vercel la
  sirve en `https://brixx-hub.vercel.app/material/tienda-<marca>.html`), por PR como todo el hub.
- **Ficha en Demos web** con la URL relativa y `cliente` = el nombre de la carpeta (se vincula sola, no mueve de etapa).
- En la carpeta, la solución con su servicio del catálogo ("Tienda online" o "Catálogo digital con cotizador
  automático"); los precios salen del catálogo del hub.
- Antes de cerrar: `leer_cliente` para confirmar que no quedó nada repetido.

## 5. Verificar antes de entregar

- [ ] Se ve bien en 390 px y en 1440 px; el botón de compra siempre a mano en el celular.
- [ ] Cada botón de compra lleva al lugar correcto (link de pago, carrito de su plataforma o WhatsApp con el pedido armado).
- [ ] Con un link de pago de prueba: el monto, la moneda y las cuotas son las que dice la ficha.
- [ ] El píxel dispara los eventos (Meta Pixel Helper o el administrador de eventos).
- [ ] Nada inventado se presenta como real: precios, stock, opiniones y "últimas unidades" de ejemplo van marcados.

## Reglas

- **Nunca se cobra ni se publica nada en una cuenta del cliente sin su OK explícito.** Las credenciales las carga el
  cliente en su cuenta; brixx nunca pide contraseñas.
- Las claves de terceros (por ejemplo, un token de Mercado Pago) van solo como secrets de Supabase, nunca en el HTML,
  en el repo ni en el chat.
- Una tienda que funciona no se migra: se mejora lo que tiene adelante.
