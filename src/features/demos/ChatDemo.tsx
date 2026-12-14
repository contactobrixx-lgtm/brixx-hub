import { useEffect, useRef, useState } from 'react'
import type { ContenidoDemo } from '../../types/db'

type Chat = NonNullable<ContenidoDemo['chat']>

/**
 * Charlas de ejemplo del bot de WhatsApp dentro de un celular: una pestaña por conversación y los mensajes van
 * apareciendo como en la app (con "escribiendo…" antes de cada respuesta) cuando el bloque entra en pantalla.
 * Con movimiento reducido se ven todos de una.
 */
export function ChatDemo({ chat }: { chat: Chat }) {
  const [elegida, setElegida] = useState(0)
  const [vistos, setVistos] = useState(0)
  const [visible, setVisible] = useState(false)
  const caja = useRef<HTMLDivElement>(null)
  const lista = useRef<HTMLDivElement>(null)
  const conv = chat.conversaciones[elegida] ?? chat.conversaciones[0]
  const mensajes = conv?.mensajes ?? []
  const quieto = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  useEffect(() => {
    const el = caja.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setVisible(true), { threshold: 0.3 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  // Arranca de cero al cambiar de conversación y suma un mensaje por vez
  useEffect(() => setVistos(quieto ? mensajes.length : 0), [elegida, quieto, mensajes.length])
  useEffect(() => {
    if (!visible || vistos >= mensajes.length) return
    const siguiente = mensajes[vistos]
    const t = window.setTimeout(() => setVistos((v) => v + 1), vistos === 0 ? 400 : siguiente.de === 'cliente' ? 1100 : 1500)
    return () => window.clearTimeout(t)
  }, [visible, vistos, mensajes])
  useEffect(() => {
    const el = lista.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: quieto ? 'auto' : 'smooth' })
  }, [vistos, quieto])

  const escribiendo = visible && vistos < mensajes.length && mensajes[vistos]?.de !== 'cliente' && vistos > 0
  const hora = (i: number) => `10:${String(12 + i).padStart(2, '0')}`

  return (
    <div className="demo-chat" ref={caja}>
      {chat.conversaciones.length > 1 && (
        <div className="demo-chat-tabs" role="tablist">
          {chat.conversaciones.map((c, i) => (
            <button key={c.titulo + i} type="button" role="tab" aria-selected={i === elegida} className={i === elegida ? 'activa' : ''} onClick={() => setElegida(i)}>
              {c.titulo}
            </button>
          ))}
        </div>
      )}
      <div className="demo-celular">
        <div className="demo-celular-barra">
          <span className="demo-celular-avatar">{chat.contacto.trim().charAt(0).toUpperCase()}</span>
          <b>{chat.contacto}</b>
        </div>
        <div className="demo-celular-chat" ref={lista} aria-live="polite">
          {mensajes.slice(0, vistos).map((m, i) => (
            <div key={i} className={`demo-burbuja ${m.de === 'cliente' ? 'propia' : m.de}`}>
              {m.texto}
              <small>{hora(i)}{m.de === 'cliente' && <span className="demo-tildes">✓✓</span>}</small>
            </div>
          ))}
          {escribiendo && (
            <div className="demo-burbuja bot demo-escribiendo" aria-hidden>
              <i />
              <i />
              <i />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
