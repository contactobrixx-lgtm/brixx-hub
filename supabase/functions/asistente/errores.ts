// Errores legibles: el error de Anthropic (u otro) traducido a algo que se entienda y que diga qué hacer.
// Lo usan todas las funciones al guardar o devolver un error (informes, análisis, videos, demos, misiones…).

/** Texto del error, con los de Anthropic traducidos (saldo, sobrecarga, clave, tráfico). */
export function textoError(e: unknown): string {
  const crudo = e instanceof Error ? e.message : String(e)
  return traducirError(crudo, (e as { status?: number })?.status)
}

/** Igual que `textoError`, sobre un texto ya guardado. */
export function traducirError(crudo: string, status?: number): string {
  const t = crudo ?? ''
  if (/credit balance|purchase credits|plans\s*&\s*billing/i.test(t))
    return 'Se terminó el crédito de Claude (la cuenta de Anthropic). Cargalo en console.anthropic.com → Plans & Billing y volvé a probar.'
  if (/overloaded_error/i.test(t) || status === 529) return 'Claude (Anthropic) está sobrecargado en este momento. Probá de nuevo en unos minutos.'
  if (/rate_limit_error/i.test(t) || status === 429) return 'Claude (Anthropic) está con mucho tráfico. Probá de nuevo en un minuto.'
  if (/authentication_error|invalid x-api-key/i.test(t) || status === 401)
    return 'La clave de Anthropic no es válida. Revisá el secret ANTHROPIC_API_KEY en Supabase.'
  return t
}
