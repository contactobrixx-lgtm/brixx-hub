// Productos de la web actual de una marca (para personalizar una plantilla 3D): nombre, precio, foto, descripción,
// categoría y link de cada producto que se pueda leer. Prueba, en orden:
//   1. Shopify: /products.json (público en casi todas las tiendas).
//   2. WooCommerce: la Store API /wp-json/wc/store/v1/products.
//   3. Cualquier otra (Tiendanube, Empretienda, a medida): la portada y las páginas de listado ("productos", "tienda",
//      "shop", "catalogo"), los datos estructurados (JSON-LD Product / ItemList) y las páginas de producto que enlazan,
//      con su JSON-LD o sus metas og:/product:.
// Nunca inventa: lo que no se puede leer no aparece. Solo sitios públicos (urlSegura).
import { decodificar, meta, urlSegura } from '../grabaciones/intervencion.ts'

export interface ProductoWeb {
  nombre: string
  precio: number | null
  moneda: string | null
  imagen: string | null
  descripcion: string
  categoria: string | null
  url: string | null
}

export interface ResultadoWeb {
  productos: ProductoWeb[]
  plataforma: 'shopify' | 'woocommerce' | 'web' | null
  /** Título y texto de la portada, para que Claude entienda la marca */
  texto: string
  avisos: string[]
}

const CABECERAS = { 'user-agent': 'Mozilla/5.0 (compatible; brixx-hub/1.0)', accept: 'text/html,application/json,*/*;q=0.5' }

async function pedir(url: string, ms = 9000): Promise<Response | null> {
  try {
    const r = await fetch(url, { headers: CABECERAS, redirect: 'follow', signal: AbortSignal.timeout(ms) })
    return r.ok ? r : null
  } catch {
    return null
  }
}

const limpiarHtml = (s: string) =>
  decodificar(
    String(s ?? '')
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim()

/** "189.999,00", "189999.00", "$ 189.999", 189999 → 189999 */
export function precioDe(x: unknown): number | null {
  if (typeof x === 'number') return Number.isFinite(x) && x > 0 ? Math.round(x) : null
  let s = String(x ?? '').replace(/[^\d.,]/g, '')
  if (!s) return null
  const coma = s.lastIndexOf(',')
  const punto = s.lastIndexOf('.')
  if (coma > -1 && punto > -1) s = coma > punto ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  else if (coma > -1) s = /,\d{1,2}$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, '')
  else if (punto > -1 && /\.\d{3}(\.|$)/.test(s) && !/\.\d{1,2}$/.test(s)) s = s.replace(/\./g, '')
  const n = Number(s)
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null
}

const absoluta = (u: unknown, base: string) => {
  try {
    const s = Array.isArray(u) ? u[0] : typeof u === 'object' && u ? ((u as Record<string, unknown>).url ?? (u as Record<string, unknown>)['@id']) : u
    return s ? new URL(String(s), base).toString() : null
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------------------------------------------
// 1. Shopify y 2. WooCommerce
// ---------------------------------------------------------------------------------------------------------------

async function shopify(origen: string, max: number): Promise<ProductoWeb[]> {
  const r = await pedir(`${origen}/products.json?limit=250`)
  if (!r || !(r.headers.get('content-type') ?? '').includes('json')) return []
  const d = (await r.json().catch(() => null)) as { products?: Record<string, unknown>[] } | null
  return (d?.products ?? []).slice(0, max).map((p) => {
    const variantes = (p.variants ?? []) as Record<string, unknown>[]
    const imagenes = (p.images ?? []) as Record<string, unknown>[]
    return {
      nombre: String(p.title ?? '').trim(),
      precio: precioDe(variantes[0]?.price),
      moneda: null,
      imagen: imagenes[0]?.src ? String(imagenes[0].src) : null,
      descripcion: limpiarHtml(String(p.body_html ?? '')).slice(0, 400),
      categoria: String(p.product_type ?? '').trim() || null,
      url: p.handle ? `${origen}/products/${p.handle}` : null,
    }
  })
}

async function woocommerce(origen: string, max: number): Promise<ProductoWeb[]> {
  const r = await pedir(`${origen}/wp-json/wc/store/v1/products?per_page=${Math.min(100, max)}`)
  if (!r || !(r.headers.get('content-type') ?? '').includes('json')) return []
  const d = (await r.json().catch(() => null)) as Record<string, unknown>[] | null
  if (!Array.isArray(d)) return []
  return d.slice(0, max).map((p) => {
    const precios = (p.prices ?? {}) as Record<string, unknown>
    const menor = Number(precios.currency_minor_unit ?? 0)
    const crudo = Number(precios.price ?? 0)
    const imagenes = (p.images ?? []) as Record<string, unknown>[]
    const categorias = (p.categories ?? []) as Record<string, unknown>[]
    return {
      nombre: limpiarHtml(String(p.name ?? '')),
      precio: crudo > 0 ? Math.round(crudo / 10 ** menor) : null,
      moneda: precios.currency_code ? String(precios.currency_code) : null,
      imagen: imagenes[0]?.src ? String(imagenes[0].src) : null,
      descripcion: limpiarHtml(String(p.short_description || p.description || '')).slice(0, 400),
      categoria: categorias[0]?.name ? limpiarHtml(String(categorias[0].name)) : null,
      url: p.permalink ? String(p.permalink) : null,
    }
  })
}

// ---------------------------------------------------------------------------------------------------------------
// 3. Cualquier web: JSON-LD, metas y links de producto
// ---------------------------------------------------------------------------------------------------------------

/** Todos los objetos JSON-LD de la página (aplanando @graph y listas) */
function jsonLd(html: string): Record<string, unknown>[] {
  const salida: Record<string, unknown>[] = []
  const recorrer = (x: unknown) => {
    if (Array.isArray(x)) return x.forEach(recorrer)
    if (!x || typeof x !== 'object') return
    const o = x as Record<string, unknown>
    salida.push(o)
    if (o['@graph']) recorrer(o['@graph'])
    if (o.itemListElement) recorrer(o.itemListElement)
    if (o.item && typeof o.item === 'object') recorrer(o.item)
  }
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      recorrer(JSON.parse(m[1].trim()))
    } catch {
      /* JSON-LD roto: se ignora */
    }
  }
  return salida
}

