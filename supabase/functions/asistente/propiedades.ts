// Propiedades publicadas por las inmobiliarias de una zona ("buscame casas en venta en Yerba Buena").
// 1. Busca las inmobiliarias de la zona en el mapa (Google Maps u OpenStreetMap, como buscar_negocios).
// 2. Entra a la web propia de cada una (no a los portales: suelen bloquear la lectura automática y sus fotos traen
//    marca de agua) y saca algunos avisos: título, precio, link, dirección y fotos. Lee los datos estructurados
//    (JSON-LD de schema.org) y, si no hay, las etiquetas og: y las imágenes de la página.
// 3. Cada aviso queda como un lugar del mapa con `propiedad` (en jarvis_busquedas); desde su ficha el socio la suma
//    al pipeline (la carpeta es de la inmobiliaria) o arma una demo con esas fotos (agentes "demo_propiedad").
// Solo lee páginas públicas; no escribe a nadie. Una web que no deja leer sus avisos simplemente no aporta.

const AGENTE = 'Mozilla/5.0 (compatible; brixx-hub/1.0; +https://brixx-hub.vercel.app)'
/** Inmobiliarias que se leen por búsqueda y avisos por cada una */
export const MAX_INMOBILIARIAS = 8
const MAX_POR_INMOBILIARIA = 3
const MAX_FOTOS = 8
/** Tope por web (todas en paralelo) */
const TOPE_WEB_MS = 22_000

export interface Propiedad {
  titulo: string
  precio: string | null
  url: string
  fotos: string[]
  direccion: string | null
}

/** Solo sitios públicos: nada de direcciones internas */
export function urlSegura(u: string, base?: string): URL | null {
  try {
    const crudo = u.trim()
    const url = base ? new URL(crudo, base) : new URL(/^https?:\/\//i.test(crudo) ? crudo : `https://${crudo}`)
    if (!['http:', 'https:'].includes(url.protocol)) return null
    const host = url.hostname.toLowerCase()
    if (!host.includes('.') || host === 'localhost' || /^[\d.]+$/.test(host) || host.includes(':') || host.endsWith('.local') || host.endsWith('.internal')) return null
    url.hash = ''
    return url
  } catch {
    return null
  }
}

/** Webs que no son la página propia de la inmobiliaria */
export const esRedOPortal = (u: string) =>
  /(instagram|facebook|fb\.com|wa\.me|whatsapp|linktr\.ee|zonaprop|argenprop|mercadolibre|properati|google\.)/i.test(u)

const decodificar = (s: string) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))

const limpio = (s: string | null | undefined) => (s ? decodificar(s).replace(/\s+/g, ' ').trim() : '')

export async function bajar(url: string): Promise<{ html: string; url: string } | null> {
  try {
    const r = await fetch(url, {
      headers: { 'user-agent': AGENTE, accept: 'text/html,*/*;q=0.5', 'accept-language': 'es-AR,es;q=0.9' },
      redirect: 'follow',
      signal: AbortSignal.timeout(8000),
    })
    if (!r.ok || !/html/i.test(r.headers.get('content-type') ?? 'text/html')) return null
    return { html: (await r.text()).slice(0, 900_000), url: r.url || url }
  } catch {
    return null
  }
}

export function metas(html: string, nombre: string): string[] {
  const re = new RegExp(
    `<meta[^>]+(?:name|property|itemprop)=["']${nombre}["'][^>]*content=["']([^"']*)["']|<meta[^>]+content=["']([^"']*)["'][^>]*(?:name|property|itemprop)=["']${nombre}["']`,
    'gi',
  )
  return [...html.matchAll(re)].map((m) => limpio(m[1] ?? m[2])).filter(Boolean)
}

/** Lo que parece una foto de la propiedad (no un logo, un ícono ni un banner) */
function esFoto(u: string): boolean {
  if (/\.(svg|gif|ico)(\?|$)/i.test(u)) return false
  if (/(logo|icon|sprite|avatar|favicon|banner|whatsapp|placeholder|flag|bandera|marker|pin[-_.]|loading|spinner|social|footer|header|blank|pixel|1x1)/i.test(u)) return false
  return /\.(jpe?g|png|webp)(\?|$)/i.test(u) || /(image|img|foto|photo|picture|upload|media|static|cdn)/i.test(u)
}

