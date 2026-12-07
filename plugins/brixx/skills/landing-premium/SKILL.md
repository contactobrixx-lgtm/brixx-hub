---
name: landing-premium
description: Usar cuando el usuario pide una landing premium o interactiva para un cliente de brixx ("armá la landing de @estudio", "landing para el emprendimiento de @desarrolladora", "landing real estate", "arquitecto", "inmobiliaria"), o quiere mejorarla con material de Drive o con los cambios que pidió el cliente.
---

# Landing premium (servicio de brixx)

brixx vende **landings interactivas premium** como herramienta de IA: Claude escribe el contenido en el idioma de los clientes del negocio y el hub (brixx-hub) la dibuja con un diseño de alta gama: portada con fotos o videos, secciones editoriales, mapa, reservas o visitas, y módulos por rubro. El cliente la revisa desde **su propio link** (deja notas y sube su material) y la landing se rehace sola.

Se hace con las herramientas del **conector del hub** (`buscar_cliente`, `cargar_intervencion`, `armar_landing`, `estado_landing`, `mejorar_landing`). Si no están, pedile al usuario que agregue el conector en Claude (en el hub: "Conectar con Claude", junto a la cuenta) y pará.

## Variantes (un solo servicio, una variante por rubro)

| Variante | Para | Qué suma |
|---|---|---|
| `arquitectura` | estudios, arquitectos, interioristas | obras del estudio (portfolio), la mirada y el proceso, primera reunión |
| `inmobiliaria` | desarrolladoras, inmobiliarias, real estate | unidades con disponibilidad, filtros, plano y plan de pago; avance de obra; mapa con el entorno; visitas al showroom u obra |
| `general` | cualquier otro negocio | mapa, reservas con pago de prueba, catálogo |

Si no se pasa, sale del rubro de la carpeta. Un arquitecto que vende las unidades de su propio proyecto va como `inmobiliaria`.

## Flujo

1. **Cliente.** `buscar_cliente` con el nombre, @usuario o web. Si no existe, `cargar_intervencion` con todo lo que se sabe (sin `prospecto_id`) y, cuando termine, tomá el id de la carpeta de `estado_intervencion`.
2. **Datos reales.** Juntá lo que el usuario sepa: nombre del proyecto, ubicación, unidades o tipologías (m², dormitorios, precio o "consultar", cuáles están vendidas), entrega, amenities, financiación, idioma de sus compradores. Lo que no se sepa lo inventa Claude creíble (la landing dice que es una demo).
3. **Material.** Pedí el link de una carpeta de **Google Drive** con renders, planos, fotos y videos, compartida como "Cualquier persona con el enlace". Hasta 12 archivos por vez; los videos de hasta 50 MB. Los planos se usan en la ficha de cada unidad.
4. **Armar.** `armar_landing` con `prospecto_id`, `que_mostrar` (1 a 3 oraciones: qué se vende), `plantilla`, `drive` e `indicaciones` (los datos reales del paso 2). Tarda 1 a 2 minutos.
5. **Revisar.** `estado_landing` hasta que diga "Lista". Pasale al usuario:
   - el **link público** (`/d/…`), para mostrarla;
   - el **link de revisión** (`/r/…`), para mandárselo al cliente: ahí, en su idioma, deja cambios, links de Drive y sube fotos o videos, y la landing se actualiza sola (hasta 8 pedidos por día).
6. **Mejorar.** Con lo que pida el usuario o el cliente: `mejorar_landing` con `pedido` y/o `drive`. Lo anterior queda guardado en el hub ("Volver a antes de esto" en el material de la demo).

## Reglas

- Nunca pongas datos de contacto reales del cliente en la landing ni prometas precios que el usuario no dio.
- Nada se cobra ni se guarda en las reservas ni en el plan de pago: es una demo comercial.
- Los videos 3D con IA (Runway) se piden desde el hub, foto por foto; necesitan la clave de Runway con saldo. Sin eso, la portada mueve las fotos con el efecto cine.
- Para el precio del servicio, usá el catálogo del hub (Propuestas → Servicios); no lo inventes.
