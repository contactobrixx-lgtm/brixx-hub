/**
 * Descarga la propuesta como un PDF de verdad (sin pasar por el diálogo de imprimir, que en muchas compus no ofrece
 * "Guardar como PDF" a mano): cada hoja A4 (`.hoja` de PropuestaImprimible) se dibuja como imagen nítida con las
 * fuentes del hub y va a una página del PDF. Los links (el video, el WhatsApp del cierre) quedan tocables encima.
 * Mientras se arma, la propuesta va como al imprimir (`.capturando`: sin zoom, sin el reproductor, con la imagen
 * del video). Las librerías se cargan recién al tocar Descargar.
 */
const A4 = { w: 210, h: 297 }

export async function descargarPropuestaPdf(raiz: HTMLElement, nombreArchivo: string, alAvanzar?: (hecho: number, total: number) => void) {
  const [{ domToJpeg }, { jsPDF }] = await Promise.all([import('modern-screenshot'), import('jspdf')])
  const hojas = [...raiz.querySelectorAll<HTMLElement>('.hoja')]
  if (!hojas.length) throw new Error('No encontré las hojas de la propuesta.')
  raiz.classList.add('capturando')
  // Que las hojas se vuelvan a medir sin el zoom de la pantalla (UnaHoja ajusta el contenido al alto de la hoja)
  window.dispatchEvent(new Event('resize'))
  await document.fonts.ready
  await new Promise((r) => setTimeout(r, 250))
  try {
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true })
    for (const [i, hoja] of hojas.entries()) {
      alAvanzar?.(i, hojas.length)
      const caja = hoja.getBoundingClientRect()
      const imagen = await domToJpeg(hoja, { scale: 2, quality: 0.9 })
      if (i) pdf.addPage()
      pdf.addImage(imagen, 'JPEG', 0, 0, A4.w, A4.h, undefined, 'FAST')
      // Los links de la hoja, en el mismo lugar
      const mm = A4.w / caja.width
      for (const a of hoja.querySelectorAll<HTMLAnchorElement>('a[href^="http"]')) {
        const r = a.getBoundingClientRect()
        if (!r.width || !r.height) continue
        pdf.link((r.left - caja.left) * mm, (r.top - caja.top) * mm, r.width * mm, r.height * mm, { url: a.href })
      }
    }
    alAvanzar?.(hojas.length, hojas.length)
    pdf.save(nombreArchivo)
  } finally {
    raiz.classList.remove('capturando')
    window.dispatchEvent(new Event('resize'))
  }
}

/** "Propuesta Nueve Accesorios - brixx.pdf" (sin caracteres que los sistemas no aceptan en un nombre de archivo) */
export const nombrePdfPropuesta = (cliente: string) => `Propuesta ${cliente.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'brixx'} - brixx.pdf`
