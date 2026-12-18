import { useState } from 'react'
import type { Carta, DisenoTienda, MonedaCarta, Prospecto, TipoCarta } from '../../types/db'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Field, Input, Select, Textarea } from '../../components/ui/Field'
import { Segmentado } from '../../components/ui/Badge'
import { ErrorBox } from '../../components/ui/ErrorBox'
import { MONEDAS, palabras, type NuevaCarta } from './useCartas'

interface Props {
  prospectos: Prospecto[]
  /** Si viene de la carpeta de un cliente */
  prospectoId?: string | null
  hayFotos: boolean
  /** Para personalizar una plantilla para una marca; sin plantilla, el formulario arma una plantilla nueva por rubro */
  plantilla?: Carta | null
  /** Rubros de las plantillas que ya hay, para sugerir */
  rubros?: string[]
  onCrear: (o: NuevaCarta) => Promise<string>
  onCerrar: () => void
  onCreada: (id: string) => void
}

/**
 * Nueva plantilla 3D (carta de bar o tienda) por rubro, o una personalizada para una marca a partir de una plantilla
 * (`plantilla`): Claude la escribe y, si hay clave de imágenes, larga la foto de cada plato o producto. Las plantillas
 * quedan en Plantillas 3D; las personalizadas, en Demos web y en la carpeta del cliente.
 */
