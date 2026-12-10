// Demo armada a partir de una propiedad encontrada por Jarvis en la web de una inmobiliaria (buscar_propiedades).
// La carpeta es de la inmobiliaria (si no está en el pipeline, se crea en "contacto"); la demo es la landing
// inmobiliaria de esa propiedad, con las fotos del aviso copiadas al bucket "demos" como material.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import type { Material } from './demo.ts'
import type { DatosPropiedad, Lugar } from '../asistente/lugares.ts'
import { urlSegura } from '../asistente/propiedades.ts'

const MAX_FOTO = 4_500_000 // Claude lee imágenes de hasta ~5 MB

/** La carpeta de la inmobiliaria: la que ya está (por nombre) o una nueva en "contacto". */
export async function carpetaInmobiliaria(db: SupabaseClient, l: Lugar, zona: string, socio: string): Promise<string> {
  if (l.prospecto_id) return l.prospecto_id
  const p = l.propiedad!
  const exacto = p.inmobiliaria.replace(/[%_\\]/g, (c) => `\\${c}`)
  const { data: previo } = await db
    .from('prospectos')
    .select('id')
    .or(`empresa.ilike.${JSON.stringify(exacto)},nombre.ilike.${JSON.stringify(exacto)}`)
    .limit(1)
    .maybeSingle()
  if (previo?.id) return previo.id as string
  const { data, error } = await db
    .from('prospectos')
    .insert({
      nombre: p.inmobiliaria,
      empresa: p.inmobiliaria,
      rubro: 'Inmobiliaria',
      telefono: l.telefono ?? null,
      instagram: l.instagram ?? null,
      web: l.web ?? null,
      etapa: 'contacto',
      notas: `Encontrada por Jarvis buscando propiedades en ${zona} (pedido de ${socio}).\nAviso: ${p.titulo}${p.precio ? ` — ${p.precio}` : ''}\n${p.url}`,
    })
    .select('id')
    .single()
  if (error) throw new Error(error.message)
  return data.id as string
}

/** Lo que Claude tiene que saber para armar la landing de la propiedad */
export function pedidoPropiedad(p: DatosPropiedad): { solucion: string; instrucciones: string } {
  return {
    solucion: `Landing interactiva de la propiedad "${p.titulo}"${p.precio ? ` (${p.precio})` : ''} que publica ${p.inmobiliaria}: fotos, ficha, ubicación, plan de pago y visitas.`,
    instrucciones: [
      `Es UNA propiedad publicada por ${p.inmobiliaria} en ${p.url}. Armá la landing propia de esa propiedad (plantilla inmobiliaria) como si la inmobiliaria la usara para venderla.`,
      `Sus fotos reales están en <material>: usalas en la portada, la galería y las secciones (la fachada o la mejor vista, en la portada).`,
      p.precio ? `Precio publicado: ${p.precio}.` : 'El aviso no muestra el precio: "Consultar".',
      p.direccion ? `Dirección publicada: ${p.direccion}.` : 'El aviso no da la dirección exacta: ubicala en la zona, sin inventar la calle.',
      'No contradigas el aviso: lo que no dice (metros, ambientes, financiación) completalo de forma verosímil y prudente, como ejemplo.',
      'La marca es la de la inmobiliaria; la visita se agenda con su WhatsApp.',
    ].join('\n'),
  }
}

/** Copia las fotos del aviso al bucket de la demo (las que se puedan bajar). */
export async function copiarFotos(db: SupabaseClient, demoId: string, fotos: string[]): Promise<Material[]> {
  const material: Material[] = []
  await Promise.all(
    fotos.slice(0, 8).map(async (f, i) => {
      const url = urlSegura(f)
      if (!url) return
      try {
        const r = await fetch(url.toString(), {
          headers: { 'user-agent': 'Mozilla/5.0 (compatible; brixx-hub/1.0)', accept: 'image/*' },
          signal: AbortSignal.timeout(15_000),
        })
        const tipo = (r.headers.get('content-type') ?? '').split(';')[0].trim()
        if (!r.ok || !/^image\/(jpeg|png|webp)$/.test(tipo)) return
        const blob = await r.blob()
        if (blob.size < 8_000 || blob.size > MAX_FOTO) return // íconos o archivos que Claude no lee
        const ext = tipo === 'image/png' ? 'png' : tipo === 'image/webp' ? 'webp' : 'jpg'
        const path = `${demoId}/m-web-${i + 1}.${ext}`
        const sube = await db.storage.from('demos').upload(path, blob, { contentType: tipo, upsert: true })
        if (!sube.error) material[i] = { path, nombre: `Foto ${i + 1} del aviso`, de: 'socio' }
      } catch {
        // Una foto que no baja no corta la demo
      }
    }),
  )
  return material.filter(Boolean)
}
