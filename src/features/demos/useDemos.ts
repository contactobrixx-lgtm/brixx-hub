import { useCallback, useEffect, useState } from 'react'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { renderColgado, type ContenidoDemo, type DemoArmada, type MaterialDemo, type PlantillaDemo, type ProveedoresVideo, type ProveedorRender, type ProveedorVideo, type RenderDemo, type RevisionDemo, type VideoDemo } from '../../types/db'
import { prepararArchivo, tipoVideo } from './archivos'

/** Una demo que sigue "armando" después de 6 minutos se cortó (la función tiene tope de tiempo) */
export const demoColgada = (d: DemoArmada) => d.estado === 'armando' && Date.now() - new Date(d.updated_at).getTime() > 6 * 60_000

/** Link público de la demo (se abre sin iniciar sesión) */
export const linkDemo = (d: Pick<DemoArmada, 'token_publico'>) => `/d/${d.token_publico}`

/** Link de revisión para el cliente: ve la demo, sube fotos o videos y deja notas (Claude la mejora sola) */
export const linkRevision = (d: Pick<DemoArmada, 'token_revision'>) => `/r/${d.token_revision}`

/** URL pública de un archivo de la demo: del bucket "demos" o, si empieza con "/", del sitio (material de referencia) */
export const urlDemos = (path: string) => (path.startsWith('/') ? path : supabase.storage.from('demos').getPublicUrl(path).data.publicUrl)

/** Los archivos del bucket (los de referencia del sitio no se borran) */
const delBucket = (paths: (string | null | undefined)[]) => paths.filter((p): p is string => !!p && !p.startsWith('/'))

const COLUMNAS =
  'id, prospecto_id, solucion, servicio, titulo, estado, error, token_publico, token_revision, revisiones, ficha_id, pedido_por, material, videos, renders, instrucciones, created_at, updated_at, plantilla:contenido->>plantilla'

async function agentes(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('agentes', { body })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const cuerpo = await error.context.json().catch(() => null)
      throw new Error(cuerpo?.error ?? `La función respondió ${error.context.status}.`)
    }
    throw new Error(error.message)
  }
  return data as Record<string, unknown>
}

/** Un ambiente para renderizar y desde dónde va la foto */
export interface Ambiente {
  nombre: string
  vista: string
}
export interface OpcionesRender {
  estilo: string
  luz: string
  gente: 'no' | 'algunas' | 'todas'
  cambio?: string
}

