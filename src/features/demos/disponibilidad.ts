/**
 * Disponibilidad de ejemplo de las reservas de una demo (no hay base: es siempre la misma para el mismo día).
 * La usan la barra de la portada (calendario + horarios) y el módulo de reservas, así coinciden.
 * Algunos días están completos (sin ningún turno libre); los demás tienen 3 turnos ya tomados.
 */
export const DIAS_RESERVA = 30

export function diasReserva(): Date[] {
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  return Array.from({ length: DIAS_RESERVA }, (_, i) => new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + i))
}

/** Turnos (horas de inicio) ya tomados ese día */
export function turnosOcupados(fecha: Date, desde: number, hasta: number): Set<number> {
  const s = new Set<number>()
  const hoy = new Date()
  const esHoy = fecha.toDateString() === hoy.toDateString()
  // Un día de cada tanto, completo (hoy nunca, así siempre hay algo para probar)
  if (!esHoy && (fecha.getDate() * 31 + fecha.getMonth() * 17) % 6 === 2) {
    for (let h = desde; h < hasta; h++) s.add(h)
    return s
  }
  const semilla = fecha.getDate() * 7 + fecha.getMonth() * 13
  const rango = Math.max(1, hasta - desde)
  for (let i = 0; i < 3; i++) s.add(desde + ((semilla * (i + 3)) % rango))
  return s
}

/** ¿Se puede empezar a las h y quedarse `durac` horas? */
export function horaLibre(h: number, durac: number, ocupados: Set<number>, hasta: number) {
  for (let k = 0; k < durac; k++) if (h + k >= hasta || ocupados.has(h + k)) return false
  return true
}

/** El día no tiene ningún turno libre para esa duración */
export function diaCompleto(fecha: Date, desde: number, hasta: number, durac: number) {
  const oc = turnosOcupados(fecha, desde, hasta)
  for (let h = desde; h < hasta; h++) if (horaLibre(h, durac, oc, hasta)) return false
  return true
}
