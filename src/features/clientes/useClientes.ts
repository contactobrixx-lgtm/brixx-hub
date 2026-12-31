import { useCallback, useEffect, useMemo, useState } from 'react'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { errorLegible } from '../../lib/format'
import type { Grabacion, MediaCliente, Prospecto, Sintesis } from '../../types/db'

/** Lo mínimo de cada grabación o intervención para armar las carpetas. */
export type ItemHistoria = Pick<Grabacion, 'id' | 'titulo' | 'origen' | 'estado' | 'created_at' | 'prospecto_id' | 'analisis' | 'urls' | 'texto_original'>

/** Grabaciones e intervenciones agrupadas por cliente (de la más nueva a la más vieja). */
export function useHistoriaClientes() {
  const [items, setItems] = useState<ItemHistoria[]>([])
  const [cargando, setCargando] = useState(true)

  const recargar = useCallback(async () => {
    const { data } = await supabase.from('grabaciones').select('*').not('prospecto_id', 'is', null).order('created_at', { ascending: false })
    setItems((data ?? []) as ItemHistoria[])
    setCargando(false)
  }, [])

  useEffect(() => {
    recargar()
  }, [recargar])

  const porCliente = useMemo(() => {
    const m = new Map<string, ItemHistoria[]>()
    for (const g of items) {
      if (!g.prospecto_id) continue
      m.set(g.prospecto_id, [...(m.get(g.prospecto_id) ?? []), g])
    }
    return m
  }, [items])

  return { porCliente, cargando, recargar }
}

/** Guarda el orden de las soluciones de la carpeta (al reordenar las etapas a mano). */
export async function guardarSoluciones(prospectoId: string, sintesis: Sintesis) {
  const { error } = await supabase.from('prospectos').update({ sintesis }).eq('id', prospectoId)
  if (error) throw new Error(error.message)
}

/** Pide al hub que estime el costo de las soluciones de la carpeta (las que no tienen; con `todas`, también las ya estimadas) */
export async function estimarPrecios(prospectoId: string, todas = false) {
  const { error } = await supabase.functions.invoke('agentes', { body: { accion: 'estimar_precios', prospecto_id: prospectoId, todas } })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const cuerpo = await error.context.json().catch(() => null)
      throw new Error(cuerpo?.error ?? `La función respondió ${error.context.status}.`)
    }
    throw new Error('No se pudo conectar con la función de agentes.')
  }
}

/**
 * Pasa el costo editado de una solución a las propuestas abiertas del cliente (borrador o enviada, en USD y sin precio
 * acordado): cambia el precio de los ítems de ese servicio que ya tienen precio (los "A definir" no). Las aceptadas o rechazadas no se tocan. Devuelve los números
 * de las propuestas que cambiaron. El pipeline se actualiza solo (trigger de la propuesta vigente).
 */
export async function precioEnPropuestas(prospectoId: string, servicioId: string, implementacion: number, mensual: number): Promise<number[]> {
  const { data: cots, error } = await supabase
    .from('cotizaciones')
    .select('id, numero')
    .eq('prospecto_id', prospectoId)
    .in('estado', ['borrador', 'enviada'])
    .eq('moneda', 'USD')
    .is('precio_acordado', null)
  if (error) throw new Error(error.message)
  if (!cots?.length) return []
  const { data: items, error: e2 } = await supabase
    .from('cotizacion_items')
    .update({ precio_implementacion: implementacion, precio_mensual: mensual })
    .in(
      'cotizacion_id',
      cots.map((c) => c.id),
    )
    .eq('servicio_id', servicioId)
    .eq('opcional', false)
    // Los "A definir" (etapas que todavía no llevan precio) siguen así: se les pone precio con "Poner precio" en la propuesta
    .or('precio_implementacion.gt.0,precio_mensual.gt.0')
    .select('cotizacion_id')
  if (e2) throw new Error(e2.message)
  const cambiadas = new Set((items ?? []).map((i) => i.cotizacion_id))
  return cots.filter((c) => cambiadas.has(c.id)).map((c) => c.numero)
}

/** Lee de nuevo la carpeta (para seguir la estimación de costos mientras trabaja) */
export async function leerSintesis(prospectoId: string): Promise<Sintesis | null> {
  const { data, error } = await supabase.from('prospectos').select('sintesis').eq('id', prospectoId).maybeSingle()
  if (error) throw new Error(error.message)
  return (data?.sintesis ?? null) as Sintesis | null
}

/**
 * Espera a que una intervención termine de analizarse (el análisis rearma la carpeta). Consulta cada 4 s, tope 5 min.
 * Si quedó con error, lo devuelve como error legible.
 */
