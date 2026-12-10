/**
 * Prepara lo que se sube como material de una demo (lo usan el hub y el link de revisión del cliente):
 * - una imagen se achica a JPEG de hasta 1600 px (pesa poco y Claude la lee bien);
 * - un video se sube tal cual y además se saca su primer cuadro como JPEG: es lo que mira Claude y el póster en la página.
 */
export interface ArchivoListo {
  imagen: Blob
  ancho: number
  alto: number
  /** Si es un video: el archivo original y su extensión */
  video?: File
  ext?: string
  nombre: string
}

/** Tope de cada video (el del bucket) */
export const MAX_VIDEO_MB = 50

const aJpeg = (fuente: CanvasImageSource, ancho: number, alto: number) => {
  const escala = Math.min(1, 1600 / Math.max(ancho, alto))
  const lienzo = document.createElement('canvas')
  lienzo.width = Math.round(ancho * escala)
  lienzo.height = Math.round(alto * escala)
  lienzo.getContext('2d')!.drawImage(fuente, 0, 0, lienzo.width, lienzo.height)
  return new Promise<{ imagen: Blob; ancho: number; alto: number }>((ok, mal) =>
    lienzo.toBlob((b) => (b ? ok({ imagen: b, ancho: lienzo.width, alto: lienzo.height }) : mal(new Error('No se pudo leer el archivo.'))), 'image/jpeg', 0.86),
  )
}

/** Un cuadro del video (al segundo, o al 10% si es corto) */
async function cuadroDeVideo(archivo: File) {
  const url = URL.createObjectURL(archivo)
  try {
    const v = document.createElement('video')
    v.muted = true
    v.playsInline = true
    v.preload = 'auto'
    v.src = url
    await new Promise<void>((ok, mal) => {
      v.onloadedmetadata = () => ok()
      v.onerror = () => mal(new Error(`No se pudo abrir el video "${archivo.name}" (probá con MP4).`))
    })
    await new Promise<void>((ok) => {
      v.onseeked = () => ok()
      v.currentTime = Math.min(1, (v.duration || 1) * 0.1)
    })
    return await aJpeg(v, v.videoWidth, v.videoHeight)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export const nombreSinExtension = (n: string) => n.replace(/\.[^.]+$/, '').slice(0, 80)

export async function prepararArchivo(archivo: File): Promise<ArchivoListo> {
  const nombre = nombreSinExtension(archivo.name)
  if (archivo.type.startsWith('video/') || /\.(mp4|mov|webm)$/i.test(archivo.name)) {
    if (archivo.size > MAX_VIDEO_MB * 1024 * 1024) throw new Error(`"${archivo.name}" pesa más de ${MAX_VIDEO_MB} MB.`)
    const ext = (archivo.name.match(/\.(mp4|mov|webm)$/i)?.[1] ?? (archivo.type.includes('quicktime') ? 'mov' : archivo.type.includes('webm') ? 'webm' : 'mp4')).toLowerCase()
    return { ...(await cuadroDeVideo(archivo)), video: archivo, ext, nombre }
  }
  if (!archivo.type.startsWith('image/')) throw new Error(`"${archivo.name}" no es una foto ni un video.`)
  const bitmap = await createImageBitmap(archivo)
  return { ...(await aJpeg(bitmap, bitmap.width, bitmap.height)), nombre }
}

export const tipoVideo = (ext: string) => (ext === 'mov' ? 'video/quicktime' : ext === 'webm' ? 'video/webm' : 'video/mp4')
