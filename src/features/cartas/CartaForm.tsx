import { useState } from 'react'
import type { MonedaCarta, Prospecto } from '../../types/db'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select, Textarea } from '../../components/ui/Field'
import { Segmentado } from '../../components/ui/Badge'
import { ErrorBox } from '../../components/ui/ErrorBox'
import { MONEDAS } from './useCartas'

interface Props {
  prospectos: Prospecto[]
  /** Si viene de la carpeta de un cliente */
  prospectoId?: string | null
  hayFotos: boolean
  onCrear: (o: { nombre: string; pedido: string; prospecto_id: string | null; moneda: MonedaCarta; whatsapp: string; fotos: boolean }) => Promise<string>
  onCerrar: () => void
  onCreada: (id: string) => void
}

/** Nueva carta 3D: Claude la escribe y, si hay clave de imágenes, larga la foto de cada plato */
export function CartaForm({ prospectos, prospectoId, hayFotos, onCrear, onCerrar, onCreada }: Props) {
  const inicial = prospectos.find((p) => p.id === prospectoId)
  const [nombre, setNombre] = useState(inicial ? inicial.empresa || inicial.nombre : '')
  const [cliente, setCliente] = useState(prospectoId ?? '')
  const [pedido, setPedido] = useState('')
  const [moneda, setMoneda] = useState<MonedaCarta>('ARS')
  const [whatsapp, setWhatsapp] = useState('')
  const [fotos, setFotos] = useState(hayFotos)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const elegirCliente = (id: string) => {
    setCliente(id)
    const p = prospectos.find((x) => x.id === id)
    if (p && !nombre.trim()) setNombre(p.empresa || p.nombre)
    if (p?.telefono && !whatsapp) setWhatsapp(p.telefono)
  }

  const crear = async () => {
    if (!nombre.trim()) return setError('Poné el nombre del bar o restaurante.')
    setGuardando(true)
    setError(null)
    try {
      const id = await onCrear({ nombre: nombre.trim(), pedido: pedido.trim(), prospecto_id: cliente || null, moneda, whatsapp: whatsapp.trim(), fotos })
      onCreada(id)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo crear la carta.')
      setGuardando(false)
    }
  }

  return (
    <Modal
      abierto
      onCerrar={onCerrar}
      titulo="Nueva carta 3D"
      subtitulo="Claude escribe la carta y la foto de cada plato sale con IA. El video y el 3D se piden después, plato por plato."
      pie={
        <>
          <Button variant="secundario" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button onClick={crear} disabled={guardando}>
            {guardando ? 'Creando…' : 'Armar la carta'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error && <ErrorBox mensaje={error} />}
        <Field label="Bar o restaurante">
          <Input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: La Esquina Burger Bar" />
        </Field>
        <Field label="Carpeta del cliente (opcional)" ayuda="Si es para un cliente o prospecto, la carta queda en su carpeta y en Demos web con su nombre.">
          <Select value={cliente} onChange={(e) => elegirCliente(e.target.value)}>
            <option value="">Sin cliente (demo para mostrar)</option>
            {prospectos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.empresa || p.nombre}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Platos y estilo (opcional)"
          ayuda="Uno por línea, con precio si lo sabés: «Doble cheddar — 9800 — doble medallón, cheddar, panceta». Vacío: Claude arma una carta típica del rubro. También podés contar el estilo (rústico, moderno, de autor…)."
        >
          <Textarea rows={8} value={pedido} onChange={(e) => setPedido(e.target.value)} placeholder={'Hamburguesería con cerveza artesanal, estilo urbano.\nDoble cheddar — 9800\nPapas con cheddar y verdeo — 6500\nIPA de la casa — 4200'} />
        </Field>
        <Field label="Moneda">
          <Segmentado opciones={MONEDAS.map((m) => ({ valor: m, label: m }))} valor={moneda} onChange={setMoneda} />
        </Field>
        <Field label="WhatsApp para los pedidos (opcional)" ayuda="Con código de país, sin espacios: 5493815551234. Vacío: el botón abre WhatsApp para elegir a quién.">
          <Input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} inputMode="tel" placeholder="5493815551234" />
        </Field>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1 size-4 accent-acento" checked={fotos} onChange={(e) => setFotos(e.target.checked)} disabled={!hayFotos} />
          <span>
            <span className="font-semibold">Hacer las fotos de todos los platos con IA</span>
            <span className="block text-tenue">
              {hayFotos
                ? 'Gasta saldo de Hailuo o Runway (una foto por plato).'
                : 'Falta cargar la clave de Hailuo (MINIMAX_API_KEY) o de Runway en Supabase. Igual podés subir fotos propias de cada plato.'}
            </span>
          </span>
        </label>
      </div>
    </Modal>
  )
}