export async function esperarIntervencion(id: string): Promise<void> {
  const desde = Date.now()
  while (Date.now() - desde < 5 * 60_000) {
    await new Promise((r) => setTimeout(r, 4000))
    const { data } = await supabase.from('grabaciones').select('estado, error').eq('id', id).maybeSingle()
    if (data?.estado === 'lista') return
    if (data?.estado === 'error') throw new Error(errorLegible(data.error as string | null) || 'No se pudo analizar.')
    if (data?.estado === 'pendiente' && Date.now() - desde > 60_000) {
      throw new Error('Las respuestas quedaron guardadas pero todavía no se analizaron: mirá la intervención en la lista de abajo.')
    }
  }
  throw new Error('Está tardando más de lo normal: cuando termine, la carpeta se actualiza sola.')
}

/** Pide a Claude que re-arme el resumen de la carpeta del cliente (objetivos, soluciones, qué hacer). */
export async function actualizarSintesis(prospectoId: string): Promise<Sintesis> {
  const { data, error } = await supabase.functions.invoke('grabaciones', { body: { accion: 'sintesis', prospecto_id: prospectoId } })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const cuerpo = await error.context.json().catch(() => null)
      throw new Error(cuerpo?.error ?? `La función respondió ${error.context.status}.`)
    }
    throw new Error('No se pudo conectar con la función de grabaciones.')
  }
  return (data as { sintesis: Sintesis }).sintesis
}

/** "@usuario" para mostrar, a partir del link de Instagram. */
export function usuarioInstagram(link: string | null): string | null {
  if (!link) return null
  const m = link.match(/instagram\.com\/([A-Za-z0-9._]+)/i) ?? link.match(/^@?([A-Za-z0-9._]{2,30})$/)
  return m ? `@${m[1]}` : link
}

/** Dominio para mostrar, a partir de la web. */
export function dominio(link: string | null): string | null {
  if (!link) return null
  return link.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/.*$/, '')
}

// ---------------------------------------------------------------------
// Media del cliente (0084): carta física, logo, fotos de la marca… en el bucket privado "clientes"
// ---------------------------------------------------------------------

/** Achica una imagen a JPEG de hasta 2000 px (se ve bien y pesa poco) */
async function imagenAJpeg(archivo: File): Promise<Blob> {
  const bitmap = await createImageBitmap(archivo)
  const escala = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height))
  const lienzo = document.createElement('canvas')
  lienzo.width = Math.round(bitmap.width * escala)
  lienzo.height = Math.round(bitmap.height * escala)
  lienzo.getContext('2d')!.drawImage(bitmap, 0, 0, lienzo.width, lienzo.height)
  return new Promise((ok, mal) => lienzo.toBlob((b) => (b ? ok(b) : mal(new Error(`No se pudo leer "${archivo.name}".`))), 'image/jpeg', 0.88))
}

/** Sube fotos o PDFs a la media del cliente y devuelve la lista nueva */
export async function subirMedia(prospectoId: string, actual: MediaCliente[], archivos: File[]): Promise<MediaCliente[]> {
  const nuevos: MediaCliente[] = []
  for (const archivo of archivos) {
    const pdf = archivo.type === 'application/pdf' || /\.pdf$/i.test(archivo.name)
    if (!pdf && !archivo.type.startsWith('image/')) throw new Error(`"${archivo.name}" no es una foto ni un PDF.`)
    if (pdf && archivo.size > 20 * 1024 * 1024) throw new Error(`"${archivo.name}" pesa más de 20 MB.`)
    const cuerpo = pdf ? new Blob([archivo], { type: 'application/pdf' }) : await imagenAJpeg(archivo)
    const path = `${prospectoId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${pdf ? 'pdf' : 'jpg'}`
    const { error } = await supabase.storage.from('clientes').upload(path, cuerpo, { contentType: pdf ? 'application/pdf' : 'image/jpeg' })
    if (error) throw new Error(error.message)
    nuevos.push({ path, nombre: archivo.name.replace(/\.[^.]+$/, '').slice(0, 80), tipo: pdf ? 'pdf' : 'imagen', fecha: new Date().toISOString() })
  }
  const lista = [...actual, ...nuevos]
  const { error } = await supabase.from('prospectos').update({ media: lista }).eq('id', prospectoId)
  if (error) throw new Error(error.message)
  return lista
}

/** Saca un archivo de la media del cliente (y lo borra del bucket) */
export async function borrarMedia(prospectoId: string, actual: MediaCliente[], path: string): Promise<MediaCliente[]> {
  const lista = actual.filter((m) => m.path !== path)
  const { error } = await supabase.from('prospectos').update({ media: lista }).eq('id', prospectoId)
  if (error) throw new Error(error.message)
  await supabase.storage.from('clientes').remove([path])
  return lista
}