export function fotosDe(html: string, base: string): string[] {
  const crudas = [
    ...metas(html, 'og:image'),
    ...metas(html, 'og:image:url'),
    ...[...html.matchAll(/<img[^>]+?(?:data-src|data-lazy|data-original|src)=["']([^"']+)["']/gi)].map((m) => m[1]),
    ...[...html.matchAll(/(?:srcset|data-srcset)=["']([^"'\s,]+)/gi)].map((m) => m[1]),
    ...[...html.matchAll(/https?:\/\/[^"'\s)]+?\.(?:jpe?g|webp|png)(?:\?[^"'\s)]*)?/gi)].map((m) => m[0]),
  ]
  // La misma foto en otro tamaño (…-300x200.jpg, ?w=…) cuenta una vez, y gana la versión sin achicar
  const achicada = /[-_]\d{2,4}x\d{2,4}(?=\.\w+)/
  const porClave = new Map<string, string>()
  for (const c of crudas) {
    const u = urlSegura(decodificar(c), base)?.toString()
    if (!u || !esFoto(u)) continue
    const clave = u.replace(achicada, '').replace(/\?.*$/, '')
    const previa = porClave.get(clave)
    if (!previa) {
      if (porClave.size >= MAX_FOTOS) continue
      porClave.set(clave, u)
    } else if (achicada.test(previa) && !achicada.test(u)) porClave.set(clave, u)
  }
  return [...porClave.values()]
}

const PRECIO = /(?:U\$S|U\$D|USD|US\$|u\$s|\$)\s?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?(?!\d)/i

function textoDe(html: string): string {
  return limpio(html.replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' '))
}

/** Avisos en los datos estructurados de la página (schema.org). Exportada para tests. */
export function deJsonLd(html: string, base: string): Propiedad[] {
  const salida: Propiedad[] = []
  const tipos = /(RealEstateListing|Residence|House|Apartment|SingleFamilyResidence|Accommodation|Product|Offer|Place)/i
  const visitar = (n: unknown) => {
    if (!n || typeof n !== 'object') return
    if (Array.isArray(n)) return n.forEach(visitar)
    const o = n as Record<string, unknown>
    if (Array.isArray(o['@graph'])) (o['@graph'] as unknown[]).forEach(visitar)
    if (Array.isArray(o.itemListElement)) (o.itemListElement as unknown[]).forEach((x) => visitar((x as Record<string, unknown>)?.item ?? x))
    const tipo = String(o['@type'] ?? '')
    if (!tipos.test(tipo)) return
    const titulo = limpio(String(o.name ?? ''))
    const imgs = ([] as unknown[]).concat(o.image ?? o.photo ?? []).map((x) => (typeof x === 'string' ? x : String((x as Record<string, unknown>)?.url ?? (x as Record<string, unknown>)?.contentUrl ?? '')))
    const fotos = imgs.map((u) => urlSegura(u, base)?.toString()).filter((u): u is string => !!u && esFoto(u)).slice(0, MAX_FOTOS)
    const oferta = ([] as unknown[]).concat(o.offers ?? [])[0] as Record<string, unknown> | undefined
    const precio = oferta?.price != null ? `${String(oferta.priceCurrency ?? '').replace('ARS', '$').replace('USD', 'USD ')}${Number(oferta.price).toLocaleString('es-AR')}`.trim() : null
    const dir = o.address as Record<string, unknown> | string | undefined
    const direccion = typeof dir === 'string' ? limpio(dir) : dir ? limpio([dir.streetAddress, dir.addressLocality].filter(Boolean).join(', ')) : ''
    const url = urlSegura(String(o.url ?? ''), base)?.toString() ?? base
    if (titulo && fotos.length) salida.push({ titulo, precio, url, fotos, direccion: direccion || null })
  }
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      visitar(JSON.parse(m[1].trim()))
    } catch {
      // JSON-LD roto: se sigue con lo demás
    }
  }
  return salida
}

/** Un aviso a partir de su página (si parece de una propiedad) */
export function deAviso(html: string, url: string): Propiedad | null {
  const ld = deJsonLd(html, url).find((p) => p.fotos.length >= 2)
  if (ld) return { ...ld, url: ld.url === url || !ld.url ? url : ld.url }
  const titulo = limpio(metas(html, 'og:title')[0] ?? html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1]?.replace(/<[^>]+>/g, ' ') ?? html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1])
  const fotos = fotosDe(html, url)
  if (!titulo || fotos.length < 2) return null
  const texto = textoDe(html).slice(0, 60_000)
  const precio = texto.match(PRECIO)?.[0]?.replace(/\s+/g, ' ') ?? (/consultar precio|precio a consultar/i.test(texto) ? 'Consultar precio' : null)
  const direccion = metas(html, 'og:street-address')[0] ?? metas(html, 'streetAddress')[0] ?? null
  return { titulo: titulo.slice(0, 140), precio, url, fotos, direccion }
}

const PATRON_AVISO = /(propiedad|propiedades|inmueble|ficha|detalle|venta|vende|alquiler|alquila|casa|departamento|depto|duplex|lote|terreno|local|oficina|property|properties|listing)/i
const NO_AVISO = /(contacto|contact|nosotros|about|blog|noticia|tasacion|tasaciones|servicio|login|registro|politica|privacidad|terminos|faq|wp-login|\.(jpe?g|png|webp|pdf|gif|svg)$)/i

/** Links de la página que parecen avisos (los que tienen un número, primero) o listados de avisos */
export function links(html: string, base: string): { avisos: string[]; listados: string[] } {
  const host = new URL(base).hostname.replace(/^www\./, '')
  const avisos = new Set<string>()
  const listados = new Set<string>()
  for (const m of html.matchAll(/<a[^>]+href=["']([^"'#]+)["']/gi)) {
    const u = urlSegura(decodificar(m[1]), base)
    if (!u || u.hostname.replace(/^www\./, '') !== host) continue
    const ruta = u.pathname + u.search
    if (ruta === '/' || NO_AVISO.test(ruta) || !PATRON_AVISO.test(ruta)) continue
    if (/\d{3,}/.test(ruta) || ruta.split('/').filter(Boolean).length >= 3) avisos.add(u.toString())
    else listados.add(u.toString())
  }
  return { avisos: [...avisos], listados: [...listados] }
}

/** Avisos de la web de una inmobiliaria (hasta 3). Nunca falla: si no puede leer, devuelve []. */
export async function avisosDeWeb(web: string, filtro?: (p: Propiedad) => boolean): Promise<Propiedad[]> {
  const inicio = urlSegura(web)
  if (!inicio || esRedOPortal(inicio.toString())) return []
  const trabajo = (async () => {
    const home = await bajar(inicio.toString())
    if (!home) return []
    // La portada a veces ya trae los avisos en sus datos estructurados
    let encontrados = deJsonLd(home.html, home.url).filter((p) => p.fotos.length >= 2 && p.url !== home.url)
    let { avisos, listados } = links(home.html, home.url)
    // Sin avisos a la vista: se entra al listado ("Propiedades", "Venta")
    if (avisos.length < 2 && listados.length) {
      const listado = await bajar(listados[0])
      if (listado) {
        encontrados = [...encontrados, ...deJsonLd(listado.html, listado.url).filter((p) => p.fotos.length >= 2 && p.url !== listado.url)]
        avisos = [...new Set([...avisos, ...links(listado.html, listado.url).avisos])]
      }
    }
    const yaVistos = new Set(encontrados.map((p) => p.url))
    const paginas = await Promise.all(avisos.filter((u) => !yaVistos.has(u)).slice(0, 6).map(bajar))
    for (const p of paginas) {
      const aviso = p && deAviso(p.html, p.url)
      if (aviso && !yaVistos.has(aviso.url)) {
        yaVistos.add(aviso.url)
        encontrados.push(aviso)
      }
    }
    const filtrados = filtro ? encontrados.filter(filtro) : encontrados
    return (filtrados.length ? filtrados : encontrados).slice(0, MAX_POR_INMOBILIARIA)
  })()
  return Promise.race([trabajo, new Promise<Propiedad[]>((r) => setTimeout(() => r([]), TOPE_WEB_MS))]).catch(() => [])
}

/** "casas", "departamentos"… → filtro por el título o el link del aviso (si no queda ninguno, no se filtra) */
export function filtroPropiedades(tipo?: string, operacion?: string): ((p: Propiedad) => boolean) | undefined {
  const t = (tipo ?? '').toLowerCase()
  const o = (operacion ?? '').toLowerCase()
  const reTipo = /casa|chalet/.test(t)
    ? /casa|chalet|duplex|dúplex/i
    : /depart|depto|monoamb/.test(t)
      ? /depart|depto|monoamb|duplex|dúplex|ph\b/i
      : /lote|terreno/.test(t)
        ? /lote|terreno/i
        : /local|oficina|comercial/.test(t)
          ? /local|oficina|comercial/i
          : null
  const reOp = /alquil/.test(o) ? /alquil|rent/i : /vent|compr/.test(o) ? /venta|vende|venden|sale/i : null
  if (!reTipo && !reOp) return undefined
  return (p) => {
    const txt = `${p.titulo} ${p.url}`
    return (!reTipo || reTipo.test(txt)) && (!reOp || reOp.test(txt) || !/alquil|venta|vende/i.test(txt))
  }
}
