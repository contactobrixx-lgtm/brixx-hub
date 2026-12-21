import { createRoot } from 'react-dom/client'
import '@src/features/demos/demo.css'
import { Recorrido } from '@src/features/demos/Recorrido'
const D='/material/demo-sauna-valli/'
const m=(path:string,video?:string)=>({path,video,nombre:'',ancho:720,alto:900,de:'socio'} as any)
const pasos=[
 {titulo:'Il disegno',texto:'Tutto parte da un foglio: proporzioni pensate per il calore e per stare comodi in sei.',m:m(D+'progetto.jpg'),video:null,efecto:'dibujo'},
 {titulo:'Prende forma',texto:'Larice, vetro temperato e una struttura leggera su ruote: il disegno diventa una sauna vera.',m:m(D+'recorrido/armata.jpg',D+'recorrido/armata.mp4'),video:D+'recorrido/armata.mp4',efecto:'grietas',scrub:true,origen:'50% 45%',materiales:true},
 {titulo:'Dentro',texto:"Stufa a legna, luce calda e una vetrata sul paesaggio. Un'ora solo per voi: quando arrivate è già calda.",m:m(D+'recorrido/dentro.jpg',D+'recorrido/dentro.mp4'),video:D+'recorrido/dentro.mp4',efecto:'entrar',scrub:true},
 {titulo:'In montagna',texto:"La portiamo dove c'è silenzio: neve, lago e un tuffo tra un giro e l'altro.",m:m(D+'esterno.jpg',D+'esterno.mp4'),video:D+'esterno.mp4',efecto:'alejar',origen:'64% 56%'},
 {titulo:'Valle dopo valle',texto:'Ogni due settimane si sposta in una valle nuova: guarda dove si trova oggi e dove andrà.',m:m(D+'esterno.jpg',D+'esterno.mp4'),video:D+'esterno.mp4',efecto:'viaje'},
] as any
const paradas=[{nombre:'Lago Verney · La Thuile',detalle:"Valle d'Aosta · 2.088 m",estado:'ahora',fechas:'fino al 16 dic'},{nombre:'Valnontey · Cogne',detalle:'Gran Paradiso · 1.666 m',estado:'proximo',fechas:'17–30 dic'},{nombre:'Zermatt',detalle:'Svizzera · 1.608 m',estado:'pronto',fechas:'da gennaio'}]
createRoot(document.getElementById('r')!).render(
 <div className="demo" style={{'--d-primario':'#0e1a16','--d-acento':'#b98b54','--d-fondo':'#f4efe6','--d-texto':'#1c2420'} as any} lang="it">
  <div style={{height:'40vh'}}/>
  <Recorrido n="01" titulo="Dal disegno alla montagna." texto="Disegnata da un architetto, costruita per viaggiare: così nasce la sauna e così arriva fino a te." pasos={pasos} etiquetas={['Larice','Pietra locale','Vetro temperato','Stufa a legna','Su ruote']} color="#b98b54" paradas={paradas} estados={{ahora:'Ora qui',proximo:'Prossima',pronto:'Presto'}}/>
  <div style={{height:'100vh'}}/>
 </div>)
