import { useState } from 'react'
import { Check, Plus, StickyNote, X } from 'lucide-react'
import type { TareaCarpeta } from '../../types/db'
import { formatFecha } from '../../lib/format'

/**
 * "Hacé ahora" como checklist: cada tarea se tilda (queda tachada y baja al final), y se le anota algo en su box. Abajo, un campo para sumar una tarea propia. Todo se guarda en la carpeta
 * (`prospectos.sintesis.hacer_ahora`) y, al rearmarla, Claude respeta lo tildado, las notas y las tareas propias.
 */
export function HacerAhora({ tareas, guardar }: { tareas: TareaCarpeta[]; guardar: (tareas: TareaCarpeta[]) => Promise<void> }) {
  const [nueva, setNueva] = useState('')
  // Las hechas desaparecen de la lista; se pueden volver a ver (y destildar) desde el contador
  const [verHechas, setVerHechas] = useState(false)
  const [notaAbierta, setNotaAbierta] = useState<number | null>(null)
  const [borrador, setBorrador] = useState('')
  const [error, setError] = useState<string | null>(null)

  const cambiar = async (lista: TareaCarpeta[]) => {
    setError(null)
    try {
      await guardar(lista)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.')
    }
  }
  const con = (i: number, cambio: Partial<TareaCarpeta>) => tareas.map((t, k) => (k === i ? { ...t, ...cambio } : t))

  // Las hechas van al final, en el orden en que estaban
  const orden = tareas.map((t, i) => ({ t, i })).sort((a, b) => Number(!!a.t.hecho) - Number(!!b.t.hecho))
  const hechas = tareas.filter((t) => t.hecho).length
  const visibles = verHechas ? orden : orden.filter(({ t }) => !t.hecho)

  const agregar = () => {
    const accion = nueva.trim()
    if (!accion) return
    setNueva('')
    void cambiar([...tareas, { accion, fecha: null, hecho: false, nota: '', propia: true }])
  }

  const abrirNota = (i: number) => {
    setNotaAbierta(notaAbierta === i ? null : i)
    setBorrador(tareas[i].nota ?? '')
  }
  const guardarNota = (i: number) => {
    if ((tareas[i].nota ?? '') !== borrador.trim()) void cambiar(con(i, { nota: borrador.trim() }))
  }

  return (
    <div>
      {tareas.length > 0 && (
        <p className="mb-2 text-xs text-tenue">
          {hechas} de {tareas.length} hechas
          {hechas > 0 && (
            <>
              {' · '}
              <button type="button" onClick={() => setVerHechas(!verHechas)} className="cursor-pointer hover:text-texto hover:underline">
                {verHechas ? 'ocultarlas' : 'ver'}
              </button>
            </>
          )}
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {visibles.map(({ t, i }) => (
          <li key={`${i}-${t.accion}`} className={`rounded-xl bg-elevada p-3 ${t.hecho ? 'opacity-60' : ''}`}>
            <div className="flex items-start gap-3">
              <button
                type="button"
                onClick={() => void cambiar(con(i, { hecho: !t.hecho }))}
                className={`mt-0.5 grid size-[22px] shrink-0 cursor-pointer place-items-center rounded-full border-2 transition-colors ${
                  t.hecho ? 'border-ok bg-ok text-fondo' : 'border-borde-fuerte hover:border-acento'
                }`}
                aria-label={t.hecho ? 'Marcar como pendiente' : 'Marcar como hecha'}
                title={t.hecho ? 'Marcar como pendiente' : 'Marcar como hecha'}
              >
                {t.hecho && <Check className="size-3.5" strokeWidth={3} />}
              </button>
              <div className="min-w-0 flex-1">
                <p className={`leading-snug ${t.hecho ? 'text-tenue line-through' : ''}`}>
                  {t.accion}
                  {t.fecha && <span className="text-tenue"> · {formatFecha(t.fecha)}</span>}
                </p>
                {t.nota && notaAbierta !== i && (
                  <button
                    type="button"
                    onClick={() => abrirNota(i)}
                    className="mt-1 block cursor-pointer text-left text-sm text-suave hover:text-texto"
                  >
                    {t.nota}
                  </button>
                )}
              </div>
              <span className="flex shrink-0 items-center">
                <IconoBoton titulo={t.nota ? 'Editar la nota' : 'Anotar algo'} activo={!!t.nota || notaAbierta === i} onClick={() => abrirNota(i)}>
                  <StickyNote className="size-4" />
                </IconoBoton>
                {t.propia && (
                  <IconoBoton titulo="Sacar esta tarea" onClick={() => void cambiar(tareas.filter((_, k) => k !== i))}>
                    <X className="size-4" />
                  </IconoBoton>
                )}
              </span>
            </div>
            {notaAbierta === i && (
              <textarea
                autoFocus
                value={borrador}
                onChange={(e) => setBorrador(e.target.value)}
                onBlur={() => {
                  guardarNota(i)
                  setNotaAbierta(null)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setNotaAbierta(null)
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) (e.target as HTMLTextAreaElement).blur()
                }}
                rows={2}
                placeholder="Lo que haga falta: qué te dijo, qué quedó pendiente…"
                className="mt-2 ml-[34px] block w-[calc(100%-34px)] resize-y rounded-[10px] border border-borde bg-fondo px-3 py-2 text-sm text-texto placeholder:text-tenue focus:border-acento focus:outline-none"
              />
            )}
          </li>
        ))}
      </ul>

      <div className="mt-2 flex items-center gap-2 rounded-xl border border-dashed border-borde px-3 py-1.5 focus-within:border-acento">
        <Plus className="size-4 shrink-0 text-tenue" />
        <input
          value={nueva}
          onChange={(e) => setNueva(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && agregar()}
          placeholder="Agregar una tarea…"
          className="h-9 min-w-0 flex-1 bg-transparent text-sm text-texto placeholder:text-tenue focus:outline-none"
        />
        {nueva.trim() && (
          <button type="button" onClick={agregar} className="cursor-pointer text-sm font-semibold text-acento-texto">
            Agregar
          </button>
        )}
      </div>
      {error && <p className="mt-2 text-sm text-peligro">{error}</p>}
    </div>
  )
}

function IconoBoton({ titulo, onClick, activo, children }: { titulo: string; onClick: () => void; activo?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={titulo}
      aria-label={titulo}
      className={`grid size-8 cursor-pointer place-items-center rounded-lg hover:bg-hover hover:text-texto ${activo ? 'text-acento-texto' : 'text-tenue'}`}
    >
      {children}
    </button>
  )
}