const esTipo = (o: Record<string, unknown>, t: string) => [o['@type']].flat().some((x) => String(x).toLowerCase() === t.toLowerCase())

function deJsonLd(o: Record<string, unknown>, base: string): ProductoWeb | null {
  if (!esTipo(o, 'Product')) return null
  const nombre = limpiarHtml(String(o.name ?? ''))
  if (!nombre) return null
  const ofertas = [o.offers].flat().filter(Boolean) as Record<string, unknown>[]
  const oferta = ofertas[0] ?? {}
  const precio = precioDe(oferta.price ?? oferta.lowPrice ?? (oferta.priceSpecification as Record<string, unknown> | undefined)?.price)
  const cat = o.category
  return {
    nombre,
    precio,
    moneda: oferta.priceCurrency ? String(oferta.priceCurrency) : null,
    imagen: absoluta(o.image, base),
    descripcion: limpiarHtml(String(o.description ?? '')).slice(0, 400),
    categoria: typeof cat === 'string' ? cat.split(/[>/]/).pop()!.trim() || null : null,
    url: absoluta(o.url ?? oferta.url, base) ?? null,
  }
}

/** Una página de producto: JSON-LD o, si no tiene, sus metas og: y product: */
function dePagina(html: string, url: string): ProductoWeb | null {
  for (const o of jsonLd(html)) {
    const p = deJsonLd(o, url)
    if (p) return { ...p, url: p.url ?? url }
  }
  const tipo = meta(html, 'og:type') ?? ''
  const precio = precioDe(meta(html, 'product:price:amount') ?? meta(html, 'og:price:amount'))
  if (!/product/i.test(tipo) && precio == null) return null
  const nombre = (meta(html, 'og:title') ?? '').replace(/\s*[|–-]\s*[^|–-]+$/, '').trim()
  if (!nombre) return null
  return {
    nombre,
    precio,
    moneda: meta(html, 'product:price:currency') ?? meta(html, 'og:price:currency'),
    imagen: absoluta(meta(html, 'og:image'), url),
    descripcion: (meta(html, 'og:description') ?? '').slice(0, 400),
    categoria: null,
    url,
  }
}

