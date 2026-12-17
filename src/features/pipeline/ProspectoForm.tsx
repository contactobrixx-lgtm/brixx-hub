import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { Circle, CircleCheck, MessageCircle } from 'lucide-react'
import { ETAPAS, TIPOS_CLIENTE, type Etapa, type Miembro, type Moneda, type Prospecto, type ProspectoInput, type TipoCliente } from '../../types/db'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select, Textarea } from '../../components/ui/Field'
import { ErrorBox } from '../../components/ui/ErrorBox'
import { ETAPA_LABEL, vacioANull } from '../../lib/format'
import { cn } from '../../components/ui/cn'
import { ESTILO_ETAPA } from './etapas'

interface Props {
  abierto: boolean
  prospecto: Prospecto | null
  etapaInicial: Etapa
  miembros: Miembro[]
  demos: { id: string; nombre: string }[]
  emailActual: string
  ordenAlFinal: (etapa: Etapa) => number
  onCerrar: () => void
  onGuardar: (input: ProspectoInput, id: string | null) => Promise<void>
  onEliminar: (id: string) => Promise<void>
}

export function ProspectoForm(props: Props) {
  if (!props.abierto) return null
  return <FormInterno key={props.prospecto?.id ?? `nuevo-${props.etapaInicial}`} {...props} />
}

