// Tienda 3D de muebles de demostración (marca inventada "Casa Nido") para grabar el video de muebles y deco.
// Lámparas: modelos hechos por brixx en Meshy. Modelos 3D: GlamVelvetSofa (teñido en verde salvia y arena) y SheenChair de los glTF Sample Assets de Khronos (CC BY 4.0, Wayfair).
// ?p=<id> abre ese producto, como el link del QR al lado del artículo.
import { createRoot } from 'react-dom/client'
import '../../../src/index.css'
import { TiendaVista } from '../../../src/features/cartas/TiendaVista'
import type { CartaPublica } from '../../../src/types/db'
const d = '/material/tienda-muebles/'
const pl = (id: string, categoria: string, nombre: string, descripcion: string, precio: number, medida: number, archivo: string) => ({
  id, categoria, nombre, descripcion, precio, medida, foto: d + archivo + '.jpg', video: null, modelo: d + archivo + '.glb', modelo_ios: null })
const c = {
  nombre: 'Casa Nido', tipo: 'tienda', titulo: 'Casa Nido', subtitulo: 'Muebles para quedarse', moneda: 'ARS', whatsapp: '5493810000000', diseno: 'running',
  paleta: ['#f3eee6', '#e6dfd3', '#5d7a52', '#1d1b17'],
  platos: [
    pl('nube-verde', 'Sillones', 'Sillón Nube Verde', 'Sillón curvo de terciopelo verde salvia, asiento profundo y patas de metal negro con puntas doradas.', 1290000, 219, 'sillon-nube-verde'),
    pl('nube-arena', 'Sillones', 'Sillón Nube Arena', 'El mismo sillón curvo en terciopelo arena, para livings claros.', 1290000, 219, 'sillon-nube-arena'),
    pl('lampara-naranja', 'Iluminación', 'Lámpara Hongo Naranja', 'Lámpara de mesa de resina laqueada naranja, luz cálida y difusa. 34 cm de alto.', 329000, 74, 'lampara-naranja'),
    pl('lampara-vidrio', 'Iluminación', 'Lámpara Hongo de Vidrio', 'Lámpara de mesa de vidrio soplado marmolado, hecha a mano. 35 cm de alto.', 389000, 35, 'lampara-hongo'),
    pl('butaca-mango', 'Butacas', 'Butaca Mango', 'Butaca de terciopelo capitoné color mango con patas de madera maciza.', 489000, 83, 'butaca-mango'),
  ],
} as unknown as CartaPublica
const p = new URLSearchParams(location.search).get('p')
createRoot(document.getElementById('root')!).render(<TiendaVista c={c} inicial={p} />)
