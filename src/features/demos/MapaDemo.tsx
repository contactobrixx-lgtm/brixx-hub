import { useEffect, useRef, useState } from 'react'
import { LngLatBounds, Map as MapaGL, Marker, NavigationControl, setWorkerUrl, type StyleSpecification } from 'maplibre-gl'
import urlWorker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { EstiloDemo, LugarDemo, TextosDemo } from '../../types/db'

setWorkerUrl(urlWorker)

/** Mapa base sin clave: topográfico para la montaña (OpenTopoMap), urbano para el resto (CARTO Voyager) */
function estiloBase(estilo: EstiloDemo): StyleSpecification {
  const topo = estilo === 'montana'
  return {
    version: 8,
    sources: {
      base: {
        type: 'raster',
        tiles: topo
          ? ['a', 'b', 'c'].map((s) => `https://${s}.tile.opentopomap.org/{z}/{x}/{y}.png`)
          : ['a', 'b', 'c', 'd'].map((s) => `https://${s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png`),
        tileSize: 256,
        maxzoom: topo ? 16 : 19,
        attribution: topo ? '© OpenStreetMap · © OpenTopoMap (CC-BY-SA)' : '© OpenStreetMap · © CARTO',
      },
    },
    layers: [{ id: 'base', type: 'raster', source: 'base' }],
  }
}

/** Mapa de la demo: los lugares (ahora / próximo / pronto) con su lista al lado; tocar uno vuela hasta ahí */
export default function MapaDemo({ lugares, textos, estilo }: { lugares: LugarDemo[]; textos: TextosDemo; estilo: EstiloDemo }) {
  const caja = useRef<HTMLDivElement>(null)
  const mapa = useRef<MapaGL | null>(null)
  const [elegido, setElegido] = useState(0)
  const validos = lugares.filter((l) => Number.isFinite(l.lat) && Number.isFinite(l.lng))

  useEffect(() => {
    if (!caja.current || !validos.length) return
    const m = new MapaGL({ container: caja.current, style: estiloBase(estilo), center: [validos[0].lng, validos[0].lat], zoom: 9, attributionControl: { compact: true }, cooperativeGestures: true })
    m.addControl(new NavigationControl({ showCompass: false }), 'top-left')
    validos.forEach((l, i) => {
      const el = document.createElement('button')
      el.className = `demo-perno demo-perno-${l.estado}`
      el.setAttribute('aria-label', l.nombre)
      el.onclick = () => setElegido(i)
      new Marker({ element: el }).setLngLat([l.lng, l.lat]).addTo(m)
    })
    if (validos.length > 1) {
      const b = new LngLatBounds()
      validos.forEach((l) => b.extend([l.lng, l.lat]))
      m.fitBounds(b, { padding: 70, maxZoom: 12, duration: 0 })
    }
    mapa.current = m
    return () => m.remove()
    // Los lugares no cambian mientras la demo está abierta
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estilo])

  const elegir = (i: number) => {
    setElegido(i)
    const l = validos[i]
    mapa.current?.flyTo({ center: [l.lng, l.lat], zoom: l.estado === 'pronto' ? 11 : 13, duration: 1200 })
  }
  const l = validos[elegido]
  const etiqueta = { ahora: textos.ahora, proximo: textos.proximo, pronto: textos.pronto }

  return (
    <div className="demo-mapa">
      <div ref={caja} className="demo-mapa-lienzo" />
      <div className="demo-lugares">
        {validos.map((x, i) => (
          <button key={x.nombre} className={`demo-lugar ${i === elegido ? 'elegido' : ''}`} onClick={() => elegir(i)}>
            <span className="demo-lugar-fila">
              <b>{x.nombre}</b>
              <span className={`demo-chip demo-chip-${x.estado}`}>{etiqueta[x.estado]}</span>
            </span>
            <small>
              {x.detalle}
              {x.fechas ? ` · ${x.fechas}` : ''}
            </small>
          </button>
        ))}
        {l && (
          <div className="demo-llegar">
            <b>
              {textos.como_llegar} · {l.nombre}
            </b>
            <p>{l.como_llegar}</p>
            <a href={`https://www.google.com/maps/dir/?api=1&destination=${l.lat},${l.lng}`} target="_blank" rel="noreferrer">
              {textos.abrir_maps} →
            </a>
          </div>
        )}
      </div>
    </div>
  )
}
