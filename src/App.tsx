import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { RequireAuth } from './auth/RequireAuth'
import { AppLayout } from './components/layout/AppLayout'
import { LoginPage } from './pages/LoginPage'
import { NuevaClavePage } from './pages/NuevaClavePage'
import { FichasPage } from './pages/FichasPage'
import { ContenidoPage } from './pages/ContenidoPage'
import { HerramientasPage } from './pages/HerramientasPage'
import { VisorPage } from './pages/VisorPage'
import { ClientesPage } from './pages/ClientesPage'
import { ClientePage } from './pages/ClientePage'
import { VideoPage } from './pages/VideoPage'
import { PipelinePage } from './pages/PipelinePage'
import { InicioPage } from './pages/InicioPage'
import { CotizacionImprimiblePage } from './pages/CotizacionImprimiblePage'
import { GrabarPage } from './pages/GrabarPage'
import { GrabacionesPage } from './pages/GrabacionesPage'
import { GrabacionPage } from './pages/GrabacionPage'
import { JarvisPage } from './pages/JarvisPage'
import { AgentesPage } from './pages/AgentesPage'
import { CampanaImprimiblePage } from './pages/CampanaImprimiblePage'
import { PropuestaPublicaPage } from './pages/PropuestaPublicaPage'
import { DemoPublicaPage } from './pages/DemoPublicaPage'
import { PanelRedesPage } from './pages/PanelRedesPage'
import { EstudioRedesPage } from './pages/EstudioRedesPage'
import { RedesPage } from './pages/RedesPage'
import { RevisionDemoPage } from './pages/RevisionDemoPage'
import { CartasPage } from './pages/CartasPage'
import { CartaPage } from './pages/CartaPage'
import { CartaPublicaPage } from './pages/CartaPublicaPage'
import { supabaseConfigurado } from './lib/supabase'


/** Calendario y Finanzas ahora viven en Inicio: los links viejos (con su query) bajan a esa parte */
function HaciaInicio({ seccion }: { seccion: 'agenda' | 'finanzas' }) {
  const { search } = useLocation()
  return <Navigate to={`/inicio${search}#${seccion}`} replace />
}

export default function App() {
  if (!supabaseConfigurado) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center">
        <div className="max-w-md">
          <h1 className="text-lg font-semibold">Falta configurar Supabase</h1>
          <p className="mt-2 text-sm text-suave">
            Definí <code className="text-acento-texto">VITE_SUPABASE_URL</code> y <code className="text-acento-texto">VITE_SUPABASE_ANON_KEY</code> en las
            variables de entorno (en Vercel: Settings → Environment Variables) y volvé a desplegar.
          </p>
        </div>
      </div>
    )
  }

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      {/* Propuesta para el cliente: pública, con su link (sin iniciar sesión) */}
      <Route path="/p/:token" element={<PropuestaPublicaPage />} />
      <Route path="/d/:token" element={<DemoPublicaPage />} />
      <Route path="/c/:token" element={<CartaPublicaPage />} />
      <Route path="/r/:clave" element={<RevisionDemoPage />} />
      {/* Panel de redes de una marca (Estudio de contenido con IA): público, con su link */}
      <Route path="/redes/:token" element={<PanelRedesPage />} />
      {/* Portal de prueba del panel de redes (cuenta de un creador): público, con su clave */}
      <Route path="/estudio/:clave" element={<EstudioRedesPage />} />
      <Route
        path="/nueva-clave"
        element={
          <RequireAuth>
            <NuevaClavePage />
          </RequireAuth>
        }
      />
      <Route
        path="/ver/:id"
        element={
          <RequireAuth>
            <VisorPage />
          </RequireAuth>
        }
      />
      <Route
        path="/cotizaciones/:id/imprimir"
        element={
          <RequireAuth>
            <CotizacionImprimiblePage />
          </RequireAuth>
        }
      />
      <Route
        path="/informes/:id/campana"
        element={
          <RequireAuth>
            <CampanaImprimiblePage />
          </RequireAuth>
        }
      />
      <Route
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route path="/inicio" element={<InicioPage />} />
        <Route path="/jarvis" element={<JarvisPage />} />
        <Route path="/agentes" element={<AgentesPage />} />
        <Route path="/redes" element={<RedesPage />} />
        <Route path="/calendario" element={<HaciaInicio seccion="agenda" />} />
        <Route path="/grabar" element={<GrabarPage />} />
        <Route path="/grabaciones" element={<GrabacionesPage />} />
        <Route path="/grabaciones/:id" element={<GrabacionPage />} />
        <Route path="/propuestas" element={<APropuestas />} />
        <Route path="/cotizador" element={<APropuestas />} />
        <Route path="/finanzas" element={<HaciaInicio seccion="finanzas" />} />
        <Route path="/sistemas" element={<FichasPage seccion="sistema" />} />
        <Route path="/demos" element={<FichasPage seccion="demo" />} />
        <Route path="/herramientas" element={<HerramientasPage />} />
        <Route path="/contenido" element={<ContenidoPage />} />
        <Route path="/cartas" element={<CartasPage />} />
        <Route path="/cartas/:id" element={<CartaPage />} />
        <Route path="/pipeline" element={<PipelinePage />} />
        <Route path="/clientes" element={<ClientesPage />} />
        <Route path="/clientes/:id" element={<ClientePage />} />
        <Route path="/videos/:id" element={<VideoPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/jarvis" replace />} />
    </Routes>
  )
}

/** /propuestas (y /cotizador) pasó al final de Inicio: los links viejos (con ?abrir=, ?nueva= o ?vista=servicios) siguen andando */
function APropuestas() {
  const q = new URLSearchParams(useLocation().search)
  if (q.get('vista') === 'servicios') {
    q.delete('vista')
    q.set('propuestas', 'servicios')
  }
  const s = q.toString()
  return <Navigate to={`/inicio${s ? `?${s}` : ''}#propuestas`} replace />
}
