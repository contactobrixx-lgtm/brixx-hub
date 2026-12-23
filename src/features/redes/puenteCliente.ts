/**
 * Puente del panel de un cliente cuando brixx le arma el contenido (0106): se inyecta después del script de la plantilla
 * y convierte el panel en el lugar donde aprueba. Le habla a la página que lo muestra (PanelRedesPage) con postMessage:
 * - cada pieza propuesta (post con `pieza`) suma "Aprobar" y "Pedir un cambio"; al responder pasa sola a la siguiente;
 * - arriba, un aviso con cuántas le quedan por revisar;
 * - "Nueva publicación", el "+" y Replicar pasan a ser una idea que le llega a brixx (nada queda solo en el navegador);
 * - sin publicaciones leídas de Instagram no van Análisis, Próxima acción ni Servicios (no hay datos reales que mostrar).
 * Usa las funciones y variables globales de la plantilla (P, ESTP, refresh, openModal…).
 */
export const PUENTE_CLIENTE = `<script>(function(){
var X=window.__CONTENIDO||{},pagina=function(m){m.brixxCliente=1;parent.postMessage(m,'*')};
store={items:[],next:1};
var es=function(t){return String(t==null?'':t).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};
var E=function(p){return p.pestado||''},falta=function(p){return p.pieza&&E(p)==='propuesta'};
var porRevisar=function(){return P.filter(falta).sort(function(a,b){return a.date===b.date?String(a.hora||'').localeCompare(b.hora||''):a.date<b.date?-1:1})};
var conIg=X.demo||P.some(function(p){return!p.pieza});
var st=document.createElement('style');
st.textContent='.avc{display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;margin:18px 0 22px;padding:16px 20px;border-radius:22px;background:var(--ink);color:#fff}.avc b{font-size:17px;font-weight:600}.avc span{font-size:13px;opacity:.75;flex:1 1 220px}.avc button{border:0;border-radius:999px;background:#fff;color:#111;padding:11px 20px;font:inherit;font-weight:600;font-size:13.5px;cursor:pointer}.avc.ok{background:rgba(255,255,255,.72);color:var(--ink)}'
+'.rcl{padding:0 20px 14px;display:flex;flex-direction:column;gap:8px}.rcl:empty{display:none}.rcl p{margin:0;font-size:13px;line-height:1.45}.rcl .pd{padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.75);border:1px solid var(--line);white-space:pre-wrap}.rcl .pd small{display:block;color:var(--mut);font-size:11px;margin-bottom:2px}.rcl textarea,.idea textarea{width:100%;min-height:92px;resize:vertical;border:1px solid var(--line);border-radius:14px;padding:11px 13px;font:inherit;font-size:16px;background:#fff;outline:none;color:var(--ink)}.rcl textarea:focus,.idea textarea:focus{border-color:var(--ink)}.rcl .er,.idea .er{color:#b3261e}'
+'.idea{position:fixed;inset:0;z-index:90;display:none;place-items:center;padding:18px;background:rgba(10,12,18,.55)}.idea.on{display:grid}.idea>div{width:min(460px,100%);border-radius:24px;background:#fff;color:var(--ink);padding:22px;display:flex;flex-direction:column;gap:12px}.idea h3{margin:0;font-size:20px;font-weight:600}.idea p{margin:0;font-size:13.5px;color:var(--ink2)}.idea .fila{display:flex;gap:8px}.idea .fila .btn{flex:1}'
+(conIg?'':'#analisis,#nav a[href="#analisis"],article:has(>.ringw),#bigs .bn:nth-child(2){display:none!important}article:has(>#pl){grid-column:span 6}@media(max-width:1100px){article:has(>#pl){grid-column:span 12}}');
document.head.appendChild(st);

/* aviso de arriba */
var av=document.createElement('div');$('resumen').parentNode.insertBefore(av,$('resumen'));
function aviso(){var n=porRevisar().length,hay=P.some(function(p){return p.pieza});av.className='avc'+(n?'':' ok');av.style.display=hay?'':'none';
  av.innerHTML=(n?'<b>'+(n===1?'Tenés 1 publicación para revisar':'Tenés '+n+' publicaciones para revisar')+'</b>':'<b>Está todo revisado</b>')
   +'<span>'+(X.demo?'Es una demostración: lo que toques acá no se guarda ni se publica.':n?'Aprobalas o pedí un cambio. Nada sale sin tu ok.':'Te avisamos cuando haya publicaciones nuevas.')+'</span>'+(n?'<button type="button">Revisar</button>':'');
  var b=av.querySelector('button');if(b)b.onclick=function(){openModal(P.indexOf(porRevisar()[0]))}}

/* la publicación en grande */
var mf=document.querySelector('#modal .mfoot'),cj=document.createElement('div');cj.className='rcl';mf.parentNode.insertBefore(cj,mf);
var ok=document.createElement('button'),cb=document.createElement('button');ok.type=cb.type='button';ok.className='btn p';cb.className='btn';mf.insertBefore(cb,mf.firstChild);mf.insertBefore(ok,cb);
var escribe=false,manda=false,borrador='',er='';
function pintar(){var p=P[cur];if(!p)return;var e=E(p),dia=shortDate(p.date)+(p.hora?', '+p.hora:'');
  $('mcopy').className=p.pieza?'btn':'btn p';
  if(!p.pieza){cj.innerHTML='';ok.style.display=cb.style.display='none';return}
  $('mname').textContent=p.name+' · '+dia;
  $('mdate').textContent=e==='propuesta'?'Para revisar · propuesta para el '+dia:e==='cambios'?'Pediste un cambio':e==='publicada'?'Publicada el '+dia:'Aprobada para el '+dia;
  ok.style.display=e==='propuesta'&&!escribe?'':'none';cb.style.display=e==='publicada'?'none':'';
  ok.disabled=cb.disabled=manda;ok.textContent=manda&&!escribe?'Aprobando…':'Aprobar';
  cb.className=escribe?'btn p':'btn';cb.textContent=escribe?(manda?'Enviando…':'Enviar el pedido'):e==='cambios'?'Cambiar el pedido':'Pedir un cambio';
  cj.innerHTML=(e==='cambios'&&!escribe?'<p class="pd"><small>Tu pedido</small>'+es(p.pedido)+'</p>':'')
   +(escribe?'<textarea id="rctx" maxlength="2000" placeholder="Contanos qué cambiarías: el texto, una foto, el día…"></textarea>':'')+(er?'<p class="er">'+es(er)+'</p>':'');
  if(escribe){var t=$('rctx');t.value=borrador;t.oninput=function(){borrador=t.value};if(!manda)t.focus()}}
function mandar(r,t){manda=true;er='';pintar();pagina({tipo:'responder',pieza:P[cur].pieza,respuesta:r,texto:t||''})}
ok.onclick=function(){if(!manda)mandar('aprobar')};
cb.onclick=function(){if(manda)return;if(!escribe){escribe=true;borrador=E(P[cur])==='cambios'?P[cur].pedido||'':'';er='';pintar();return}
  if(!borrador.trim()){er='Contanos qué querés cambiar.';pintar();return}mandar('cambios',borrador.trim())};
var om=openModal;openModal=function(i){if(manda)return;escribe=false;borrador=er='';om(i);pintar()};
var cm=closeModal;closeModal=function(){if(!manda)cm()};$('mclose').onclick=function(){closeModal()};

/* calendario: tocar un día abre lo que hay */
var rc=renderCal;renderCal=function(){rc();$('days').querySelectorAll('.day').forEach(function(b){b.onclick=function(){var x=byDate(b.dataset.d).pubs;selectDay(b.dataset.d);
  if(x.length)openModal(P.indexOf(x.find(falta)||x[0]))}})};

/* plan: lo que viene y las ideas */
renderPlan=function(){var it=P.filter(function(p){return p.pieza}).sort(function(a,b){return a.date<b.date?-1:a.date>b.date?1:0}),h=it.filter(function(p){return E(p)==='publicada'}).length,
   v=it.filter(function(p){return E(p)!=='publicada'}),NE={propuesta:'Para revisar',cambios:'Cambio pedido',aprobada:'Aprobada'};
  $('pcnt').innerHTML=h+'<small>/'+it.length+'</small>';$('pnext').textContent=v.length?'Próxima: '+fmtS(v[0].date)+(v[0].hora?' · '+v[0].hora:''):'';
  $('pl').innerHTML=v.map(function(p){return '<div class="pi"><span class="ic">'+ICON_IMG+'</span><div class="tx" data-p="'+P.indexOf(p)+'"><b>'+es(p.hook)+'</b><small>'+shortDate(p.date)+' · '+NE[E(p)]+'</small></div></div>'}).join('')
   +(X.ideas||[]).map(function(t){return '<div class="pi"><span class="ic">'+ICON_IMG+'</span><div class="tx" style="cursor:default"><b>'+es(t)+'</b><small>Tu idea · la estamos viendo</small></div></div>'}).join('')
   ||'<p class="em">No hay publicaciones pendientes.</p>';
  $('pl').querySelectorAll('[data-p]').forEach(function(t){t.onclick=function(){openModal(+t.dataset.p)}})};
var rh=renderHero;renderHero=function(){rh();var b=$('bigs').lastElementChild,n=P.filter(function(p){return p.pieza&&E(p)!=='publicada'}).length;if(b)b.querySelector('.n').textContent=n};

/* ideas */
var id=document.createElement('div');id.className='idea';id.innerHTML='<div role="dialog" aria-modal="true" aria-label="Proponer una idea"><h3>Proponer una idea</h3><p>Contanos qué te gustaría publicar: un producto, una promo, una fecha. La armamos y te la mostramos acá para que la apruebes.</p><textarea maxlength="1000" aria-label="Tu idea"></textarea><p class="er"></p><div class="fila"><button type="button" class="btn">Cancelar</button><button type="button" class="btn p">Enviar la idea</button></div></div>';document.body.appendChild(id);
var it=id.querySelector('textarea'),ie=id.querySelector('.er'),ib=id.querySelectorAll('button'),ult='',yendo=false;
function idea(t){it.value=t||'';ie.textContent='';id.classList.add('on');it.focus()}
function cerrarIdea(){if(!yendo)id.classList.remove('on')}
ib[0].onclick=cerrarIdea;id.onclick=function(e){if(e.target===id)cerrarIdea()};
ib[1].onclick=function(){if(yendo)return;ult=it.value.trim();if(!ult){ie.textContent='Contanos la idea.';return}yendo=true;ib[1].textContent='Enviando…';ie.textContent='';pagina({tipo:'idea',texto:ult})};
document.addEventListener('keydown',function(e){if(e.key==='Escape')cerrarIdea()});
newPost=function(){idea()};$('newb').onclick=newPost;$('newb').lastChild.textContent='Proponer una idea';$('cplus').onclick=newPost;$('cplus').title='Proponer una idea';
var or=openRep;openRep=function(n){or(n);var g=$('rbody').querySelector('.gnote');if(g)g.textContent='Tres maneras nuevas de contar lo mismo. Elegí una y la armamos.';
  $('rbody').querySelectorAll('.hk').forEach(function(h,i){var r=h.querySelector('.rec'),b=h.querySelector('.bt');if(r)r.remove();b.innerHTML='<button type="button" class="btn p">Pedir esta publicación</button>';
   b.firstChild.onclick=function(){var t=HK[n][i];closeRep();idea(t)}})};

addEventListener('message',function(e){var m=e.data;if(e.source!==parent||!m||!m.brixxCliente)return;
  if(m.tipo==='respondida'){manda=false;var p=P.find(function(x){return x.pieza===m.pieza});
    if(m.error){er=m.error;pintar();return}
    p.pestado=m.estado;p.pedido=m.pedido||'';if(m.date)p.date=m.date;if(m.hora)p.hora=m.hora;ESTP[p.n]=m.panel;escribe=false;borrador='';refresh();aviso();
    var s=porRevisar()[0];toast(m.estado==='aprobada'?'Aprobada para el '+shortDate(p.date)+'.':'Listo, recibimos tu pedido.');
    if(s)openModal(P.indexOf(s));else closeModal()}
  else if(m.tipo==='idea_enviada'){yendo=false;ib[1].textContent='Enviar la idea';if(m.error){ie.textContent=m.error;return}
    (X.ideas=X.ideas||[]).push(ult);id.classList.remove('on');renderPlan();toast('Recibimos tu idea. Cuando esté lista la vas a ver acá.')}});
P.forEach(function(p){if(p.pieza)ESTP[p.n]=p.estado||'publicado'});
var pr=porRevisar()[0]||P.filter(function(p){return p.pieza&&E(p)!=='publicada'})[0];if(pr){var d0=parse(pr.date);view={y:d0.getFullYear(),m:d0.getMonth()}}
refresh();aviso();
})();</script>`
