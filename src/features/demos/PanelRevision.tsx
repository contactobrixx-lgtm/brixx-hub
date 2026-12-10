import { useEffect, useRef, useState } from 'react'
import type { MaterialDemo, RevisionDemo } from '../../types/db'
import { MAX_VIDEO_MB } from './archivos'
import { urlDemos } from './useDemos'

/** Textos del panel en el idioma de la demo (el cliente final no necesariamente habla español) */
const TEXTOS = {
  es: {
    abrir: 'Revisar y pedir cambios',
    titulo: 'Tu revisión',
    intro: 'Escribí qué cambiarías y sumá fotos, videos, planos, renders o referencias. La página se actualiza sola en uno o dos minutos.',
    nombre: 'Tu nombre',
    notas: '¿Qué cambiarías?',
    notasEj: 'Por ejemplo: el precio es 70 € la hora; en la portada usá la foto del lago; agregá el alemán…',
    sumar: 'Sumar fotos o videos',
    subiendo: 'Subiendo…',
    links: 'Links (Google Drive, Dropbox, web…) · uno por línea',
    drive: 'Las carpetas de Google Drive compartidas como «Cualquier persona con el enlace» se importan solas.',
    enviar: 'Enviar y actualizar la página',
    aplicando: 'Estamos actualizando la página con tu pedido…',
    listo: 'Listo: la página ya tiene tus cambios.',
    anteriores: 'Lo que pediste antes',
    cerrar: 'Cerrar',
    modo: 'Modo revisión · solo vos ves este panel',
    sacar: 'Sacar',
    pesado: `Cada video puede pesar hasta ${MAX_VIDEO_MB} MB.`,
    vacio: 'Escribí qué cambiar o sumá material.',
  },
  it: {
    abrir: 'Rivedi e chiedi modifiche',
    titulo: 'La tua revisione',
    intro: 'Scrivi cosa cambieresti e aggiungi foto, video, planimetrie, render o riferimenti. La pagina si aggiorna da sola in un paio di minuti.',
    nombre: 'Il tuo nome',
    notas: 'Cosa cambieresti?',
    notasEj: "Per esempio: il prezzo è 70 € l'ora; in apertura usa la foto del lago; aggiungi il tedesco…",
    sumar: 'Aggiungi foto o video',
    subiendo: 'Caricamento…',
    links: 'Link (Google Drive, Dropbox, sito…) · uno per riga',
    drive: 'Le cartelle di Google Drive condivise con «Chiunque abbia il link» vengono importate automaticamente.',
    enviar: 'Invia e aggiorna la pagina',
    aplicando: 'Stiamo aggiornando la pagina con la tua richiesta…',
    listo: 'Fatto: la pagina ha le tue modifiche.',
    anteriores: 'Le tue richieste precedenti',
    cerrar: 'Chiudi',
    modo: 'Modalità revisione · solo tu vedi questo pannello',
    sacar: 'Togli',
    pesado: `Ogni video può pesare fino a ${MAX_VIDEO_MB} MB.`,
    vacio: 'Scrivi cosa cambiare o aggiungi materiale.',
  },
  en: {
    abrir: 'Review and request changes',
    titulo: 'Your review',
    intro: 'Tell us what you would change and add photos, videos, floor plans, renders or references. The page updates itself in a couple of minutes.',
    nombre: 'Your name',
    notas: 'What would you change?',
    notasEj: 'For example: the price is €70 per hour; use the lake photo at the top; add German…',
    sumar: 'Add photos or videos',
    subiendo: 'Uploading…',
    links: 'Links (Google Drive, Dropbox, website…) · one per line',
    drive: 'Google Drive folders shared as “Anyone with the link” are imported automatically.',
    enviar: 'Send and update the page',
    aplicando: 'We are updating the page with your request…',
    listo: 'Done: the page has your changes.',
    anteriores: 'Your previous requests',
    cerrar: 'Close',
    modo: 'Review mode · only you see this panel',
    sacar: 'Remove',
    pesado: `Each video can be up to ${MAX_VIDEO_MB} MB.`,
    vacio: 'Write what to change or add material.',
  },
}

const CLAVE_NOMBRE = 'brixx-revision-nombre'

interface Props {
  idioma: string
  revisiones: RevisionDemo[]
  aplicando: boolean
  subir: (f: File) => Promise<MaterialDemo>
  enviar: (o: { notas: string; nombre: string; links: string[]; material: MaterialDemo[] }) => Promise<void>
}

