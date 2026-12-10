-- =====================================================================
-- Brixx Hub — 0040: revisión del cliente en las demos armadas + una sola landing de Sauna Valli
--
-- - demos_armadas.token_revision: link aparte (/r/<token>) que se le manda al cliente para
--   revisar la demo: la ve, sube fotos o videos y deja notas; Claude la mejora sola.
-- - demos_armadas.revisiones: cada cambio pedido (socio o cliente) con sus notas, links y
--   material. demos_armadas.versiones: el contenido anterior a cada cambio, para volver atrás
--   (el hub no lo lee: solo la función).
-- - Bucket "demos": además de imágenes, videos (mp4, mov, webm). Los socios pueden subir
--   material en video ({demo}/m-…); lo del cliente lo sube con un permiso firmado de la función.
-- - demo_revision(token): lo que ve el cliente en su link de revisión (sin sesión).
-- - Sauna Valli: la landing hecha a mano pasa a ser una demo armada (mismo diseño para todas,
--   se actualiza con el material). La ficha de la 0037 apunta a /d/<token> y la página vieja
--   redirige ahí. Su material de referencia queda en public/material/demo-sauna-valli/.
-- Idempotente.
-- =====================================================================

alter table public.demos_armadas add column if not exists token_revision uuid not null default gen_random_uuid();
alter table public.demos_armadas add column if not exists revisiones jsonb not null default '[]'::jsonb;
alter table public.demos_armadas add column if not exists versiones jsonb not null default '[]'::jsonb;
create unique index if not exists demos_armadas_token_revision on public.demos_armadas (token_revision);

update storage.buckets
   set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm']
 where id = 'demos';

drop policy if exists "demos_material_subir" on storage.objects;
create policy "demos_material_subir" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'demos' and public.es_miembro() and name ~ '^[0-9a-f-]{36}/m-[0-9a-z-]+\.(jpg|jpeg|png|webp|mp4|mov|webm)$');

-- Lo que ve el cliente en su link de revisión: la demo (aunque se esté rehaciendo) y sus pedidos
create or replace function public.demo_revision(t uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'titulo', d.titulo,
    'estado', d.estado,
    'contenido', d.contenido,
    'material', coalesce(d.material, '[]'::jsonb),
    'videos', coalesce((select jsonb_agg(v) from jsonb_array_elements(d.videos) v where v ->> 'estado' = 'listo'), '[]'::jsonb),
    'revisiones', coalesce((select jsonb_agg(r - 'material') from jsonb_array_elements(d.revisiones) r where r ->> 'autor' = 'cliente'), '[]'::jsonb),
    'token_publico', d.token_publico,
    'actualizada', d.updated_at
  )
  from public.demos_armadas d
  where t is not null and d.token_revision = t and d.contenido is not null
$$;