const azar = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`

/** Demos armadas de un cliente; mientras alguna se arma (o tiene un video 3D en camino), se relee sola */
export function useDemosCliente(prospectoId: string | undefined) {
  const [demos, setDemos] = useState<DemoArmada[]>([])

  const recargar = useCallback(async () => {
    if (!prospectoId) return
    const leer = (columnas: string) => supabase.from('demos_armadas').select(columnas).eq('prospecto_id', prospectoId).order('created_at', { ascending: false })
    let { data, error } = await leer(COLUMNAS)
    // Sin la columna de renders (0077 todavía sin aplicar) se leen las demos igual
    if (error) ({ data, error } = await leer(COLUMNAS.replace(' renders,', '')))
    // Sin la tabla o sin las columnas nuevas (migración todavía sin aplicar) no se muestra nada
    if (!error)
      setDemos((data as unknown as DemoArmada[]).map((d) => ({ ...d, material: d.material ?? [], videos: d.videos ?? [], renders: d.renders ?? [], revisiones: d.revisiones ?? [] })))
  }, [prospectoId])

  useEffect(() => {
    recargar()
  }, [recargar])

  const armando = demos.some((d) => d.estado === 'armando' && !demoColgada(d))
  useEffect(() => {
    if (!armando) return
    const t = setInterval(recargar, 4000)
    return () => clearInterval(t)
  }, [armando, recargar])

  // Videos 3D en camino: se le pregunta a la función cada 8 s (ella consulta a Runway y guarda los listos)
  const conVideos = demos.filter((d) => d.videos.some((v) => v.estado === 'generando')).map((d) => d.id).join(',')
  useEffect(() => {
    if (!conVideos) return
    const t = setInterval(async () => {
      await Promise.all(conVideos.split(',').map((id) => agentes({ accion: 'videos_demo', id }).catch(() => null)))
      recargar()
    }, 8000)
    return () => clearInterval(t)
  }, [conVideos, recargar])

  // Renders con IA en camino: la función los guarda sola al terminar; acá solo se relee
  const conRenders = demos.some((d) => d.renders.some((r) => r.estado === 'generando' && !renderColgado(r)))
  useEffect(() => {
    if (!conRenders) return
    const t = setInterval(recargar, 5000)
    return () => clearInterval(t)
  }, [conRenders, recargar])

  /** Le pide a Claude una demo para esa solución (tarda alrededor de un minuto) */
  const armar = async (solucion: string, servicio: string | null) => {
    await agentes({ accion: 'armar_demo', prospecto_id: prospectoId, solucion, servicio })
    await recargar()
  }

  /** Sube material del cliente a la demo (fotos, bocetos, planos, mockups o videos) y devuelve cómo quedó */
  const subirMaterial = async (demoId: string, archivos: File[]): Promise<MaterialDemo[]> => {
    const subidos: MaterialDemo[] = []
    for (const archivo of archivos) {
      const a = await prepararArchivo(archivo)
      const base = `${demoId}/m-${azar()}`
      const sube = async (path: string, blob: Blob, tipo: string) => {
        const { error } = await supabase.storage.from('demos').upload(path, blob, { contentType: tipo })
        if (error) throw new Error(`No se pudo subir "${archivo.name}": ${error.message}`)
      }
      if (a.video) await sube(`${base}.${a.ext}`, a.video, tipoVideo(a.ext!))
      await sube(`${base}.jpg`, a.imagen, 'image/jpeg')
      subidos.push({ path: `${base}.jpg`, video: a.video ? `${base}.${a.ext}` : null, nombre: a.nombre, ancho: a.ancho, alto: a.alto, de: 'socio' })
    }
    return subidos
  }

  /** Rehace la demo con el material (Claude lo mira), lo que el socio pide cambiar y la variante elegida */
  const rehacer = async (demoId: string, material: MaterialDemo[], instrucciones: string, plantilla?: PlantillaDemo) => {
    await agentes({ accion: 'rehacer_demo', id: demoId, material, instrucciones, plantilla })
    await recargar()
  }

  /** Copia las fotos y videos de un link de Google Drive (compartido con cualquiera) al material de la demo */
  const importarDrive = async (demoId: string, url: string) =>
    (await agentes({ accion: 'importar_drive', id: demoId, url })) as unknown as { material: MaterialDemo[]; avisos: string[] }

  /**
   * Video 3D de una foto con IA: Runway, Higgsfield, Hailuo o todos los disponibles para comparar ('ambos') (sin proveedor, el que tenga crédito).
   * Devuelve los avisos (por ejemplo, "Runway no tiene crédito: lo hice con Higgsfield"). Tira error legible si falta la clave.
   */
  const pedirVideo = async (demoId: string, path: string, indicacion: string, proveedor?: ProveedorVideo | 'ambos') => {
    const r = (await agentes({ accion: 'video_demo', id: demoId, path, indicacion, proveedor })) as { avisos?: string[] }
    await recargar()
    return r.avisos ?? []
  }

  /** De dos videos comparados, se queda con ese (el otro se borra) */
  const elegirVideo = async (demoId: string, videoId: string) => {
    await agentes({ accion: 'elegir_video_demo', id: demoId, video_id: videoId })
    await recargar()
  }

  /** Sube una imagen como JPEG al bucket de la demo: el plano de base ("base") o un render hecho a mano ("render") */
  const subirImagen = async (demoId: string, archivo: File, tipo: 'base' | 'render') => {
    const a = await prepararArchivo(archivo)
    if (a.video) throw new Error('Subí una imagen (JPG o PNG), no un video.')
    const path = `${demoId}/m-${tipo}-${azar()}.jpg`
    const { error } = await supabase.storage.from('demos').upload(path, a.imagen, { contentType: 'image/jpeg' })
    if (error) throw new Error(`No se pudo subir "${archivo.name}": ${error.message}`)
    return path
  }

  /** Qué IA de imágenes tiene clave (Gemini u OpenAI) */
  const proveedoresRender = useCallback(
    async () => ((await agentes({ accion: 'proveedores_render' })) as { proveedores: Record<ProveedorRender, { configurado: boolean }> }).proveedores,
    [],
  )

  /** Los ambientes que Claude ve en el plano, con la vista que mejor los muestra */
  const ambientesRender = async (demoId: string, base: string) =>
    ((await agentes({ accion: 'ambientes_render', id: demoId, base })) as { ambientes: Ambiente[] }).ambientes

  /** El texto de cada pedido (para copiarlo y hacerlo en ChatGPT) */
  const pedidosRender = async (ambientes: Ambiente[], o: OpcionesRender) => ((await agentes({ accion: 'pedidos_render', ambientes, ...o })) as { pedidos: string[] }).pedidos

  /** Pide los renders (tardan alrededor de un minuto; la función los guarda sola) */
  const renderizar = async (demoId: string, o: OpcionesRender & { base: string; ambientes: Ambiente[]; referencias?: string[]; proveedor?: ProveedorRender }) => {
    const r = (await agentes({ accion: 'renderizar', id: demoId, ...o })) as { renders: RenderDemo[]; proveedor: string }
    await recargar()
    return r
  }

  /** Suma una foto hecha a mano (por ejemplo en ChatGPT) como render de ese ambiente */
  const renderManual = async (demoId: string, o: { base: string; ambiente: Ambiente; pedido: string; archivo: File }) => {
    const path = await subirImagen(demoId, o.archivo, 'render')
    await agentes({ accion: 'render_manual', id: demoId, base: o.base, ambiente: o.ambiente.nombre, vista: o.ambiente.vista, pedido: o.pedido, path })
    await recargar()
  }

  /** Saca un render (su foto se borra si la demo no la usa) */
  const borrarRender = async (demoId: string, renderId: string) => {
    await agentes({ accion: 'borrar_render', id: demoId, render_id: renderId })
    await recargar()
  }

  /** Clave y créditos de Runway, Higgsfield y Hailuo */
  const proveedoresVideo = useCallback(async () => ((await agentes({ accion: 'proveedores_video' })) as { proveedores: ProveedoresVideo }).proveedores, [])

  /** Borra archivos del material (los de referencia del sitio quedan) */
  const quitarArchivo = async (...paths: (string | null | undefined)[]) => {
    const borrar = delBucket(paths)
    if (borrar.length) await supabase.storage.from('demos').remove(borrar)
  }

  /** Vuelve al contenido de antes de un cambio (la versión de ahora también queda guardada) */
  const restaurar = async (demoId: string, revisionId: string) => {
    await agentes({ accion: 'restaurar_demo', id: demoId, revision_id: revisionId })
    await recargar()
  }

  /** Borra la demo, sus archivos y su ficha de Demos web (trigger de la 0038) */
  const borrar = async (d: DemoArmada) => {
    const paths = delBucket([...d.material.flatMap((m) => [m.path, m.video]), ...d.videos.map((v) => v.path), ...d.renders.flatMap((r) => [r.path, r.base])])
    if (paths.length) await supabase.storage.from('demos').remove(paths)
    const { error } = await supabase.from('demos_armadas').delete().eq('id', d.id)
    if (error) throw new Error(error.message)
    await recargar()
  }

  return {
    demos,
    armar,
    subirMaterial,
    rehacer,
    importarDrive,
    pedirVideo,
    elegirVideo,
    proveedoresVideo,
    quitarArchivo,
    restaurar,
    borrar,
    recargar,
    subirImagen,
    proveedoresRender,
    ambientesRender,
    pedidosRender,
    renderizar,
    renderManual,
    borrarRender,
  }
}

export interface DemoPublica {
  titulo: string
  contenido: ContenidoDemo
  material: MaterialDemo[]
  videos: VideoDemo[]
}

/** La demo pública (/d/:token): sin sesión */
export function useDemoPublica(token: string | undefined) {
  const [demo, setDemo] = useState<DemoPublica | null>(null)
  const [cargando, setCargando] = useState(true)
  useEffect(() => {
    if (!token) return
    supabase.rpc('demo_publica', { t: token }).then(({ data }) => {
      const d = data as DemoPublica | null
      setDemo(d ? { ...d, material: d.material ?? [], videos: d.videos ?? [] } : null)
      setCargando(false)
    })
  }, [token])
  return { demo, cargando }
}

export interface DemoRevision extends DemoPublica {
  estado: DemoArmada['estado']
  revisiones: RevisionDemo[]
  token_publico: string
  actualizada: string
}

/**
 * El link de revisión del cliente (/r/:clave), sin sesión: la demo, sus pedidos anteriores y cómo mandar uno nuevo.
 * Mientras Claude aplica un pedido se relee sola cada 5 s.
 */
export function useDemoRevision(clave: string | undefined) {
  const [demo, setDemo] = useState<DemoRevision | null>(null)
  const [cargando, setCargando] = useState(true)

  const recargar = useCallback(async () => {
    if (!clave) return
    const { data } = await supabase.rpc('demo_revision', { t: clave })
    const d = data as DemoRevision | null
    setDemo(d ? { ...d, material: d.material ?? [], videos: d.videos ?? [], revisiones: d.revisiones ?? [] } : null)
    setCargando(false)
  }, [clave])

  useEffect(() => {
    recargar()
  }, [recargar])

  const aplicando = demo?.estado === 'armando' && Date.now() - new Date(demo.actualizada).getTime() < 6 * 60_000
  useEffect(() => {
    if (!aplicando) return
    const t = setInterval(recargar, 5000)
    return () => clearInterval(t)
  }, [aplicando, recargar])

  /** Sube un archivo con el permiso firmado que da la función (el cliente no tiene sesión) */
  const subir = async (archivo: File): Promise<MaterialDemo> => {
    const a = await prepararArchivo(archivo)
    const permiso = async (tipo: 'imagen' | 'video', ext: string) => (await agentes({ accion: 'revision_subida', clave, tipo, ext })) as { path: string; token: string }
    const sube = async (tipo: 'imagen' | 'video', ext: string, blob: Blob, contentType: string) => {
      const p = await permiso(tipo, ext)
      const { error } = await supabase.storage.from('demos').uploadToSignedUrl(p.path, p.token, blob, { contentType })
      if (error) throw new Error(error.message)
      return p.path
    }
    const video = a.video ? await sube('video', a.ext!, a.video, tipoVideo(a.ext!)) : null
    const path = await sube('imagen', 'jpg', a.imagen, 'image/jpeg')
    return { path, video, nombre: a.nombre, ancho: a.ancho, alto: a.alto, de: 'cliente' }
  }

  const enviar = async (o: { notas: string; nombre: string; links: string[]; material: MaterialDemo[] }) => {
    await agentes({ accion: 'revision_enviar', clave, ...o })
    await recargar()
  }

  return { demo, cargando, aplicando, subir, enviar, recargar }
}