/** Panel flotante del link de revisión: el cliente deja notas y material, y Claude actualiza la página */
export function PanelRevision({ idioma, revisiones, aplicando, subir, enviar }: Props) {
  const t = TEXTOS[(idioma in TEXTOS ? idioma : idioma === 'es' ? 'es' : 'en') as keyof typeof TEXTOS]
  // En el celular arranca cerrado: primero se ve la página
  const [abierto, setAbierto] = useState(() => !matchMedia('(max-width: 640px)').matches)
  const [nombre, setNombre] = useState(() => {
    try {
      return localStorage.getItem(CLAVE_NOMBRE) ?? ''
    } catch {
      return ''
    }
  })
  const [notas, setNotas] = useState('')
  const [links, setLinks] = useState('')
  const [material, setMaterial] = useState<MaterialDemo[]>([])
  const [subiendo, setSubiendo] = useState(0)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [recien, setRecien] = useState(false)
  const archivos = useRef<HTMLInputElement>(null)
  const antes = useRef(aplicando)

  // Al terminar de aplicar el pedido, avisa que ya está
  useEffect(() => {
    if (antes.current && !aplicando) setRecien(true)
    antes.current = aplicando
  }, [aplicando])

  const sumar = async (files: FileList | null) => {
    if (!files?.length) return
    setError(null)
    for (const f of [...files].slice(0, 12)) {
      setSubiendo((n) => n + 1)
      try {
        const m = await subir(f)
        setMaterial((l) => [...l, m])
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e))
      } finally {
        setSubiendo((n) => n - 1)
      }
    }
    if (archivos.current) archivos.current.value = ''
  }

  const mandar = async () => {
    if (!notas.trim() && !material.length && !/drive\.google\.com|docs\.google\.com/i.test(links)) return setError(t.vacio)
    setEnviando(true)
    setError(null)
    setRecien(false)
    try {
      try {
        localStorage.setItem(CLAVE_NOMBRE, nombre)
      } catch {
        /* sin almacenamiento: no pasa nada */
      }
      await enviar({ notas, nombre, links: links.split(/\s+/).filter((l) => /^https?:\/\//i.test(l)), material })
      setNotas('')
      setLinks('')
      setMaterial([])
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setEnviando(false)
    }
  }

  if (!abierto)
    return (
      <button type="button" className="rev-abrir" onClick={() => setAbierto(true)}>
        ✎ {t.abrir}
      </button>
    )

  const ocupado = aplicando || enviando || subiendo > 0
  return (
    <aside className="rev-panel" lang={idioma}>
      <header>
        <div>
          <small>{t.modo}</small>
          <h2>{t.titulo}</h2>
        </div>
        <button type="button" onClick={() => setAbierto(false)} aria-label={t.cerrar}>
          ×
        </button>
      </header>
      <div className="rev-cuerpo">
        {aplicando ? (
          <p className="rev-estado">
            <span className="rev-girando" aria-hidden /> {t.aplicando}
          </p>
        ) : recien ? (
          <p className="rev-estado rev-ok">✓ {t.listo}</p>
        ) : (
          <p className="rev-intro">{t.intro}</p>
        )}

        <label>
          {t.nombre}
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} />
        </label>
        <label>
          {t.notas}
          <textarea rows={4} value={notas} onChange={(e) => setNotas(e.target.value)} placeholder={t.notasEj} maxLength={2000} />
        </label>

        <div className="rev-material">
          {material.map((m) => (
            <figure key={m.path}>
              <img src={urlDemos(m.path)} alt={m.nombre ?? ''} />
              {m.video && <span className="rev-video">▶</span>}
              <button type="button" onClick={() => setMaterial((l) => l.filter((x) => x.path !== m.path))} aria-label={t.sacar}>
                ×
              </button>
            </figure>
          ))}
          <button type="button" className="rev-sumar" onClick={() => archivos.current?.click()} disabled={subiendo > 0}>
            {subiendo > 0 ? t.subiendo : `+ ${t.sumar}`}
          </button>
        </div>
        <input ref={archivos} type="file" accept="image/*,video/mp4,video/quicktime,video/webm" multiple hidden onChange={(e) => sumar(e.target.files)} />
        <small className="rev-nota">{t.pesado}</small>

        <label>
          {t.links}
          <textarea rows={2} value={links} onChange={(e) => setLinks(e.target.value)} />
          <small className="rev-nota">{t.drive}</small>
        </label>

        {error && <p className="rev-error">{error}</p>}
        <button type="button" className="rev-enviar" onClick={mandar} disabled={ocupado}>
          {t.enviar}
        </button>

        {revisiones.length > 0 && (
          <details className="rev-anteriores">
            <summary>
              {t.anteriores} ({revisiones.length})
            </summary>
            <ul>
              {[...revisiones].reverse().map((r) => (
                <li key={r.id}>
                  <small>{new Date(r.fecha).toLocaleString(idioma, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small>
                  <p>{r.notas || '—'}</p>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </aside>
  )
}
