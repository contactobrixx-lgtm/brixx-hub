import { useState } from 'react'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Field, Textarea } from '../../components/ui/Field'
import { ErrorBox } from '../../components/ui/ErrorBox'
import { CamposVoz, idVozValido } from './VozForm'
import type { ConfigVoz } from './useConfigVoz'

const EJEMPLO = `Tono: profesional, con humor seco, como el Jarvis de Tony Stark. Tratame de "jefe" de vez en cuando.
Prioridades: primero lo que trae plata (cobros, cotizaciones por cerrar), después lo demás.
Respuestas: bien cortas por voz. Si algo está vencido, decilo primero.
Evitá: frases de relleno como "¡Excelente pregunta!".`

interface Props {
  abierto: boolean
  texto: string
  onCerrar: () => void
  onGuardar: (texto: string) => Promise<void>
  /** Por encima del modo tele (pantalla completa) */
  encima?: boolean
  /** La voz va dentro de la personalidad (si la base ya tiene los campos) */
  voz?: {
    valor: ConfigVoz
    onGuardar: (v: ConfigVoz) => Promise<void>
    onProbar: (v: ConfigVoz) => Promise<string>
  }
}

/** Editar la personalidad de Jarvis (el "SOUL.md" del hub) y su voz. */
export function PersonalidadForm(props: Props) {
  if (!props.abierto) return null
  return <FormInterno {...props} />
}

function FormInterno({ texto: inicial, onCerrar, onGuardar, voz, encima }: Props) {
  const [texto, setTexto] = useState(inicial)
  const [configVoz, setConfigVoz] = useState<ConfigVoz | null>(voz ? { ...voz.valor, modelo: voz.valor.modelo || 'eleven_flash_v2_5' } : null)
  const vozCambio = !!voz && !!configVoz && (configVoz.vozId !== voz.valor.vozId || configVoz.modelo !== (voz.valor.modelo || 'eleven_flash_v2_5') || configVoz.energia !== voz.valor.energia)
  const vozValida = !configVoz || idVozValido(configVoz.vozId)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const guardar = async () => {
    setGuardando(true)
    setError(null)
    try {
      if (texto !== inicial) await onGuardar(texto)
      if (vozCambio && voz && configVoz) await voz.onGuardar(configVoz)
      onCerrar()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.')
      setGuardando(false)
    }
  }

  return (
    <Modal
      abierto
      encima={encima}
      onCerrar={onCerrar}
      titulo="Personalidad de Jarvis"
      pie={
        <div className="ml-auto flex gap-2">
          <Button variant="secundario" onClick={onCerrar} disabled={guardando}>
            Cancelar
          </Button>
          <Button onClick={guardar} disabled={guardando || !vozValida}>
            {guardando ? 'Guardando…' : 'Guardar'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm leading-relaxed text-suave">
          Escribí cómo querés que sea Jarvis: su tono, qué priorizar, qué evitar. Lo tiene en cuenta en cada respuesta, para los dos socios.
          Las reglas de fondo no cambian: no inventa datos y no hace nada en el hub sin que lo confirmes.
        </p>
        <Field label="Personalidad">
          <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={12} maxLength={4000} placeholder={EJEMPLO} />
        </Field>
        {!texto && (
          <Button size="sm" variant="fantasma" className="w-fit" onClick={() => setTexto(EJEMPLO)}>
            Usar el ejemplo como punto de partida
          </Button>
        )}
        {voz && configVoz && (
          <section className="flex flex-col gap-3 border-t border-borde pt-5">
            <h3 className="text-lg font-bold">Voz</h3>
            <CamposVoz valor={configVoz} onChange={setConfigVoz} onProbar={voz.onProbar} />
          </section>
        )}
        {error && <ErrorBox mensaje={error} />}
      </div>
    </Modal>
  )
}
