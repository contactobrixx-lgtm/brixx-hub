import { useRef, useState } from 'react'
import { Play } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Segmentado } from '../../components/ui/Badge'
import { Field, Input } from '../../components/ui/Field'
import { ErrorBox } from '../../components/ui/ErrorBox'
import { modoAudio } from '../../lib/audioSession'
import { ENERGIAS_VOZ, MODELOS_VOZ, type ConfigVoz } from './useConfigVoz'

export const idVozValido = (vozId: string) => !vozId.trim() || /^[A-Za-z0-9]{10,40}$/.test(vozId.trim())

/**
 * La voz de ElevenLabs de Jarvis (por ejemplo, una argentina), con Probar antes de guardar. Va dentro de la hoja
 * de Personalidad: se guarda junto con ella.
 */
export function CamposVoz({ valor, onChange, onProbar }: { valor: ConfigVoz; onChange: (v: ConfigVoz) => void; onProbar: (v: ConfigVoz) => Promise<string> }) {
  const [probando, setProbando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const audio = useRef<HTMLAudioElement | null>(null)
  const { vozId, modelo, energia } = valor
  const idValido = idVozValido(vozId)

  const probar = async () => {
    setProbando(true)
    setError(null)
    try {
      const url = await onProbar(valor)
      audio.current ??= new Audio()
      audio.current.src = url
      modoAudio('playback')
      await audio.current.play()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo probar.')
    } finally {
      setProbando(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <details className="text-sm leading-relaxed text-suave">
        <summary className="cursor-pointer font-semibold text-acento-texto">Cómo elegir otra voz</summary>
        <p className="mt-2">Usá una voz nativa en español para que no suene con acento en inglés (la que viene por defecto, "Daniel", es británica):</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>
            En <b>elevenlabs.io</b> entrá a <b>Voices → Voice Library</b> (o <b>Explore</b>) y filtrá por idioma <b>Spanish</b>.
          </li>
          <li>
            Elegí una que te guste y copiá su <b>Voice ID</b> (por ejemplo, <b>Luis</b>, español neutro: <code className="text-acento-texto">KuCuu213C5LmCbAvbEb8</code>).
          </li>
          <li>Pegalo acá abajo, elegí modelo y energía, tocá Probar y, si te gusta, Guardar.</li>
        </ol>
      </details>

      <Field label="Voice ID" ayuda="Vacío = la voz por defecto.">
        <Input value={vozId} onChange={(e) => onChange({ ...valor, vozId: e.target.value })} placeholder="Pegá acá el Voice ID" autoCapitalize="off" spellCheck={false} />
      </Field>
      {!idValido && <p className="-mt-2 text-[13px] text-aviso">Eso no parece un Voice ID (son letras y números, sin espacios).</p>}

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Modelo</span>
        <Segmentado opciones={MODELOS_VOZ.map((m) => ({ valor: m.valor, label: m.label }))} valor={modelo} onChange={(m) => onChange({ ...valor, modelo: m })} />
        <span className="text-[13px] text-tenue">
          {modelo === 'eleven_flash_v2_5'
            ? 'Arranca a hablar enseguida y gasta la mitad de créditos. Recomendada para conversar.'
            : 'Suena un poco más natural, pero tarda más en arrancar y gasta el doble.'}
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Energía</span>
        <Segmentado opciones={ENERGIAS_VOZ.map((e) => ({ valor: e.valor, label: e.label }))} valor={energia} onChange={(e) => onChange({ ...valor, energia: e })} />
        <span className="text-[13px] text-tenue">{ENERGIAS_VOZ.find((e) => e.valor === energia)?.ayuda}</span>
      </div>

      <Button variant="secundario" className="w-fit" onClick={probar} disabled={probando || !idValido}>
        <Play className="size-4" /> {probando ? 'Generando…' : 'Probar'}
      </Button>

      {error && <ErrorBox mensaje={error} />}
    </div>
  )
}