/** Links firmados (1 h) para ver la media */
export async function urlsMedia(media: MediaCliente[]): Promise<Record<string, string>> {
  if (!media.length) return {}
  const { data } = await supabase.storage.from('clientes').createSignedUrls(
    media.map((m) => m.path),
    3600,
  )
  return Object.fromEntries((data ?? []).filter((x) => x.signedUrl && x.path).map((x) => [x.path!, x.signedUrl as string]))
}

/** Le pide al hub que busque media del cliente en su Instagram, su web y Google Maps (en segundo plano) */
export async function buscarMediaCliente(prospectoId: string, forzar = false) {
  const { error } = await supabase.functions.invoke('agentes', { body: { accion: 'buscar_media', prospecto_id: prospectoId, forzar } })
  if (error) throw new Error(error.message)
}

/** Lee de nuevo la media de la carpeta (mientras el hub la busca) */
export async function leerMedia(prospectoId: string): Promise<MediaCliente[]> {
  const { data } = await supabase.from('prospectos').select('media').eq('id', prospectoId).maybeSingle()
  return ((data?.media ?? []) as MediaCliente[]).filter((m) => m && m.path)
}

/**
 * El logo de la marca entre la media: el que eligió un socio ("Usar como logo"); si no, el que se llama "logo", la foto de
 * perfil de Instagram o el logo de su web. Sin ninguno, null.
 */
export function logoDe(media: MediaCliente[] | undefined | null): MediaCliente | null {
  const imgs = (media ?? []).filter((m) => m && m.path && m.tipo === 'imagen')
  return (
    imgs.find((m) => m.logo) ??
    imgs.find((m) => !m.origen && /logo/i.test(m.nombre)) ??
    imgs.find((m) => m.origen === 'instagram' && /perfil/i.test(m.nombre)) ??
    imgs.find((m) => m.origen === 'web' && /logo/i.test(m.nombre)) ??
    null
  )
}

/** Marca una imagen de la media como logo (o lo saca si ya lo era) */
export async function marcarLogo(prospectoId: string, actual: MediaCliente[], path: string): Promise<MediaCliente[]> {
  const ya = actual.find((m) => m.path === path)?.logo
  const lista = actual.map((m) => ({ ...m, logo: !ya && m.path === path ? true : undefined }))
  const { error } = await supabase.from('prospectos').update({ media: lista }).eq('id', prospectoId)
  if (error) throw new Error(error.message)
  return lista
}

/** Los logos de varias carpetas (para la lista de /clientes): id del prospecto → link firmado (1 h) */
export function useLogosClientes(prospectos: Prospecto[]) {
  const [logos, setLogos] = useState<Record<string, string>>({})
  const pares = prospectos.map((p) => [p.id, logoDe(p.media)?.path] as const).filter((x): x is readonly [string, string] => !!x[1])
  const clave = pares.map(([id, path]) => `${id}:${path}`).join('|')
  useEffect(() => {
    if (!pares.length) return
    let vivo = true
    supabase.storage
      .from('clientes')
      .createSignedUrls(
        pares.map(([, path]) => path),
        3600,
      )
      .then(({ data }) => {
        if (!vivo) return
        const porPath = Object.fromEntries((data ?? []).filter((x) => x.signedUrl && x.path).map((x) => [x.path!, x.signedUrl as string]))
        setLogos(Object.fromEntries(pares.map(([id, path]) => [id, porPath[path]]).filter(([, u]) => u)))
      })
    return () => {
      vivo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave])
  return logos
}

/** Pide la descripción de la empresa y el tipo de cliente de las carpetas que no los tienen (una vez por sesión del navegador) */
export async function describirClientes(): Promise<number> {
  if (sessionStorage.getItem('brixx-describir-clientes-2')) return 0
  sessionStorage.setItem('brixx-describir-clientes-2', '1')
  const { data, error } = await supabase.functions.invoke('agentes', { body: { accion: 'describir_clientes' } })
  if (error) return 0
  return Number(data?.completadas ?? 0)
}

/**
 * La carpeta cambió de etapas: las propuestas abiertas del cliente (borrador o enviada) toman las etapas nuevas, con la
 * regla de precios por etapas, y sus textos se reescriben en segundo plano. Devuelve las que cambiaron y qué video usan.
 */
export async function sincronizarPropuestas(prospectoId: string): Promise<{ id: string; numero: number; video: 'a_mano' | 'hub' }[]> {
  const { data, error } = await supabase.functions.invoke('agentes', { body: { accion: 'sincronizar_propuestas', prospecto_id: prospectoId } })
  if (error) throw new Error('No se pudieron actualizar las propuestas.')
  return (data?.cambiadas ?? []) as { id: string; numero: number; video: 'a_mano' | 'hub' }[]
}
