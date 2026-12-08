import { Fragment } from 'react'

/** "console.anthropic.com → Plans & Billing" (o solo el dominio) en un texto, como link a la página de facturación */
const ANTHROPIC = /console\.anthropic\.com(?:\s*→\s*(?:Plans\s*&\s*Billing|Billing))?/g
const URL_FACTURACION = 'https://console.anthropic.com/settings/billing'

/** Muestra un texto con los links conocidos clickeables (por ahora, cargar crédito de Claude). */
export function ConEnlaces({ texto }: { texto: string }) {
  const partes: (string | { link: string })[] = []
  let desde = 0
  for (const m of texto.matchAll(ANTHROPIC)) {
    partes.push(texto.slice(desde, m.index), { link: m[0] })
    desde = (m.index ?? 0) + m[0].length
  }
  if (!desde) return <>{texto}</>
  partes.push(texto.slice(desde))
  return (
    <>
      {partes.map((p, i) =>
        typeof p === 'string' ? (
          <Fragment key={i}>{p}</Fragment>
        ) : (
          <a
            key={i}
            href={URL_FACTURACION}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="font-semibold underline underline-offset-2 hover:opacity-80"
          >
            {p.link}
          </a>
        ),
      )}
    </>
  )
}