export function CartaForm({ prospectos, prospectoId, hayFotos, plantilla, rubros = [], onCrear, onCerrar, onCreada }: Props) {
  const inicial = prospectos.find((p) => p.id === prospectoId)
  const esPlantilla = !plantilla && !prospectoId
  const [tipo, setTipo] = useState<TipoCarta>(plantilla?.tipo ?? 'bar')
  const [diseno, setDiseno] = useState<DisenoTienda>(plantilla?.diseno ?? 'running')
  const [rubro, setRubro] = useState(plantilla?.rubro ?? inicial?.rubro ?? '')
  const urbana = tipo === 'tienda' && diseno === 'urbana'
  const w = palabras(tipo)
  const [nombre, setNombre] = useState(inicial ? inicial.empresa || inicial.nombre : '')
  const [cliente, setCliente] = useState(prospectoId ?? '')
  // Al personalizar, los productos salen de su web (o de la plantilla, si no hay web): el pedido queda para el estilo
  const [pedido, setPedido] = useState('')
  const [instagram, setInstagram] = useState(inicial?.instagram ?? '')
  const [web, setWeb] = useState(inicial?.web ?? '')
  const [moneda, setMoneda] = useState<MonedaCarta>(plantilla?.moneda ?? 'ARS')
  const [whatsapp, setWhatsapp] = useState('')
  const [fotos, setFotos] = useState(hayFotos)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const elegirCliente = (id: string) => {
    setCliente(id)
    const p = prospectos.find((x) => x.id === id)
    if (p && !nombre.trim()) setNombre(p.empresa || p.nombre)
    if (p?.rubro && !rubro.trim()) setRubro(p.rubro)
    if (p?.telefono && !whatsapp) setWhatsapp(p.telefono)
    if (p?.instagram && !instagram.trim()) setInstagram(p.instagram)
    if (p?.web && !web.trim()) setWeb(p.web)
  }

  const crear = async () => {
    if (!nombre.trim()) return setError(esPlantilla ? 'Poné un nombre para la plantilla.' : `Poné el nombre de la marca.`)
    if (esPlantilla && !rubro.trim()) return setError('Poné el rubro de la plantilla (por ejemplo, Hamburguesería o Running).')
    setGuardando(true)
    setError(null)
    try {
      const id = await onCrear({
        nombre: nombre.trim(),
        tipo,
        diseno: tipo === 'tienda' ? diseno : 'running',
        es_plantilla: esPlantilla,
        rubro: rubro.trim(),
        plantilla_id: plantilla?.id ?? null,
        pedido: pedido.trim(),
        prospecto_id: esPlantilla ? null : cliente || null,
        instagram: esPlantilla ? '' : instagram.trim(),
        web: esPlantilla ? '' : web.trim(),
        moneda,
        whatsapp: whatsapp.trim(),
        fotos,
      })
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
      titulo={esPlantilla ? 'Nueva plantilla 3D' : plantilla ? 'Personalizar para una marca' : tipo === 'tienda' ? 'Nueva tienda 3D' : 'Nueva carta 3D'}
      subtitulo={
        esPlantilla
          ? `Una plantilla general del rubro, con marca inventada, para mostrársela a cualquier negocio. La foto de cada ${w.uno} sale con IA; el video y el 3D se piden o se suben después.`
          : `Sale de la plantilla «${plantilla?.titulo || plantilla?.nombre || ''}»: los agentes leen su Instagram y su web, toman todos los ${w.varios} de su web y conservan las muestras en 3D de brixx. Queda en Demos web.`
      }
      pie={
        <>
          <Button variant="secundario" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button onClick={crear} disabled={guardando}>
            {guardando ? 'Creando…' : esPlantilla ? 'Armar la plantilla' : `Armar ${w.tipoArticulo}`}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error && <ErrorBox mensaje={error} />}
        {!plantilla && (
          <Field label="Para quién">
            <Segmentado
              opciones={[
                { valor: 'bar' as TipoCarta, label: 'Bar o restaurante' },
                { valor: 'tienda' as TipoCarta, label: 'Tienda (e-commerce)' },
              ]}
              valor={tipo}
              onChange={setTipo}
            />
          </Field>
        )}
        {tipo === 'tienda' && !plantilla && (
          <Field
            label="Diseño de la tienda"
            ayuda={
              urbana
                ? 'Ropa urbana y de moda: las prendas cuelgan de un perchero y la que elegís pasa adelante, más «Probate el look» con personas de cuerpo entero.'
                : 'Marca premium de deporte: portada a pantalla completa, carruseles y bloques de foto por categoría.'
            }
          >
            <Segmentado
              opciones={[
                { valor: 'running' as DisenoTienda, label: 'Deportiva' },
                { valor: 'urbana' as DisenoTienda, label: 'Urbana (moda)' },
              ]}
              valor={diseno}
              onChange={setDiseno}
            />
          </Field>
        )}
        {esPlantilla && (
          <Field label="Rubro o industria" ayuda="Las plantillas se agrupan por rubro.">
            <Input
              value={rubro}
              onChange={(e) => setRubro(e.target.value)}
              list="rubros-plantillas"
              placeholder={tipo === 'tienda' ? (urbana ? 'Ej.: Moda urbana' : 'Ej.: Running') : 'Ej.: Hamburguesería'}
            />
            <datalist id="rubros-plantillas">
              {rubros.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </Field>
        )}
        <Field
          label={esPlantilla ? 'Nombre de la plantilla' : 'Marca'}
          ayuda={esPlantilla ? 'Solo para el hub: Claude inventa la marca que se ve en la plantilla.' : undefined}
        >
          <Input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder={
              esPlantilla
                ? tipo === 'tienda'
                  ? 'Ej.: Tienda de running'
                  : 'Ej.: Hamburguesería urbana'
                : urbana
                  ? 'Ej.: Barrio Club'
                  : tipo === 'tienda'
                    ? 'Ej.: Runner Store'
                    : 'Ej.: La Esquina Burger Bar'
            }
          />
        </Field>
        {!esPlantilla && (
          <Field
            label="Carpeta del cliente"
            ayuda={`${w.Carta} queda en su carpeta y en Demos web con su nombre; Claude usa su media (carta física, logo, fotos).`}
          >
            <Select value={cliente} onChange={(e) => elegirCliente(e.target.value)}>
              <option value="">Sin carpeta (solo la marca)</option>
              {prospectos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.empresa || p.nombre}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {!esPlantilla && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Instagram" ayuda="Su identidad: logo, colores y tono.">
              <Input value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="instagram.com/marca o @marca" inputMode="url" />
            </Field>
            <Field label="Web actual" ayuda={`Se toman todos sus ${w.varios}, con precio y foto.`}>
              <Input value={web} onChange={(e) => setWeb(e.target.value)} placeholder="marca.com" inputMode="url" />
            </Field>
          </div>
        )}
        {tipo === 'tienda' ? (
          <Field
            label={plantilla ? 'Estilo o productos extra (opcional)' : 'Productos y estilo (opcional)'}
            ayuda={
              plantilla
                ? 'Con la web cargada, los productos salen de ahí. Sin web, se adaptan los de la plantilla. Acá podés sumar el estilo o productos que no estén en la web: «Buzo verde — 69999 — 70 cm».'
                : 'Uno por línea, con precio y medida si los sabés: «Hyperboost Run blanca — 189999 — 28 cm». Vacío: Claude arma un catálogo típico del rubro. La medida (el lado más largo) es para verlo en tu casa a tamaño real.'
            }
          >
            <Textarea
              rows={plantilla ? 4 : 8}
              value={pedido}
              onChange={(e) => setPedido(e.target.value)}
              placeholder={
                urbana
                  ? 'Marca de ropa urbana, estilo oversize.\nBuzo con capucha verde — 69999 — 70 cm\nCargo negro — 79999 — 105 cm'
                  : 'Tienda de zapatillas de running.\nHyperboost Run blanca y gris — 189999 — 28 cm\nUltraboost negra — 219999 — 29 cm'
              }
            />
          </Field>
        ) : (
          <Field
            label={plantilla ? 'Estilo o platos extra (opcional)' : 'Platos y estilo (opcional)'}
            ayuda={
              plantilla
                ? 'Con la web cargada, los platos salen de ahí. Sin web, se adaptan los de la plantilla. Acá podés sumar el estilo o platos que no estén en la web.'
                : 'Uno por línea, con precio si lo sabés: «Doble cheddar — 9800 — doble medallón, cheddar, panceta». Vacío: Claude arma una carta típica del rubro. También podés contar el estilo (rústico, moderno, de autor…).'
            }
          >
            <Textarea
              rows={plantilla ? 4 : 8}
              value={pedido}
              onChange={(e) => setPedido(e.target.value)}
              placeholder={
                'Hamburguesería con cerveza artesanal, estilo urbano.\nDoble cheddar — 9800\nPapas con cheddar y verdeo — 6500\nIPA de la casa — 4200'
              }
            />
          </Field>
        )}
        <Field label="Moneda">
          <Segmentado opciones={MONEDAS.map((m) => ({ valor: m, label: m }))} valor={moneda} onChange={setMoneda} />
        </Field>
        <Field
          label={tipo === 'tienda' ? 'WhatsApp para las compras (opcional)' : 'WhatsApp para los pedidos (opcional)'}
          ayuda="Con código de país, sin espacios: 5493815551234. Vacío: el botón abre WhatsApp para elegir a quién."
        >
          <Input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} inputMode="tel" placeholder="5493815551234" />
        </Field>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1 size-4 accent-acento" checked={fotos} onChange={(e) => setFotos(e.target.checked)} disabled={!hayFotos} />
          <span>
            <span className="font-semibold">Hacer con IA las fotos de los {w.varios} que no tengan</span>
            <span className="block text-tenue">
              {hayFotos
                ? `Gasta saldo de Hailuo o Runway (una foto por ${w.uno}).`
                : `Falta cargar la clave de Hailuo (MINIMAX_API_KEY) o de Runway en Supabase. Igual podés subir fotos propias de cada ${w.uno}.`}
            </span>
          </span>
        </label>
      </div>
    </Modal>
  )
}
