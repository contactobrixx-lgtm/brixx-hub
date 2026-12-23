import { useCallback, useEffect, useRef, useState } from 'react'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import type { Carta, CartaPublica, DisenoTienda, EscenaCampana, LookTienda, MonedaCarta, PlatoCarta, TipoCarta } from '../../types/db'

/** URL pública de un archivo de la carta (bucket público "cartas") */
/** URL pública de un archivo de la carta: del bucket o, si la ruta empieza con "/", del sitio (material cargado a mano) */
export const urlCartas = (path: string) => (path.startsWith('/') ? path : supabase.storage.from('cartas').getPublicUrl(path).data.publicUrl)

/** Link público de la carta (se abre sin iniciar sesión: QR de la mesa, Instagram) */
export const linkCarta = (c: Pick<Carta, 'token_publico'>) => `/c/${c.token_publico}`

/** Una carta que sigue "armando" después de 6 minutos se cortó */
/** Lo que manda el formulario: una plantilla por rubro o una carta personalizada para una marca */
export interface NuevaCarta {
  nombre: string
  tipo: TipoCarta
  diseno: DisenoTienda
  es_plantilla: boolean
  rubro: string
  plantilla_id: string | null
  pedido: string
  prospecto_id: string | null
  /** Personalizada (0099): Instagram y web actual de la marca */
  instagram?: string
  web?: string
  moneda: MonedaCarta
  whatsapp: string
  fotos: boolean
}

/** La lista de una plantilla como texto para el pedido de la personalizada (uno por línea, como en el formulario) */
export const pedidoDePlantilla = (c: Carta) =>
  c.platos
    .map((p) =>
      [p.nombre, p.precio ? String(p.precio) : '', c.tipo === 'tienda' && p.medida ? `${p.medida} cm` : (p.descripcion ?? '')].filter(Boolean).join(' — '),
    )
    .join('\n')

export const cartaColgada = (c: Carta) => c.estado === 'armando' && Date.now() - new Date(c.updated_at).getTime() > 6 * 60_000

export const MONEDAS: MonedaCarta[] = ['ARS', 'USD', 'EUR']

/** Las palabras de una carta de bar o de una tienda (e-commerce) */
export function palabras(tipo: TipoCarta | null | undefined) {
  return tipo === 'tienda'
    ? {
        tipoArticulo: 'la tienda',
        uno: 'producto',
        varios: 'productos',
        Uno: 'Producto',
        carta: 'tienda',
        Carta: 'Tienda',
        Cartas: 'Tienda 3D',
        lugar: 'la tienda',
        verAR: 'Ver en tu casa',
        donde: 'en tu casa',
        pedir: 'Comprar por WhatsApp',
        quiero: 'Quiero comprar',
      }
    : {
        tipoArticulo: 'la carta',
        uno: 'plato',
        varios: 'platos',
        Uno: 'Plato',
        carta: 'carta',
        Carta: 'Carta',
        Cartas: 'Carta 3D',
        lugar: 'el bar o restaurante',
        verAR: 'Ver en tu mesa',
        donde: 'en tu mesa',
        pedir: 'Pedir por WhatsApp',
        quiero: 'Quiero pedir',
      }
}

/** Link público de un producto o plato: abre la carta con él abierto (para el QR al lado del producto) */
export const linkPlato = (c: Pick<Carta, 'token_publico'>, platoId: string) => `/c/${c.token_publico}?p=${platoId}`

export function precioCarta(precio: number | null, moneda: MonedaCarta) {
  if (precio == null) return ''
  const n = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(precio)
  return moneda === 'ARS' ? `$ ${n}` : `${moneda} ${n}`
}

export interface ProveedoresCarta {
  fotos: string[]
  videos: string[]
  modelos: string[]
  /** Sacar el fondo de las fotos (Gemini u OpenAI) */
  recorte?: boolean
}

async function agentes<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('agentes', { body })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const cuerpo = await error.context.json().catch(() => null)
      throw new Error(cuerpo?.error ?? `La función respondió ${error.context.status}.`)
    }
    throw new Error(error.message)
  }
  return data as T
}

const limpiar = (c: Carta): Carta => ({
  ...c,
  platos: c.platos ?? [],
  paleta: c.paleta ?? [],
  campana: c.campana ?? [],
  looks: c.looks ?? [],
  diseno: c.diseno ?? 'running',
})