/** "@usuario" o "su-web.com" → link completo, para que se pueda abrir. */
function linkCompleto(valor: string, tipo: 'instagram' | 'web'): string | null {
  const v = valor.trim()
  if (!v) return null
  if (/^https?:\/\//i.test(v)) return v
  if (tipo === 'instagram' && !v.includes('.')) return `https://www.instagram.com/${v.replace(/^@/, '')}/`
  return `https://${v}`
}

function linkWhatsApp(tel: string) {
  const digitos = tel.replace(/\D/g, '')
  return digitos ? `https://wa.me/${digitos}` : null
}

function FormInterno({ prospecto: p, etapaInicial, miembros, demos, emailActual, ordenAlFinal, onCerrar, onGuardar, onEliminar }: Props) {
  const [nombre, setNombre] = useState(p?.nombre ?? '')
  const [empresa, setEmpresa] = useState(p?.empresa ?? '')
  const [rubro, setRubro] = useState(p?.rubro ?? '')
  const [industria, setIndustria] = useState(p?.industria ?? '')
  const [descripcion, setDescripcion] = useState(p?.descripcion ?? '')
  // Tipo de cliente (0096): '' = que lo decida el hub
  const [tipo, setTipo] = useState<TipoCliente | ''>(p?.tipo_cliente_manual ? (p.tipo_cliente ?? '') : '')
  const [instagram, setInstagram] = useState(p?.instagram ?? '')
  const [web, setWeb] = useState(p?.web ?? '')
  const [telefono, setTelefono] = useState(p?.telefono ?? '')
  const [email, setEmail] = useState(p?.email ?? '')
  const [etapa, setEtapa] = useState<Etapa>(p?.etapa ?? etapaInicial)
  const [valor, setValor] = useState(p?.valor_estimado != null ? String(p.valor_estimado) : '')
  const [moneda, setMoneda] = useState<Moneda>(p?.moneda ?? 'ARS')
  const [servicio, setServicio] = useState(p?.servicio ?? '')
  const [mantenimiento, setMantenimiento] = useState(p?.mantenimiento ?? '')
  const [valorMensual, setValorMensual] = useState(p?.valor_mensual != null ? String(p.valor_mensual) : '')
  const [monedaMensual, setMonedaMensual] = useState<Moneda>(p?.moneda_mensual ?? 'USD')
  const [responsable, setResponsable] = useState(p?.responsable ?? emailActual)
  const [proximaAccion, setProximaAccion] = useState(p?.proxima_accion ?? '')
  const [fecha, setFecha] = useState(p?.fecha_proxima_accion ?? '')
  const [hecha, setHecha] = useState(p?.proxima_accion_hecha ?? false)
  const [demoId, setDemoId] = useState(p?.ficha_demo_id ?? '')
  const [motivo, setMotivo] = useState(p?.motivo_perdida ?? '')
  const [notas, setNotas] = useState(p?.notas ?? '')

  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [confirmarBorrado, setConfirmarBorrado] = useState(false)

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!nombre.trim()) return setError('El nombre de contacto es obligatorio.')
    const valorNum = valor.trim() ? Number(valor.replace(/\./g, '').replace(',', '.')) : null
    if (valorNum != null && Number.isNaN(valorNum)) return setError('El valor estimado tiene que ser un número.')
    const mensualNum = valorMensual.trim() ? Number(valorMensual.replace(/\./g, '').replace(',', '.')) : null
    if (mensualNum != null && Number.isNaN(mensualNum)) return setError('El valor del mantenimiento tiene que ser un número.')

    setGuardando(true)
    try {
      await onGuardar(
        {
          nombre: nombre.trim(),
          empresa: vacioANull(empresa),
          rubro: vacioANull(rubro),
          telefono: vacioANull(telefono),
          email: vacioANull(email),
          etapa,
          valor_estimado: valorNum,
          moneda,
          // Solo si la base ya tiene la columna (0045) o se cargó algo
          ...((p && 'servicio' in p) || servicio.trim() ? { servicio: vacioANull(servicio) } : {}),
          ...((p && 'mantenimiento' in p) || mantenimiento.trim() ? { mantenimiento: vacioANull(mantenimiento) } : {}),
          valor_mensual: mensualNum || null,
          moneda_mensual: mensualNum ? monedaMensual : null,
          responsable: vacioANull(responsable),
          proxima_accion: vacioANull(proximaAccion),
          fecha_proxima_accion: fecha || null,
          // Solo si la base ya tiene la columna (0044) o se marcó como hecha
          ...((p && 'proxima_accion_hecha' in p) || hecha ? { proxima_accion_hecha: hecha && !!proximaAccion.trim() } : {}),
          ficha_demo_id: demoId || null,
          motivo_perdida: etapa === 'perdido' ? vacioANull(motivo) : null,
          notas: vacioANull(notas),
          // Datos de la carpeta del cliente (se mandan solo si la base ya los tiene o se cargó algo)
          ...((p && 'instagram' in p) || instagram.trim() || web.trim() || industria.trim()
            ? { instagram: linkCompleto(instagram, 'instagram'), web: linkCompleto(web, 'web'), industria: vacioANull(industria) }
            : {}),
          // Qué es la empresa (0090): solo si la base ya tiene la columna o se cargó algo
          ...((p && 'descripcion' in p) || descripcion.trim() ? { descripcion: vacioANull(descripcion) } : {}),
          // Tipo de cliente (0096): elegido a mano queda fijo; "lo decide el hub" lo deja como estaba y el hub lo sigue ajustando
          ...((p && 'tipo_cliente' in p) || tipo
            ? tipo
              ? { tipo_cliente: tipo, tipo_cliente_manual: true }
              : { tipo_cliente: p?.tipo_cliente_manual ? null : (p?.tipo_cliente ?? null), tipo_cliente_manual: false }
            : {}),
          // Si cambia de columna desde el formulario, va al final de la nueva
          orden: p && p.etapa === etapa ? p.orden : ordenAlFinal(etapa),
        },
        p?.id ?? null,
      )
      onCerrar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.')
      setGuardando(false)
    }
  }

  const eliminar = async () => {
    if (!p) return
    if (!confirmarBorrado) return setConfirmarBorrado(true)
    setGuardando(true)
    try {
      await onEliminar(p.id)
      onCerrar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar.')
      setGuardando(false)
    }
  }

  const wa = linkWhatsApp(telefono)

  return (
    <Modal
      abierto
      onCerrar={onCerrar}
      titulo={p ? p.empresa || p.nombre : 'Nuevo prospecto'}
      subtitulo={rubro.trim() || undefined}
      extra={
        <span className={cn('rounded-md px-[9px] py-[3px] text-xs font-semibold whitespace-nowrap', ESTILO_ETAPA[etapa].fondo, ESTILO_ETAPA[etapa].texto)}>
          {ETAPA_LABEL[etapa]}
        </span>
      }
      pie={
        <>
          {p && (
            <Button variant={confirmarBorrado ? 'peligro' : 'fantasma'} size="sm" onClick={eliminar} disabled={guardando}>
              {confirmarBorrado ? '¿Seguro? Eliminar' : 'Eliminar'}
            </Button>
          )}
          <div className="ml-auto flex gap-2">
            <Button variant="secundario" onClick={onCerrar} disabled={guardando}>
              Cancelar
            </Button>
            <Button type="submit" form="form-prospecto" disabled={guardando}>
              {guardando ? 'Guardando…' : 'Guardar'}
            </Button>
          </div>
        </>
      }
    >
      <form id="form-prospecto" onSubmit={guardar} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Contacto *">
            <Input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre y apellido" autoFocus={!p} />
          </Field>
          <Field label="Empresa / negocio">
            <Input value={empresa} onChange={(e) => setEmpresa(e.target.value)} />
          </Field>
          <Field label="Rubro">
            <Input value={rubro} onChange={(e) => setRubro(e.target.value)} placeholder="Gastronomía, ferretería…" />
          </Field>
          <Field label="Teléfono">
            <div className="flex gap-2">
              <Input value={telefono} onChange={(e) => setTelefono(e.target.value)} inputMode="tel" placeholder="54911…" />
              {wa && (
                <a
                  href={wa}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex size-11 shrink-0 items-center justify-center rounded-[10px] border border-borde-fuerte text-ok hover:bg-elevada"
                  title="Abrir WhatsApp"
                >
                  <MessageCircle className="size-4" />
                </a>
              )}
            </div>
          </Field>
          <Field label="Industria">
            <Input value={industria} onChange={(e) => setIndustria(e.target.value)} placeholder="Retail, servicios, salud…" />
          </Field>
          <Field label="Tipo de cliente" className="sm:col-span-2">
            <Select value={tipo} onChange={(e) => setTipo(e.target.value as TipoCliente | '')}>
              <option value="">
                {`Que lo decida el hub${p?.tipo_cliente && !p.tipo_cliente_manual ? ` (hoy: ${TIPOS_CLIENTE.find((t) => t.valor === p.tipo_cliente)?.label})` : ''}`}
              </option>
              {TIPOS_CLIENTE.map((t) => (
                <option key={t.valor} value={t.valor}>
                  {t.label} · {t.ayuda}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Descripción de la empresa"
            ayuda="Qué hace o vende, a quién y dónde, en una oración. Se ve en la tarjeta de Clientes. Vacía: la escribe el hub."
            className="sm:col-span-2"
          >
            <Textarea
              rows={2}
              className="min-h-16"
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Hamburguesería de smash burgers en Yerba Buena, con delivery y take away"
            />
          </Field>
          <Field label="Email">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Instagram">
            <Input value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@su_negocio" autoCapitalize="off" />
          </Field>
          <Field label="Web">
            <Input value={web} onChange={(e) => setWeb(e.target.value)} placeholder="su-web.com.ar" inputMode="url" autoCapitalize="off" />
          </Field>
        </div>

        <div className="grid gap-4 border-t border-borde pt-5 sm:grid-cols-2">
          <Field label="Etapa">
            <Select value={etapa} onChange={(e) => setEtapa(e.target.value as Etapa)}>
              {ETAPAS.map((et) => (
                <option key={et} value={et}>
                  {ETAPA_LABEL[et]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Responsable">
            <Select value={responsable} onChange={(e) => setResponsable(e.target.value)}>
              <option value="">Sin asignar</option>
              {miembros.map((m) => (
                <option key={m.email} value={m.email}>
                  {m.nombre}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Servicio / producto">
            <Input value={servicio} onChange={(e) => setServicio(e.target.value)} placeholder="Carta digital, bot de WhatsApp…" />
          </Field>
          <Field label="Valor">
            <div className="flex gap-2">
              <Input value={valor} onChange={(e) => setValor(e.target.value)} inputMode="decimal" placeholder="0" />
              <div className="w-24 shrink-0">
                <Select value={moneda} onChange={(e) => setMoneda(e.target.value as Moneda)} aria-label="Moneda">
                  <option value="ARS">ARS</option>
                  <option value="USD">USD</option>
                </Select>
              </div>
            </div>
          </Field>
          <Field label="Mantenimiento">
            <Input value={mantenimiento} onChange={(e) => setMantenimiento(e.target.value)} placeholder="Hosting, soporte y mejoras" />
          </Field>
          <Field label="Valor por mes">
            <div className="flex gap-2">
              <Input value={valorMensual} onChange={(e) => setValorMensual(e.target.value)} inputMode="decimal" placeholder="0" />
              <div className="w-24 shrink-0">
                <Select value={monedaMensual} onChange={(e) => setMonedaMensual(e.target.value as Moneda)} aria-label="Moneda del mantenimiento">
                  <option value="ARS">ARS</option>
                  <option value="USD">USD</option>
                </Select>
              </div>
            </div>
          </Field>
          <Field label="Demo mostrada">
            <Select value={demoId} onChange={(e) => setDemoId(e.target.value)}>
              <option value="">Ninguna</option>
              {demos.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nombre}
                </option>
              ))}
            </Select>
          </Field>
          <ProximaAccion
            valor={proximaAccion}
            hecha={hecha}
            onCambiar={(v) => {
              setProximaAccion(v)
              if (v.trim() !== (p?.proxima_accion ?? '').trim()) setHecha(false)
            }}
            onHecha={setHecha}
            fecha={fecha}
            onFecha={setFecha}
          />
          {etapa === 'perdido' && (
            <Field label="Motivo de pérdida" className="sm:col-span-2">
              <Input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Precio, timing, eligió otro…" />
            </Field>
          )}
        </div>

        <Field label="Notas">
          <Textarea value={notas} onChange={(e) => setNotas(e.target.value)} rows={4} />
        </Field>

        {error && <ErrorBox mensaje={error} />}
      </form>
    </Modal>
  )
}

/**
 * Próxima acción a todo el ancho, con el borde azul de la marca (se ve como lo urgente del formulario), la frase
 * entera (el campo crece con el texto) y a la izquierda un círculo que se toca para marcarla hecha (tilde).
 */
function ProximaAccion({
  valor,
  hecha,
  onCambiar,
  onHecha,
  fecha,
  onFecha,
}: {
  valor: string
  hecha: boolean
  onCambiar: (v: string) => void
  onHecha: (v: boolean) => void
  fecha: string
  onFecha: (v: string) => void
}) {
  const campo = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = campo.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [valor])
  const Icono = hecha ? CircleCheck : Circle

  return (
    <div className="flex min-w-0 flex-col gap-1.5 sm:col-span-2">
      <label htmlFor="proxima-accion" className="text-sm font-semibold">
        Próxima acción
      </label>
      <div
        className={cn(
          'flex items-start gap-2 rounded-[10px] border bg-superficie pl-2.5 transition-colors focus-within:ring-2 focus-within:ring-acento/30',
          hecha ? 'border-borde-fuerte' : 'border-acento',
        )}
      >
        <button
          type="button"
          onClick={() => onHecha(!hecha)}
          disabled={!valor.trim()}
          aria-pressed={hecha}
          aria-label={hecha ? 'Marcar como pendiente' : 'Marcar como hecha'}
          title={hecha ? 'Hecha · tocá para volver a pendiente' : 'Marcar como hecha'}
          className={cn(
            'mt-[11px] grid size-6 shrink-0 place-items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-acento focus-visible:outline-none disabled:opacity-40',
            hecha ? 'text-ok' : 'text-tenue hover:text-acento-texto',
          )}
        >
          <Icono className="size-5" strokeWidth={1.6} />
        </button>
        <textarea
          id="proxima-accion"
          ref={campo}
          rows={1}
          value={valor}
          onChange={(e) => onCambiar(e.target.value.replace(/\n/g, ' '))}
          onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
          placeholder="Mandar propuesta"
          className={cn(
            'min-h-11 w-full resize-none overflow-hidden bg-transparent py-2.5 pr-3 text-[15px] leading-snug placeholder:text-tenue/70 focus:outline-none',
            hecha ? 'text-tenue line-through' : 'text-texto',
          )}
        />
        <input
          type="date"
          value={fecha}
          onChange={(e) => onFecha(e.target.value)}
          aria-label="Fecha de la próxima acción"
          title="Fecha de la próxima acción"
          className="mt-[7px] mr-2 h-8 shrink-0 rounded-md bg-transparent px-1.5 text-[13px] text-suave [color-scheme:dark] hover:bg-elevada focus:outline-none focus-visible:ring-2 focus-visible:ring-acento"
        />
      </div>
    </div>
  )
}
