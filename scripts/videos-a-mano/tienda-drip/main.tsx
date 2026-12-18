import { createRoot } from 'react-dom/client'
import '../../../src/index.css'
import { TiendaUrbana } from '../../../src/features/cartas/TiendaUrbana'
import type { CartaPublica } from '../../../src/types/db'
const d = '/material/tienda-drip/'
// ?marca=… cambia el nombre de la tienda (para los videos de demo con una marca inventada)
const marca = new URLSearchParams(location.search).get('marca') || 'Drip Store'
const pl = (id: string, categoria: string, nombre: string, descripcion: string, precio: number, medida: number, foto: string, modelo: string | null) => ({
  id, categoria, nombre, descripcion, precio, medida, foto: d + foto, video: null,
  modelo: modelo ? d + modelo + '.glb' : null, modelo_ios: modelo ? d + modelo + '.usdz' : null })
const c = {
  nombre: marca, tipo: 'tienda', titulo: marca, subtitulo: 'Invierno en paño', moneda: 'ARS', whatsapp: '5493810000000', diseno: 'urbana',
  paleta: ['#eee8df', '#e3dbcf', '#8a2424', '#1b1512'],
  platos: [
    pl('drip-bolso-chateau', 'Bolsos', 'Bolso de Viaje Château', 'Bolso de cuero grabado con monograma, bordes y manijas bordó, correa regulable y parches bordados de viaje.', 219000, 50, 'bolso-chateau.jpg', 'bolso-chateau'),
    pl('drip-campera-rayada', 'Camperas', 'Campera Harrington Rayada', 'Paño de lana con raya diplomática, cuello camisero, cierre metálico y bolsillos de ojal. Calce corto y amplio.', 189000, 62, 'campera-rayada.jpg', 'campera-rayada'),
    pl('drip-pantalon-sastrero', 'Pantalones', 'Pantalón Sastrero Amplio', 'Mismo paño rayado que la campera, con dos pinzas al frente y pierna ancha que cae recta hasta el zapato.', 129000, 105, 'pantalon-sastrero.jpg', null),
    pl('drip-tapado', 'Abrigos', 'Tapado Pied de Poule', 'Tapado largo de lana en pied de poule marrón, solapa clásica, tres botones y presillas en los puños.', 289000, 98, 'tapado-pied-de-poule.jpg', 'tapado-pied-de-poule'),
    pl('drip-puffer-cuadros', 'Camperas', 'Campera Inflable Príncipe de Gales', 'Inflable de paño a cuadros marrón con línea azul, capucha alta, cierre metálico y puños de punto. Calce corto y amplio.', 249000, 80, 'puffer-cuadros.jpg', 'puffer-cuadros'),
  ],
  looks: [
    { id: 'l1', nombre: 'Conjunto rayado', foto: d + 'look-conjunto-rayado.jpg', productos: ['drip-campera-rayada', 'drip-pantalon-sastrero'] },
    { id: 'l2', nombre: 'Tapado y pinzas', foto: d + 'look-tapado.jpg', productos: ['drip-tapado', 'drip-pantalon-sastrero'] },
    { id: 'l3', nombre: 'Sastrero', foto: d + 'look-sastrero.jpg', productos: ['drip-pantalon-sastrero'] },
    { id: 'l4', nombre: 'Inflable y pinzas', foto: d + 'look-puffer.jpg', productos: ['drip-puffer-cuadros', 'drip-pantalon-sastrero'] },
    { id: 'l5', nombre: 'De viaje', foto: d + 'look-bolso.jpg', productos: ['drip-bolso-chateau'] },
  ],
} as unknown as CartaPublica
createRoot(document.getElementById('root')!).render(<TiendaUrbana c={c} />)