/** Todas las cartas (lista de /cartas) */
export function useCartas() {
  const [cartas, setCartas] = useState<Carta[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const recargar = useCallback(async () => {
    const { data, error } = await supabase.from('cartas').select('*').order('created_at', { ascending: false })
    if (error) setError(error.message)
    else {
      setCartas((data as Carta[]).map(limpiar))
      setError(null)
    }
    setCargando(false)
  }, [])

  useEffect(() => {
    recargar()
  }, [recargar])

  const armando = cartas.some((c) => c.estado === 'armando' && !cartaColgada(c))
  useEffect(() => {
    if (!armando) return
    const t = setInterval(recargar, 4000)
    return () => clearInterval(t)
  }, [armando, recargar])

  /** Claude escribe la carta y larga las fotos de los platos (tarda alrededor de un minuto) */
  const crear = async (o: NuevaCarta) => {
    const r = await agentes<{ id: string }>({ accion: 'armar_carta', ...o })
    await recargar()
    return r.id
  }

  const eliminar = async (c: Carta) => {
    const paths = [
      ...c.platos.flatMap((p) => [p.foto?.path, p.video?.path, p.modelo?.path, p.modelo?.path_ios]),
      ...c.campana.flatMap((e) => [e.ancha?.path, e.alta?.path]),
      ...c.looks.map((l) => l.foto),
    ].filter((x): x is string => !!x && !x.startsWith('/'))
    // Los archivos que también usa otra carta (una plantilla y su copia personalizada) no se borran
    const otras = JSON.stringify(cartas.filter((x) => x.id !== c.id).map((x) => [x.platos, x.campana, x.looks]))
    const propios = paths.filter((x) => !otras.includes(x))
    if (propios.length) await supabase.storage.from('cartas').remove(propios)
    const { error } = await supabase.from('cartas').delete().eq('id', c.id)
    if (error) throw new Error(error.message)
    await recargar()
  }

  return { cartas, cargando, error, recargar, crear, eliminar }
}

const enCamino = (p: PlatoCarta) => [p.foto, p.video, p.modelo].some((x) => x?.estado === 'generando') || p.recorte === 'pendiente' || p.recorte === 'procesando'
export const campanaEnCamino = (e: EscenaCampana) => [e.ancha, e.alta].some((x) => x?.estado === 'generando')

/** Una carta con sus platos; mientras algo está en camino, le pregunta a la función cada 6 s (ella guarda lo listo) */
export function useCarta(id: string | undefined) {
  const [carta, setCarta] = useState<Carta | null>(null)
  const [cargando, setCargando] = useState(true)
  const [proveedores, setProveedores] = useState<ProveedoresCarta | null>(null)

  const recargar = useCallback(async () => {
    if (!id) return
    const { data } = await supabase.from('cartas').select('*').eq('id', id).maybeSingle()
    setCarta(data ? limpiar(data as Carta) : null)
    setCargando(false)
  }, [id])

  useEffect(() => {
    recargar()
    agentes<{ proveedores: ProveedoresCarta }>({ accion: 'proveedores_carta' })
      .then((r) => setProveedores(r.proveedores))
      .catch(() => setProveedores({ fotos: [], videos: [], modelos: [] }))
  }, [recargar])

  // Fotos en cola para sacarles el fondo y nadie trabajando (recién personalizada, o se cortó): se larga una vez por visita
  // Fotos para sacarles el fondo y nadie trabajando: las que quedaron en cola (o se cortaron) y, en las tiendas, las
  // de su web que nunca se procesaron (tiendas armadas antes de la 0101). Se larga una vez por visita.
  const lanzado = useRef(false)
  useEffect(() => {
    if (!carta || !proveedores || lanzado.current || carta.estado !== 'lista') return
    const ahora = Date.now()
    const vieja = (p: PlatoCarta) => ahora - new Date(p.recorte_desde ?? 0).getTime() > 4 * 60_000
    if (carta.platos.some((p) => p.recorte === 'procesando' && !vieja(p))) return
    const ids = carta.platos
      .filter(
        (p) =>
          p.recorte === 'pendiente' ||
          (p.recorte === 'procesando' && vieja(p)) ||
          (carta.tipo === 'tienda' && !p.recorte && p.origen === 'web' && p.foto?.estado === 'listo' && !!p.foto.real),
      )
      .map((p) => p.id)
    if (ids.length && proveedores.recorte) {
      lanzado.current = true
      agentes({ accion: 'fondos_carta', id: carta.id, ids })
        .then(() => setTimeout(recargar, 1200))
        .catch(() => null)
    }
  }, [carta, proveedores, recargar])

  // Las prendas de una tienda se ven en 3D en el perchero: las que todavía no tienen modelo (y ya tienen su foto sin fondo)
  // se le piden a Meshy o Tripo en alta, solas, una vez por visita. Las que fallaron no se reintentan solas (cuestan crédito).
  const modelosLanzados = useRef(false)
  useEffect(() => {
    if (!carta || !proveedores || modelosLanzados.current || carta.estado !== 'lista' || carta.tipo !== 'tienda') return
    if (!proveedores.modelos.length) return
    const faltan = carta.platos.some(
      (p) => p.foto?.estado === 'listo' && !p.modelo && p.recorte !== 'pendiente' && p.recorte !== 'procesando',
    )
    if (!faltan) return
    modelosLanzados.current = true
    agentes({ accion: 'modelos_carta', id: carta.id })
      .then(() => recargar())
      .catch(() => null)
  }, [carta, proveedores, recargar])

  const armando = carta?.estado === 'armando' && !cartaColgada(carta)
  const generando = !!carta?.platos.some(enCamino) || !!carta?.campana.some(campanaEnCamino)
  useEffect(() => {
    if (!armando && !generando) return
    const t = setInterval(
      async () => {
        if (generando && id) await agentes({ accion: 'carta_estado', id }).catch(() => null)
        recargar()
      },
      armando ? 4000 : 6000,
    )
    return () => clearInterval(t)
  }, [armando, generando, id, recargar])

  const conPlatos = (platos: PlatoCarta[]) => setCarta((c) => (c ? { ...c, platos } : c))

  const accion = async (accion: string, platoId: string, extra: Record<string, unknown> = {}) => {
    const r = await agentes<{ platos: PlatoCarta[]; avisos?: string[] }>({ accion, id, plato_id: platoId, ...extra })
    if (r.platos) conPlatos(r.platos)
    return r.avisos ?? []
  }

  return {
    carta,
    cargando,
    proveedores,
    recargar,
    foto: (platoId: string, indicacion?: string) => accion('foto_plato', platoId, indicacion ? { indicacion } : {}),
    video: (platoId: string) => accion('video_plato', platoId),
    modelo: (platoId: string) => accion('modelo_plato', platoId),
    /** Sube una foto propia del plato (por ejemplo, la que hizo ChatGPT o la que sacó el bar) */
    subirFoto: async (platoId: string, archivo: File) => {
      const imagen = await aJpeg(archivo)
      const path = `${id}/real-${platoId}-${Date.now().toString(36)}.jpg`
      const { error } = await supabase.storage.from('cartas').upload(path, imagen, { contentType: 'image/jpeg' })
      if (error) throw new Error(error.message)
      await accion('foto_real_plato', platoId, { path })
    },
    /** Sube una foto de campaña propia (por ejemplo, hecha con ChatGPT) para la compu (ancha) o el celular (alta) */
    subirCampana: async (clave: string, formato: 'ancha' | 'alta', archivo: File) => {
      const imagen = await aJpeg(archivo, 2400)
      const path = `${id}/real-campana-${formato}-${Date.now().toString(36)}.jpg`
      const { error } = await supabase.storage.from('cartas').upload(path, imagen, { contentType: 'image/jpeg' })
      if (error) throw new Error(error.message)
      const r = await agentes<{ campana: EscenaCampana[] }>({ accion: 'foto_real_campana', id, clave, formato, path })
      if (r.campana) setCarta((c) => (c ? { ...c, campana: r.campana } : c))
    },
    /** Sube un modelo 3D propio (.glb y, si viene, .usdz para el iPhone), por ejemplo el que se bajó de Meshy */
    subirModelo: async (platoId: string, archivos: File[]) => {
      const glb = archivos.find((f) => /\.glb$/i.test(f.name))
      const usdz = archivos.find((f) => /\.usdz$/i.test(f.name))
      if (!glb) throw new Error('Elegí el archivo .glb (y, si lo tenés, también el .usdz para el iPhone).')
      const marca = Date.now().toString(36)
      const subir = async (f: File, ext: 'glb' | 'usdz') => {
        if (f.size > 50 * 1024 * 1024) throw new Error(`El .${ext} pesa más de 50 MB.`)
        // Storage toma el tipo del archivo, no la opción contentType: se re-etiqueta el Blob
        const tipo = ext === 'glb' ? 'model/gltf-binary' : 'model/vnd.usdz+zip'
        const path = `${id}/real-${platoId}-${marca}.${ext}`
        const { error } = await supabase.storage.from('cartas').upload(path, new Blob([f], { type: tipo }), { contentType: tipo })
        if (error) throw new Error(error.message)
        return path
      }
      const path = await subir(glb, 'glb')
      const path_ios = usdz ? await subir(usdz, 'usdz') : null
      await accion('modelo_real_plato', platoId, { path, path_ios })
    },
    /** Fotos de campaña de la tienda: todas o una escena (`clave`), con un pedido opcional ("de noche", "en la ciudad") */
    campana: async (clave?: string, pedido?: string) => {
      await agentes({ accion: 'campana_carta', id, clave, pedido })
      // La función deja las escenas "generando" enseguida; se relee para que empiece a consultar
      setTimeout(recargar, 1500)
    },
    editarPlatos: async (platos: Partial<PlatoCarta>[]) => {
      const r = await agentes<{ platos: PlatoCarta[] }>({ accion: 'editar_platos', id, platos })
      conPlatos(r.platos)
    },
    /** Sube la foto de un look (cuerpo entero, por ejemplo hecha con ChatGPT) y devuelve su ruta: se guarda con `guardarLooks` */
    subirLook: async (archivo: File) => {
      const imagen = await aJpeg(archivo, 2000)
      const path = `${id}/real-look-${Date.now().toString(36)}.jpg`
      const { error } = await supabase.storage.from('cartas').upload(path, imagen, { contentType: 'image/jpeg' })
      if (error) throw new Error(error.message)
      return path
    },
    /** Guarda la lista entera de looks (la función borra las fotos de los que se sacaron) */
    guardarLooks: async (looks: LookTienda[]) => {
      const r = await agentes<{ looks: LookTienda[] }>({ accion: 'looks_carta', id, looks })
      setCarta((c) => (c ? { ...c, looks: r.looks } : c))
    },
    /** Identidad de la tienda (0101): logo y foto del local desde su Instagram */
    identidad: async () => {
      const r = await agentes<{ logo: string | null; fondo: string | null; aviso?: string }>({ accion: 'identidad_carta', id, pisar: true })
      setCarta((c) => (c ? { ...c, logo: r.logo, fondo: r.fondo } : c))
      return r.aviso ?? null
    },
    /** Sube (o saca, con null) el logo o la foto del local */
    subirIdentidad: async (que: 'logo' | 'fondo', archivo: File | null) => {
      let path: string | null = null
      if (archivo) {
        const imagen = await aJpeg(archivo, que === 'logo' ? 600 : 2400)
        path = `${id}/real-${que}-${Date.now().toString(36)}.jpg`
        const { error } = await supabase.storage.from('cartas').upload(path, imagen, { contentType: 'image/jpeg' })
        if (error) throw new Error(error.message)
      }
      await agentes({ accion: que === 'logo' ? 'logo_carta' : 'fondo_carta', id, path })
      setCarta((c) => (c ? { ...c, [que]: path } : c))
    },
    /** Pasa a fondo blanco las fotos de su web (todas las que faltan o las pedidas); corre en segundo plano */
    quitarFondos: async (ids?: string[]) => {
      const r = await agentes<{ en_cola: number }>({ accion: 'fondos_carta', id, ids })
      setTimeout(recargar, 1200)
      return r.en_cola
    },
    deshacerFondo: (platoId: string) => accion('deshacer_fondo_plato', platoId),
    editarDatos: async (datos: Partial<Pick<Carta, 'titulo' | 'subtitulo' | 'moneda' | 'whatsapp' | 'tipo' | 'diseno' | 'rubro'>>) => {
      const { error } = await supabase.from('cartas').update(datos).eq('id', id!)
      if (error) throw new Error(error.message)
      setCarta((c) => (c ? { ...c, ...datos } : c))
    },
  }
}

/** Achica la foto a JPEG de hasta 1600 px (los proveedores la leen mejor y pesa poco) */
async function aJpeg(archivo: File, lado = 1600): Promise<Blob> {
  const img = await createImageBitmap(archivo)
  const escala = Math.min(1, lado / Math.max(img.width, img.height))
  const lienzo = document.createElement('canvas')
  lienzo.width = Math.round(img.width * escala)
  lienzo.height = Math.round(img.height * escala)
  lienzo.getContext('2d')!.drawImage(img, 0, 0, lienzo.width, lienzo.height)
  return new Promise((ok, mal) => lienzo.toBlob((b) => (b ? ok(b) : mal(new Error('No se pudo leer la foto.'))), 'image/jpeg', 0.88))
}

/** La carta pública (/c/:token), sin sesión */
export function useCartaPublica(token: string | undefined) {
  const [carta, setCarta] = useState<CartaPublica | null>(null)
  const [cargando, setCargando] = useState(true)
  useEffect(() => {
    if (!token) return
    supabase.rpc('carta_publica', { t: token }).then(({ data }) => {
      setCarta((data as CartaPublica | null) ?? null)
      setCargando(false)
    })
  }, [token])
  return { carta, cargando }
}

/** Demos web: de cada ficha que es una carta o tienda personalizada, la página del hub para editar sus platos y el 3D */
export function useCartasDeFichas(activo: boolean) {
  const [mapa, setMapa] = useState<Record<string, string>>({})
  useEffect(() => {
    if (!activo) return
    supabase
      .from('cartas')
      .select('id, ficha_id')
      .not('ficha_id', 'is', null)
      .then(({ data }) => setMapa(Object.fromEntries((data ?? []).map((c) => [c.ficha_id as string, `/cartas/${c.id}`]))))
  }, [activo])
  return mapa
}
