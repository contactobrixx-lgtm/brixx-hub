import { useCallback, useEffect, useState } from 'react'
import { Check, Link2, Loader2, Pause, Play, Plus, Trash2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import type { EstudioCuenta } from '../../types/db'
import { Button } from '../../components/ui/Button'
import { BotonIcono } from '../../components/ui/BotonIcono'
import { Field, Input } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'

/**
 * Cuentas de prueba del panel de redes (0097): cada una es un link /estudio/<clave> que se le manda a un creador de
 * contenido para que arme sub-paneles para él y sus clientes. Acá solo se crean, se pausan y se borran: lo que arma
 * cada cuenta no se muestra (solo cuántos paneles usó).
 */
export function CuentasPrueba({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  const [cuentas, setCuentas] = useState<(EstudioCuenta & { usados: number })[]>([])
  const [cargando, setCargando] = useState(true)
  const [nombre, setNombre] = useState('')
  const [tope, setTope] = useState('10')
  const [error, setError] = useState<string | null>(null)
  const [creando, setCreando] = useState(false)

  const leer = useCallback(async () => {
    const [{ data: c }, { data: p }] = await Promise.all([
      supabase.from('estudio_cuentas').select('*').order('created_at', { ascending: false }),
      supabase.from('paneles_redes').select('cuenta_id').not('cuenta_id', 'is', null),
    ])
    const usados = new Map<string, number>()
    for (const x of (p ?? []) as { cuenta_id: string }[]) usados.set(x.cuenta_id, (usados.get(x.cuenta_id) ?? 0) + 1)
    setCuentas(((c ?? []) as EstudioCuenta[]).map((x) => ({ ...x, usados: usados.get(x.id) ?? 0 })))
    setCargando(false)
  }, [])

  useEffect(() => {
    if (abierto) void leer()
  }, [abierto, leer])

  const crear = async () => {
    setCreando(true)
    setError(null)
    const { error: e } = await supabase.from('estudio_cuentas').insert({ nombre: nombre.trim(), tope: Math.min(200, Math.max(1, Number(tope) || 10)) })
    setCreando(false)
    if (e) return setError(e.message)
    setNombre('')
    await leer()
  }
  const cambiar = async (id: string, datos: Partial<EstudioCuenta>) => {
    const { error: e } = await supabase.from('estudio_cuentas').update(datos).eq('id', id)
    if (e) setError(e.message)
    await leer()
  }
  const borrar = async (id: string) => {
    const { error: e } = await supabase.from('estudio_cuentas').delete().eq('id', id)
    if (e) setError(e.message)
    await leer()
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo="Cuentas de prueba" subtitulo="Un link para que un creador arme paneles para él y sus clientes.">
      <div className="flex flex-col gap-5">
        <div className="flex items-end gap-2">
          <Field label="Nombre" className="min-w-0 flex-1">
            <Input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Creador o agencia" />
          </Field>
          <Field label="Paneles" className="w-20">
            <Input value={tope} onChange={(e) => setTope(e.target.value)} inputMode="numeric" />
          </Field>
          <Button onClick={crear} disabled={!nombre.trim() || creando} size="icono" aria-label="Crear la cuenta" title="Crear la cuenta">
            {creando ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
          </Button>
        </div>
        {error && <p className="text-sm text-peligro">{error}</p>}
        {cargando ? (
          <Loader2 className="mx-auto size-5 animate-spin text-tenue" />
        ) : cuentas.length === 0 ? (
          <p className="text-sm text-tenue">Todavía no hay cuentas.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-borde">
            {cuentas.map((c) => (
              <Fila key={c.id} c={c} onCambiar={(d) => cambiar(c.id, d)} onBorrar={() => borrar(c.id)} />
            ))}
          </ul>
        )}
      </div>
    </Modal>
  )
}

function Fila({ c, onCambiar, onBorrar }: { c: EstudioCuenta & { usados: number }; onCambiar: (d: Partial<EstudioCuenta>) => void; onBorrar: () => void }) {
  const [copiado, setCopiado] = useState(false)
  const [borrando, setBorrando] = useState(false)
  const link = `${window.location.origin}/estudio/${c.clave}`
  return (
    <li className="flex items-center gap-2 py-2.5">
      <div className="min-w-0 flex-1">
        <p className={c.activa ? 'truncate font-semibold' : 'truncate font-semibold text-tenue'}>{c.nombre}</p>
        <p className="text-[13px] text-tenue">
          {c.usados} de {c.tope} paneles{c.activa ? '' : ' · pausada'}
        </p>
      </div>
      <BotonIcono
        nombre={copiado ? 'Link copiado' : 'Copiar el link para mandarle'}
        tono={copiado ? 'ok' : 'acento'}
        onClick={async () => {
          await navigator.clipboard.writeText(link)
          setCopiado(true)
          setTimeout(() => setCopiado(false), 1800)
        }}
      >
        {copiado ? <Check className="size-4" /> : <Link2 className="size-4" />}
      </BotonIcono>
      <BotonIcono nombre={c.activa ? 'Pausar' : 'Reactivar'} tono="tenue" onClick={() => onCambiar({ activa: !c.activa })}>
        {c.activa ? <Pause className="size-4" /> : <Play className="size-4" />}
      </BotonIcono>
      <BotonIcono
        nombre={borrando ? 'Tocá otra vez: borra la cuenta y sus paneles' : 'Borrar'}
        tono={borrando ? 'peligro' : 'tenue'}
        onClick={() => (borrando ? onBorrar() : (setBorrando(true), setTimeout(() => setBorrando(false), 3000)))}
      >
        <Trash2 className="size-4" />
      </BotonIcono>
    </li>
  )
}
