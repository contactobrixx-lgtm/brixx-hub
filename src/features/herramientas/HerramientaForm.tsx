import { useState } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import type { CobroHerramienta, EstadoFuncion, EstadoHerramienta, FuncionHerramienta, Herramienta, HerramientaInput, Servicio } from '../../types/db'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select, Textarea } from '../../components/ui/Field'
import { ErrorBox } from '../../components/ui/ErrorBox'
import { normalizarUrl, vacioANull } from '../../lib/format'
import { COBRO_HERRAMIENTA, ESTADO_FUNCION, ESTADO_HERRAMIENTA } from './useHerramientas'

interface Props {
  herramienta: Herramienta | null
  servicios: Servicio[]
  siguienteOrden: number
  onGuardar: (input: HerramientaInput, id: string | null) => Promise<unknown>
  onEliminar: (id: string) => Promise<void>
  onCerrar: () => void
}

/** Alta y edición de una herramienta (hoja lateral) */
export function HerramientaForm({ herramienta: h, servicios, siguienteOrden, onGuardar, onEliminar, onCerrar }: Props) {
  const [nombre, setNombre] = useState(h?.nombre ?? '')
  const [publico, setPublico] = useState(h?.publico ?? '')
  const [resumen, setResumen] = useState(h?.resumen ?? '')
  const [problema, setProblema] = useState(h?.problema ?? '')
  const [estado, setEstado] = useState<EstadoHerramienta>(h?.estado ?? 'idea')
  const [cobro, setCobro] = useState<CobroHerramienta>(h?.cobro ?? 'suscripcion')
  const [servicioId, setServicioId] = useState(h?.servicio_id ?? '')
  const [url, setUrl] = useState(h?.url ?? '')
  const [notas, setNotas] = useState(h?.notas ?? '')
  const [funciones, setFunciones] = useState<FuncionHerramienta[]>(h?.funciones ?? [])
  const [guardando, setGuardando] = useState(false)
  const [borrar, setBorrar] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cambiar = (i: number, cambio: Partial<FuncionHerramienta>) => setFunciones((l) => l.map((f, k) => (k === i ? { ...f, ...cambio } : f)))

  const guardar = async () => {
    if (!nombre.trim()) return setError('Poné un nombre.')
    setGuardando(true)
    setError(null)
    try {
      await onGuardar(
        {
          nombre: nombre.trim(),
          publico: vacioANull(publico),
          resumen: vacioANull(resumen),
          problema: vacioANull(problema),
          estado,
          cobro,
          servicio_id: servicioId || null,
          url: url.trim() ? normalizarUrl(url.trim()) : null,
          notas: vacioANull(notas),
          funciones: funciones.filter((f) => f.titulo.trim()).map((f) => ({ ...f, titulo: f.titulo.trim(), detalle: f.detalle.trim() })),
          orden: h?.orden ?? siguienteOrden,
        },
        h?.id ?? null,
      )
      onCerrar()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.')
      setGuardando(false)
    }
  }

  const eliminar = async () => {
    if (!h) return
    if (!borrar) return setBorrar(true)
    try {
      await onEliminar(h.id)
      onCerrar()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo borrar.')
    }
  }

  return (
    <Modal
      abierto
      onCerrar={onCerrar}
      titulo={h ? 'Editar herramienta' : 'Nueva herramienta'}
      pie={
        <>
          {h && (
            <Button variant="peligro" onClick={eliminar}>
              <Trash2 className="size-4" /> {borrar ? 'Tocá de nuevo para borrar' : 'Borrar'}
            </Button>
          )}
          <span className="flex-1" />
          <Button variant="secundario" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button onClick={guardar} disabled={guardando}>
            Guardar
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Field label="Nombre">
          <Input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Propiedad interactiva" maxLength={120} />
        </Field>
        <Field label="Para quién es" ayuda="Rubros o perfil de cliente.">
          <Input value={publico} onChange={(e) => setPublico(e.target.value)} placeholder="Inmobiliarias y estudios de arquitectura" />
        </Field>
        <Field label="Qué hace (una línea)">
          <Textarea rows={2} value={resumen} onChange={(e) => setResumen(e.target.value)} />
        </Field>
        <Field label="Qué le resuelve y por qué la paga todos los meses">
          <Textarea rows={4} value={problema} onChange={(e) => setProblema(e.target.value)} />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Estado">
            <Select value={estado} onChange={(e) => setEstado(e.target.value as EstadoHerramienta)}>
              {Object.entries(ESTADO_HERRAMIENTA).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Cómo se cobra">
            <Select value={cobro} onChange={(e) => setCobro(e.target.value as CobroHerramienta)}>
              {Object.entries(COBRO_HERRAMIENTA).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Servicio del catálogo (precios)" ayuda="Los precios salen del catálogo (Propuestas → Servicios), así también se puede cotizar.">
          <Select value={servicioId} onChange={(e) => setServicioId(e.target.value)}>
            <option value="">Sin vincular (precio a definir)</option>
            {servicios.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Demo o app (opcional)">
          <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://… o /d/…" inputMode="url" />
        </Field>

        <div>
          <p className="mb-2 text-sm font-semibold">Funciones</p>
          <div className="flex flex-col gap-3">
            {funciones.map((f, i) => (
              <div key={i} className="flex min-w-0 flex-col gap-2 rounded-xl border border-borde bg-superficie p-3">
                <div className="flex gap-2">
                  <Input value={f.titulo} onChange={(e) => cambiar(i, { titulo: e.target.value })} placeholder="Qué hace" className="min-w-0 flex-1" />
                  <Select value={f.estado} onChange={(e) => cambiar(i, { estado: e.target.value as EstadoFuncion })} className="w-auto shrink-0">
                    {Object.entries(ESTADO_FUNCION).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </Select>
                  <Button variant="fantasma" size="icono" onClick={() => setFunciones((l) => l.filter((_, k) => k !== i))} aria-label="Sacar función">
                    <X className="size-4" />
                  </Button>
                </div>
                <Textarea rows={2} value={f.detalle} onChange={(e) => cambiar(i, { detalle: e.target.value })} placeholder="Detalle (opcional)" />
              </div>
            ))}
            <Button variant="secundario" size="sm" className="self-start" onClick={() => setFunciones((l) => [...l, { titulo: '', detalle: '', estado: 'pendiente' }])}>
              <Plus className="size-4" /> Agregar función
            </Button>
          </div>
        </div>

        <Field label="Notas internas">
          <Textarea rows={3} value={notas} onChange={(e) => setNotas(e.target.value)} />
        </Field>
        {error && <ErrorBox mensaje={error} />}
      </div>
    </Modal>
  )
}
