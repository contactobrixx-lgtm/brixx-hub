# Cobro, carrito, envíos, cuotas y medición

Reglas únicas de brixx para cobrar en línea. Las usan `tienda-ecommerce`, `landing-alta-conversion` (productos
físicos y servicios; los infoproductos en Hotmart siguen sus reglas), `catalogo-cotizador` y `carta-digital`
(si el local quiere cobrar). Si algo cambia, se cambia acá y no en cada skill.

## Elegir cómo se cobra

| El cliente tiene… | Cómo se cobra | Qué hace brixx |
|---|---|---|
| Nada, vende por WhatsApp | **Pedido por WhatsApp**: el carrito arma el mensaje (productos, cantidades, total, entrega, nombre) con `wa.me/<número>?text=…` y el local cobra por transferencia o link | El carrito y el mensaje. Es lo que ya hacen la Tienda 3D, las cartas y el catálogo. |
| Cuenta de Mercado Pago | **Links de pago** de Mercado Pago (los crea el cliente en su cuenta, uno por producto o por combo) | Cada botón "Comprar" lleva a su link. Muestra cuotas y medios de pago de Mercado Pago. |
| Mercado Pago y quiere carrito con total variable | **Checkout Pro** con una preferencia creada en el servidor | **Todavía no existe en el hub**: necesita una Edge Function con el token del cliente como secret de Supabase (nunca en el HTML). Mientras tanto: carrito → WhatsApp, o links por producto. |
| Tiendanube | Los botones llevan a la **ficha del producto en su tienda** (o a su carrito) | Landing, Tienda 3D o campañas adelante; el cobro, los envíos y el stock los maneja Tiendanube. |
| Shopify | Botones a la ficha o al **link de carrito** (`/cart/<id de variante>:<cantidad>`), o el Buy Button de Shopify | Igual que Tiendanube. |

Orden de preferencia: lo que el cliente ya usa > Mercado Pago > WhatsApp. No se suma una plataforma con abono si el
cliente no la necesita (una tienda chica no paga Tiendanube o Shopify solo para cobrar).

## Carrito (tienda propia)

- Se guarda en el navegador (`localStorage`) para que no se pierda al cerrar.
- Barra flotante con cantidad y total; hoja "Tu pedido" con cantidades, variantes, entrega y datos.
- Con links de pago por producto no hay carrito de varios productos pagado junto: o un link por combo, o el carrito
  termina en WhatsApp con el total.

## Envíos

- **Retiro** en el local (dirección y horario) y/o **envío**: costo fijo por zona, gratis desde un monto, o "a
  coordinar" por WhatsApp. Con Tiendanube o Shopify, los envíos son los de la plataforma.
- Siempre visible en la ficha y en el carrito en una línea ("Envío gratis desde $X · Retiro en Yerba Buena").

## Cuotas

- Solo las que el cliente ofrece de verdad ("3 cuotas sin interés" si las absorbe él; si no, "hasta 6 cuotas con
  Mercado Pago"). Nunca prometer cuotas sin interés que no existen.

## Medición de las ventas

- **Píxel de Meta**: `PageView`, `ViewContent` (ficha), `AddToCart`, `InitiateCheckout` (al tocar pagar o enviar el
  pedido) y `Purchase` (solo donde se confirma el pago: la página de gracias de la plataforma o la vuelta de Mercado
  Pago). Con WhatsApp, el último evento es `Lead` o `Contact` al mandar el pedido: la venta se confirma a mano.
- **GA4** con los mismos pasos (`view_item`, `add_to_cart`, `begin_checkout`, `purchase`).
- Las **UTM** y el `fbclid` con que llega la persona se pasan al link de compra para saber de qué anuncio vino cada venta.
- Valor y moneda en cada evento (`value`, `currency` ISO: `ARS`, `USD`).