const PATRON_PRODUCTO = /\/(productos?|products?|producto-|p|item|articulo|tienda\/[^/]+)\/[^/?#]+\/?$/i
const LISTADOS = ['/productos', '/productos/', '/tienda', '/shop', '/catalogo', '/collections/all', '/products']

/** Links a páginas de producto del mismo sitio */
function linksProducto(html: string, base: string, host: string): string[] {
  const salida = new Set<string>()
  for (const m of html.matchAll(/href=["']([^"'#]+)["']/gi)) {
    const u = absoluta(decodificar(m[1]), base)
    if (!u) continue
    const url = new URL(u)
    if (url.hostname.replace(/^www\./, '') !== host) continue
    url.search = ''
    if (PATRON_PRODUCTO.test(url.pathname)) salida.add(url.toString())
  }
  return [...salida]
}

async function enParalelo<T, R>(items: T[], cuantos: number, f: (x: T) => Promise<R>): Promise<R[]> {
  const salida: R[] = []
  let i = 0
  await Promise.all(
    Array.from({ length: Math.min(cuantos, items.length) }, async () => {
      while (i < items.length) {
        const x = items[i++]
        salida.push(await f(x))
      }
    }),
  )
  return salida
}

async function cualquierWeb(inicio: URL, portada: string, max: number, hasta: number): Promise<ProductoWeb[]> {
  const host = inicio.hostname.replace(/^www\./, '')
  const productos: ProductoWeb[] = []
  // Productos que ya vienen en la portada (ItemList con Product adentro)
  for (const o of jsonLd(portada)) {
    const p = deJsonLd(o, inicio.toString())
    if (p) productos.push(p)
  }
  // Links de producto de la portada y de las páginas de listado
  const links = new Set(linksProducto(portada, inicio.toString(), host))
  if (links.size < max) {
    const listados = await Promise.all(LISTADOS.map((l) => pedir(new URL(l, inicio).toString(), 7000)))
    for (const r of listados) {
      if (!r) continue
      const html = (await r.text()).slice(0, 800_000)
      for (const o of jsonLd(html)) {
        const p = deJsonLd(o, r.url)
        if (p) productos.push(p)
      }
      linksProducto(html, r.url, host).forEach((l) => links.add(l))
    }
  }
  const yaEstan = new Set(productos.map((p) => p.url))
  const pendientes = [...links].filter((l) => !yaEstan.has(l)).slice(0, Math.max(0, max - productos.length) + 10)
  const leidos = await enParalelo(pendientes, 6, async (l) => {
    if (Date.now() > hasta) return null
    const r = await pedir(l, 8000)
    if (!r) return null
    return dePagina((await r.text()).slice(0, 800_000), r.url)
  })
  return [...productos, ...leidos.filter((p): p is ProductoWeb => !!p)]
}

/** Los productos de la web de la marca (hasta `max`), sin repetir por nombre */
export async function productosDeWeb(web: string, max = 60, tiempoMs = 45_000): Promise<ResultadoWeb> {
  const hasta = Date.now() + tiempoMs
  const inicio = urlSegura(web)
  if (!inicio) return { productos: [], plataforma: null, texto: '', avisos: ['El link de la web no es válido.'] }
  const r = await pedir(inicio.toString(), 10_000)
  if (!r) return { productos: [], plataforma: null, texto: '', avisos: [`No pude abrir ${inicio.hostname}.`] }
  const portada = (await r.text()).slice(0, 800_000)
  const final = new URL(r.url)
  const origen = final.origin
  const titulo = limpiarHtml(portada.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '')
  const texto = [
    titulo && `Título: ${titulo}`,
    (meta(portada, 'og:description') ?? meta(portada, 'description')) && `Descripción: ${meta(portada, 'og:description') ?? meta(portada, 'description')}`,
    `Texto: ${limpiarHtml(portada).slice(0, 2000)}`,
  ]
    .filter(Boolean)
    .join('\n')

  let plataforma: ResultadoWeb['plataforma'] = null
  let productos: ProductoWeb[] = []
  if (/cdn\.shopify|Shopify\.theme|shopify/i.test(portada)) {
    productos = await shopify(origen, max)
    if (productos.length) plataforma = 'shopify'
  }
  if (!productos.length && /wp-content|woocommerce/i.test(portada)) {
    productos = await woocommerce(origen, max)
    if (productos.length) plataforma = 'woocommerce'
  }
  if (!productos.length) {
    productos = await cualquierWeb(final, portada, max, hasta)
    if (productos.length) plataforma = 'web'
  }

  // Sin repetir (por nombre) y con nombre
  const vistos = new Set<string>()
  const unicos = productos.filter((p) => {
    const k = p.nombre.toLowerCase().replace(/\s+/g, ' ').trim()
    if (!k || vistos.has(k)) return false
    vistos.add(k)
    return true
  })
  const avisos = unicos.length ? [] : [`No encontré productos que se puedan leer en ${final.hostname}.`]
  return { productos: unicos.slice(0, max), plataforma, texto, avisos }
}
