---
name: catalogo-cotizador
description: Arma el catálogo digital con cotizador automático para un comercio que vende muchos productos físicos por mayor (técnicos, revendedores, comercios): precios por cantidad, conmutador consumidor final / mayorista, buscador y categorías, pedido en PDF por WhatsApp y panel del dueño para cambiar precios y stock. Es una herramienta aparte: se entrega sola o se suma a una tienda ecommerce cuando el cliente vende por mayor. Usar para "catálogo mayorista", "lista de precios digital", "cotizador", "precios por cantidad", "catálogo para @marca" o para corregir el de Nueve Accesorios.
---

# Catálogo digital con cotizador automático

Para comercios con **muchos productos** que venden **por mayor** (y a veces también al consumidor final). No toda
tienda lo necesita: se suma a `tienda-ecommerce` solo si el cliente vende por mayor, o se entrega solo (el caso de
Nueve Accesorios). Servicio del catálogo del hub: **"Catálogo digital con cotizador automático"** (con demo web).

| Pieza | Dónde vive |
|---|---|
| El catálogo, los precios por cantidad y el panel del dueño | **Acá** |
| Cobro en línea, envíos y medición (si el cliente quiere cobrar y no solo cotizar) | Skill **`tienda-ecommerce`** (`references/checkout.md`) |
| La tienda minorista con carrito (si también la quiere) | Skill **`tienda-ecommerce`**: el catálogo va dentro como modo mayorista o aparte |
| Productos en 3D | Skill **`tienda-3d`** (rara vez suma acá) |

## 1. Identificar

1. **Cliente** con el conector del hub (`buscar_cliente`, `leer_cliente`); una sola carpeta por cliente.
2. **Lista de precios**: de dónde sale (Excel, PDF, su sistema), cuántos productos, categorías, códigos, si tiene
   fotos y stock. Sin la lista real, productos y precios **de ejemplo marcados** (como en la demo de Nueve).
3. **A quién le vende**: solo mayorista, o mayorista y consumidor final (con recargo sobre la lista).
4. **Escalas**: cuánto baja el precio por cantidad del mismo producto (por ejemplo 10 u. −3 %, 25 u. −5 %, 50 u. −8 %).
5. **Cómo cierra la venta**: pedido por WhatsApp con el PDF (lo normal) o cobro en línea (`tienda-ecommerce`).

## 2. Armar

La base es **`public/material/catalogo-nueve.html`** (copia del catálogo mayorista de Nova, un solo archivo):

1. Copiar a `public/material/catalogo-<marca>.html` (fotos en `public/material/catalogo-<marca>/`).
2. **Marca**: `--marca` en `:root` y el logo.
3. **`CONFIG`**: `margen` (% sobre la lista), `recargoMinorista` (% para consumidor final), `redondeo`, `escalas`
   (solo para mayoristas), `notaMinorista`, `notaMayorista` y `pie` (aclarar que el total es estimado y se confirma).
4. **`RAW`**: los productos (`c` código, `n` nombre, `g` categoría, `p` precio mayorista, `o` precio anterior solo si
   es real, `f` foto). Sin foto, el ícono de la categoría (`ICONO`).
5. **Panel del dueño**: cambia precios, margen, escalas, stock y oculta productos. En la demo usa una base de mentira
   en el navegador ("Probar como dueño (demo)"); en producción, una base real (por ejemplo Supabase con RLS) que el
   dueño edita con su usuario.
6. **Pedido**: el carrito arma el PDF y el mensaje de WhatsApp al número del comercio. Nunca se manda nada solo.

Después se puede transformar en tienda online (`tienda-ecommerce`) sin rehacer los productos.

## 3. Publicar y registrar

- Por PR en el hub; ficha en Demos web con la URL relativa y `cliente` = el nombre de la carpeta.
- Una demo armada con `contenido.pagina` = `/material/catalogo-<marca>.html` abre esa página desde `/d/:token`
  (así la demo de la solución en la carpeta lleva al catálogo).
- En la carpeta, la solución con el servicio "Catálogo digital con cotizador automático"; los servicios que se
  alimentan (por ejemplo el CRM de quienes cotizaron) van en la misma etapa, después del catálogo.

## 4. Verificar antes de entregar

- [ ] El cambio consumidor final ↔ mayorista recalcula todos los precios; las escalas solo en mayorista.
- [ ] Buscador y categorías encuentran por nombre y código; se ve bien en 390 px y en 1440 px.
- [ ] El PDF y el mensaje de WhatsApp tienen productos, cantidades, precios por escala y total.
- [ ] Lo de ejemplo (productos, precios, colores provisorios) está marcado como tal.