revoke all on function public.demo_revision(uuid) from public;
grant execute on function public.demo_revision(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Sauna Valli como demo armada (una sola landing)
-- ---------------------------------------------------------------------
do $$
declare
  p_id uuid;
  sol text;
  d_id uuid;
  f_id uuid;
  ficha_vieja uuid;
  v_contenido jsonb := $json${"idioma":"it","titulo":"Sauna Valli · Mappa e prenotazioni","marca":{"nombre":"Valli","eslogan":"Sauna mobile · Alpi"},"paleta":{"primario":"#0e1a16","acento":"#b98b54","fondo":"#f4efe6","texto":"#1c2420"},"estilo":"montana","hero":{"titulo":"Il calore del legno, ovunque sia la montagna.","subtitulo":"Una sauna progettata da un architetto, su ruote, che ogni due settimane si sposta in una valle nuova. Guarda dove si trova oggi, scegli la tua ora e arriva: è già calda.","pastillas":["Sauna a legna","Valle d'Aosta","Fino a 6 persone"],"boton_principal":"Prenota la tua ora","boton_secundario":"Dove si trova oggi"},"textos":{"reservar":"Prenota","ver_mapa":"Vedi la mappa","elegir_dia":"Giorno","cuanto_tiempo":"Quanto tempo?","a_que_hora":"A che ora inizi?","ocupado":"occupato","personas":"Persone","extras":"Vuoi aggiungere qualcosa?","continuar":"Continua","atras":"Indietro","metodo_pago":"Come vuoi pagare?","pagar":"Paga","procesando":"Pagamento in corso…","confirmado":"Prenotazione confermata","que_sigue":"Cosa succede adesso","nueva_reserva":"Nuova prenotazione","total":"Totale","aviso_demo":"Demo preparata da brixx per Alessandro Valli · luoghi, prezzi e disponibilità d'esempio · immagini di riferimento · nessun pagamento reale","como_llegar":"Come arrivare","abrir_maps":"Apri in Google Maps","ahora":"Qui ora","proximo":"Prossima tappa","pronto":"Presto","hora":"ora","horas":"ore","hasta":"fino alle","tu_reserva":"Il tuo turno","por_persona":"a persona","consultar":"su richiesta","tarjeta":"Carta","numero_tarjeta":"Numero della carta","vencimiento":"Scadenza","telefono":"Il tuo WhatsApp"},"mapa":{"titulo":"Oggi la sauna è qui.","texto":"Si sposta tra le valli. Sulla mappa vedi dove si trova adesso e dove andrà nelle prossime settimane: scegli il posto e prenota.","lugares":[{"nombre":"Lago Verney · La Thuile","detalle":"Valle d'Aosta · 2.088 m","lat":45.6869,"lng":6.8786,"estado":"ahora","fechas":"fino al 16 dic","como_llegar":"Parcheggio al Colle del Piccolo San Bernardo, poi 10 minuti a piedi."},{"nombre":"Valnontey · Cogne","detalle":"Gran Paradiso · 1.666 m","lat":45.59,"lng":7.3405,"estado":"proximo","fechas":"17–30 dic","como_llegar":"Parcheggio di Valnontey, 5 minuti a piedi."},{"nombre":"Zermatt","detalle":"Svizzera · 1.608 m","lat":46.0207,"lng":7.7491,"estado":"pronto","fechas":"da gennaio","como_llegar":"Prossimamente."}]},"reservas":{"titulo":"Scegli il giorno e l'ora.","texto":"La sauna è tutta per il tuo gruppo. Prima del primo turno la scaldiamo per un'ora: per questo quella fascia è riservata al riscaldamento.","duraciones":[1,2,3],"desde":9,"hasta":21,"preparacion":{"etiqueta":"riscaldamento","explicacion":"La scaldiamo un'ora prima"},"precio":60,"moneda":"EUR","precio_por":"grupo","capacidad":6,"extras":[{"nombre":"Telo e ciabatte","detalle":"per ognuno","precio":5,"por_persona":true},{"nombre":"Tisana e frutta","detalle":"per il gruppo","precio":8,"por_persona":false},{"nombre":"Profumi per la stufa (pino e betulla)","detalle":"per il gruppo","precio":6,"por_persona":false}],"metodos_pago":["Carta","PayPal","Revolut"],"despues":["Ti arriva su WhatsApp la posizione esatta","Accendiamo la stufa un'ora prima","Due ore prima ricevi il codice di accesso"],"mensaje_whatsapp":"Ciao! 🔥 La tua sauna è confermata. Qui la posizione: maps.app/…"},"catalogo":null,"pasos":{"titulo":"Arrivi, entri, ti rilassi.","items":[{"titulo":"Prenoti online","texto":"Scegli posto, giorno e ora. Paghi con carta, PayPal o Revolut."},{"titulo":"Ricevi tutto su WhatsApp","texto":"Conferma, posizione esatta e come arrivare. Due ore prima, il codice per entrare."},{"titulo":"La trovi già calda","texto":"Accendiamo la stufa un'ora prima del tuo turno."},{"titulo":"Se cambia posto, ti avvisiamo","texto":"Le date di ogni tappa sono sulla mappa; se qualcosa cambia, ti scriviamo noi."}]},"preguntas":{"titulo":"Domande frequenti.","items":[{"pregunta":"Cosa devo portare?","respuesta":"Costume e voglia di stare bene. Teli e ciabatte li puoi aggiungere alla prenotazione."},{"pregunta":"Come entro nella sauna?","respuesta":"Due ore prima del turno ti mandiamo su WhatsApp il codice della cassetta con la chiave e le istruzioni di accesso."},{"pregunta":"E se la sauna cambia posto?","respuesta":"Le date di ogni posizione sono sulla mappa. Se qualcosa cambia ti scriviamo noi e puoi spostare o annullare gratis."},{"pregunta":"Posso annullare?","respuesta":"Sì, gratis fino a 24 ore prima. Dopo, puoi spostare la prenotazione a un altro giorno."}]},"contacto":{"titulo":"Una domanda prima di prenotare?","texto":"Scrivici su WhatsApp: ti rispondiamo noi, di solito in pochi minuti.","boton":"Scrivici su WhatsApp"},"numeros":[{"valor":"6","etiqueta":"persone, tutta per voi"},{"valor":"85°","etiqueta":"stufa a legna"},{"valor":"2","etiqueta":"settimane in ogni valle"}],"secciones":[{"titulo":"Un'ora tutta vostra, dentro la montagna.","texto":"Legno di larice, pietra, luce calda e una grande vetrata sul paesaggio. Arrivi, ti cambi e la sauna ti aspetta già a temperatura.","puntos":[{"titulo":"Sempre privata","texto":"Ogni turno è solo per il tuo gruppo, fino a sei persone."},{"titulo":"Già calda quando arrivi","texto":"Accendiamo la stufa a legna un'ora prima del tuo turno."},{"titulo":"Neve, lago, silenzio","texto":"Tra un giro e l'altro, un tuffo nella neve o nel lago e una tisana calda."}],"etiquetas":[],"indice":1,"path":"/material/demo-sauna-valli/interno.jpg"},{"titulo":"Disegnata da un architetto, costruita per viaggiare.","texto":"Ogni dettaglio nasce dal disegno: proporzioni pensate per il calore, materiali naturali che invecchiano bene e una struttura leggera che si sposta da una valle all'altra senza perdere niente.","puntos":[],"etiquetas":["Larice","Pietra locale","Vetro temperato","Stufa a legna","Su ruote"],"indice":2,"path":"/material/demo-sauna-valli/progetto.jpg"}],"portada":0,"portada_path":"/material/demo-sauna-valli/esterno.jpg","galeria_titulo":"","galeria":[]}$json$::jsonb;
  v_material jsonb := $json$[{"path":"/material/demo-sauna-valli/esterno.jpg","video":"/material/demo-sauna-valli/esterno.mp4","nombre":"Esterno (riferimento)","ancho":720,"alto":1280,"de":"socio"},{"path":"/material/demo-sauna-valli/interno.jpg","video":"/material/demo-sauna-valli/interno.mp4","nombre":"Interno (riferimento, 8HAUS)","ancho":720,"alto":1280,"de":"socio"},{"path":"/material/demo-sauna-valli/progetto.jpg","nombre":"Render di progetto (riferimento)","ancho":414,"alto":470,"de":"socio"}]$json$::jsonb;
  -- Fijo: así la página vieja (/material/demo-sauna-valli.html) puede redirigir al link nuevo
  v_token uuid := '8d123aff-b0fc-4659-aa8a-cea6f3de17be';
begin
  select id into p_id from public.prospectos
   where lower(coalesce(nombre, '')) like '%alessandro%valli%' or lower(coalesce(empresa, '')) like '%sauna valli%'
   order by created_at limit 1;
  if p_id is null then
    return;
  end if;

  -- La solución de la carpeta de la que sale (la del mapa y las reservas), así la muestra el botón de la carpeta
  select s ->> 'solucion' into sol
    from public.prospectos p, jsonb_array_elements(coalesce(p.sintesis -> 'soluciones', '[]'::jsonb)) s
   where p.id = p_id and (s ->> 'solucion') ilike '%mapa%' and (s ->> 'solucion') ilike '%reserv%'
   limit 1;
  sol := coalesce(sol, 'Sitio con mapa de la ubicación actual de cada sauna, calendario y reserva por hora con margen de calentamiento');

  select id into d_id from public.demos_armadas where token_publico = v_token;
  if d_id is null then
    select id into d_id from public.demos_armadas where prospecto_id = p_id and solucion = sol order by created_at desc limit 1;
  end if;

  select id into f_id from public.fichas where url = '/material/demo-sauna-valli.html' or url = '/d/' || v_token::text limit 1;

  if d_id is null then
    insert into public.demos_armadas (prospecto_id, solucion, servicio, titulo, estado, contenido, token_publico, ficha_id, pedido_por, material)
    values (p_id, sol, 'Plataforma web de reservas con mapa', 'Sauna Valli · Mappa e prenotazioni', 'lista', v_contenido, v_token, f_id, 'brixx', v_material);
  elsif not exists (select 1 from public.demos_armadas where id = d_id and token_publico = v_token) then
    select ficha_id into ficha_vieja from public.demos_armadas where id = d_id;
    -- Ya había una demo armada para esa solución: toma el contenido de la landing hecha a mano
    -- (la versión anterior queda guardada para volver atrás)
    update public.demos_armadas d
       set versiones = d.versiones || case when d.contenido is null then '[]'::jsonb
                         else jsonb_build_array(jsonb_build_object('revision_id', 'antes-0040', 'contenido', d.contenido)) end,
           contenido = v_contenido, material = v_material, token_publico = v_token, estado = 'lista', error = null,
           titulo = 'Sauna Valli · Mappa e prenotazioni',
           ficha_id = coalesce(f_id, d.ficha_id)
     where d.id = d_id;
    -- Su ficha propia sobra: queda una sola, la de la 0037
    if f_id is not null and ficha_vieja is not null and ficha_vieja <> f_id then
      delete from public.fichas where id = ficha_vieja;
    end if;
  end if;

  if f_id is not null then
    update public.fichas
       set url = '/d/' || v_token::text,
           cliente = coalesce(cliente, 'Alessandro Valli'),
           descripcion = 'Landing premium en italiano para la sauna móvil de Alessandro: videos del exterior y el interior, el proyecto, mapa con dónde está hoy y sus próximas paradas, reserva por hora con calentamiento y pago (de mentira). Se actualiza con el material que suben los socios o el cliente desde su link de revisión.'
     where id = f_id;
  end if;
end
$$;
