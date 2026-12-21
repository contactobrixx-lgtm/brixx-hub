/**
 * Puente entre el panel de redes (la plantilla de la skill, que queda igual) y el hub, para el panel de brixx en /redes.
 * Se inyecta después del script de la plantilla y reemplaza lo que en el panel de un cliente vive en el navegador:
 * - el calendario y el Plan de contenido muestran la cola real (`redes_publicaciones`, que manda el hub con postMessage);
 * - "Nueva publicación", el "+" del calendario, el formulario del día, editar y Replicar (Publicar ahora / Programar)
 *   le piden al hub que abra su formulario (fotos, texto con Claude, día y hora), que es el que publica solo;
 * - el tilde del Plan no se toca a mano: lo pone Instagram cuando sale;
 * - cada post abierto en grande suma "Editar": se escribe una mejora o corrección y queda en `redes_correcciones`
 *   (el hub manda las de cada post con `correcciones`; las pendientes se ven ahí y se marcan hechas con el tilde).
 * - en el hub no va el fondo de color detrás del contenedor (queda el del hub) y el menú del panel suma Cola y Cambios,
 *   que le piden al hub abrir esas vistas (el hub manda los números con `contadores`);
 * - el marco toma el alto entero del panel (manda `alto`) y scrollea la página del hub; los popups, que son `fixed`,
 *   se ubican en la parte que se ve (el hub manda `pantalla` {top, alto} al scrollear y al cambiar de tamaño).
 * - los posts propuestos llegan "pendientes de aprobación": en grande suman "Aprobar y programar" (`aprobar`), el hub los
 *   pone en la cola para su día a las 19 y manda el estado de cada post (`estados`: programado | publicado).
 * Usa las funciones y variables globales de la plantilla (store, refresh, renderCal…), que comparten el ámbito global.
 */
export const PUENTE = `<script>(function(){
var hub=function(m){m.brixxRedes=1;parent.postMessage(m,'*')};
store={items:[],next:1};
newPost=function(){hub({tipo:'nueva',fecha:sel>=TODAY?sel:TODAY})};
$('newb').onclick=newPost;
$('cplus').onclick=function(){newPost()};
var rp=renderPlan;renderPlan=function(){rp();
  $('pl').querySelectorAll('[data-t]').forEach(function(b){b.onclick=null;b.style.cursor='default';b.title=b.classList.contains('on')?'Publicado':'Se tilda solo cuando sale en Instagram'});
  var g=$('plgo');if(g){g.textContent='Armar una publicación';g.onclick=newPost}};
var rc=renderCal;renderCal=function(){rc();
  $('days').querySelectorAll('.day').forEach(function(b){var its=byDate(b.dataset.d).items.filter(function(x){return x.status!=='Idea'});
    b.querySelectorAll('.thumbs .ph').forEach(function(s,k){var it=its[k];if(it&&it.img)s.innerHTML='<img src="'+it.img+'" alt="">'})})};
var rpa=renderPanel;renderPanel=function(){rpa();
  $('plist').querySelectorAll('[data-edit]').forEach(function(b){var it=store.items.find(function(i){return i.id===+b.dataset.edit});
    if(!it||!it.editable){b.remove();return}b.onclick=function(){closePanel();hub({tipo:'editar',id:it.hubId})}});
  $('plist').querySelectorAll('[data-del]').forEach(function(b){var it=store.items.find(function(i){return i.id===+b.dataset.del});
    if(!it||it.publicando){b.remove();return}b.onclick=function(){hub({tipo:'borrar',id:it.hubId})}})};
$('form').onsubmit=function(e){e.preventDefault();
  var t=$('f-title').value.trim(),st=$('f-status').value;if(!t)return;
  closePanel();hub({tipo:'nueva',idea:t,fecha:$('f-date').value||sel,hora:$('f-time').value,programar:st==='Programado'})};
queueRep=function(i,act,x){var pl=plan(x,i),h=HK[repN][i];
  var d=act==='now'?TODAY:(pl.mode==='sched'?pl.date:nextWd(1));
  hub({tipo:'nueva',idea:h,post:repN,nombre:x.p.name,fecha:d,hora:act==='now'?'':'19:00',programar:true,ahora:act==='now'});closeRep()};
addEventListener('message',function(e){var m=e.data;if(!m||!m.brixxRedes||m.tipo!=='items')return;
  store={items:m.items.map(function(x,k){x.id=k+1;return x}),next:m.items.length+1};refresh()});
var COR={},abierto=false,enviando=false;
var st=document.createElement('style');st.textContent='.medit{padding:0 20px 14px;display:flex;flex-direction:column;gap:8px}.medit:empty{display:none}.medit textarea{width:100%;min-height:84px;resize:vertical;border:1px solid var(--line);border-radius:14px;padding:11px 13px;font:inherit;font-size:13px;background:#fff;outline:none}.medit textarea:focus{border-color:var(--ink)}.medit .fila{display:flex;gap:8px}.medit .fila .btn{flex:1}.medit .cor{display:flex;gap:10px;align-items:flex-start;padding:9px 11px;border-radius:12px;background:rgba(255,255,255,.7);border:1px solid var(--line);font-size:12.5px;line-height:1.4}.medit .cor p{flex:1;margin:0;white-space:pre-wrap}.medit .cor small{display:block;color:var(--mut);font-size:11px;margin-top:2px}.medit .cor button{flex:none;width:28px;height:28px;border-radius:50%;border:1px solid var(--line);background:#fff;color:var(--green);font-size:14px}.medit h6{margin:0;font-size:11px;font-weight:700;color:var(--ink2);letter-spacing:.04em;text-transform:uppercase}';document.head.appendChild(st);
var mf=document.querySelector('#modal .mfoot'),ed=document.createElement('div');ed.className='medit';mf.parentNode.insertBefore(ed,mf);
var eb=document.createElement('button');eb.className='btn';eb.type='button';mf.appendChild(eb);
var ap=document.createElement('button');ap.className='btn p';ap.type='button';mf.appendChild(ap);var aprobando=0;
var es=function(t){return String(t).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};
function pintarEd(){var p=P[cur];if(!p)return;var e=EP(p);
  $('mdate').textContent=e==='pendiente'?'Pendiente de aprobación · propuesto para el '+shortDate(p.date):e==='programado'?'Programado para el '+shortDate(p.date)+' · sale solo':'Publicado el '+shortDate(p.date);
  ap.style.display=e==='pendiente'?'':'none';ap.disabled=aprobando===p.n;ap.textContent=aprobando===p.n?'Programando…':'Aprobar y programar';
  ap.onclick=function(){if(aprobando)return;aprobando=p.n;pintarEd();hub({tipo:'aprobar',post:p.n})};var pend=(COR[p.n]||[]).filter(function(x){return x.estado==='pendiente'});
  eb.textContent=abierto?'Cancelar':(pend.length?'Editar · '+pend.length+' pendiente'+(pend.length>1?'s':''):'Editar');
  var h='';
  if(abierto)h+='<h6>Qué mejorar o corregir</h6><textarea id="edtx" placeholder="Por ejemplo: la portada con una imagen más grande, sin el nombre del cliente…"></textarea><div class="fila"><button class="btn p" id="edok" type="button">'+(enviando?'Guardando…':'Guardar')+'</button></div>';
  if(pend.length)h+='<h6>Pendientes</h6>'+pend.map(function(x){return '<div class="cor"><p>'+es(x.texto)+'<small>'+es(x.por||'')+(x.por?' · ':'')+es(x.fecha)+'</small></p><button type="button" data-hecha="'+x.id+'" title="Marcar hecha">✓</button></div>'}).join('');
  ed.innerHTML=h;
  if(abierto){var tx=$('edtx');tx.focus();$('edok').onclick=function(){var t=tx.value.trim();if(!t||enviando)return;enviando=true;pintarEd();hub({tipo:'correccion',post:p.n,nombre:p.name,texto:t})}}
  ed.querySelectorAll('[data-hecha]').forEach(function(b){b.onclick=function(){b.disabled=true;hub({tipo:'correccion_hecha',id:b.dataset.hecha})}})}
eb.onclick=function(){abierto=!abierto;pintarEd()};
var om=openModal;openModal=function(pi){abierto=false;enviando=false;om(pi);pintarEd()};
addEventListener('message',function(e){var m=e.data;if(!m||!m.brixxRedes)return;
  if(m.tipo==='correcciones'){COR=m.porPost||{};if(cur>=0)pintarEd()}
  else if(m.tipo==='estados'){ESTP=m.estados||{};refresh();if(cur>=0)pintarEd()}
  else if(m.tipo==='aprobado'){aprobando=0;toast(m.ok?'Aprobado: queda programado para su día a las 19.':(m.error||'No se pudo programar'));if(cur>=0)pintarEd()}
  else if(m.tipo==='correccion_guardada'){enviando=false;if(m.ok){abierto=false;toast('Guardado. Queda pendiente en el post hasta que se aplique.')}else toast(m.error||'No se pudo guardar');if(cur>=0)pintarEd()}});
var hs=document.createElement('style');hs.textContent='html,body{background:transparent!important;min-height:0!important}html{scrollbar-width:none;overflow:hidden}::-webkit-scrollbar{display:none}.app{padding:0}body>footer{color:#8b909a!important}:root{--vt:0px;--vh:100vh}.modal{top:var(--vt)!important;bottom:auto!important;height:var(--vh)!important}.mnav{top:calc(var(--vt) + var(--vh) / 2)!important}.toast{top:calc(var(--vt) + var(--vh) - 70px);bottom:auto}.mbox,.rbody,.pmodal .panel{max-height:calc(var(--vh) - 48px)!important}.mimg img{height:min(calc(var(--vh) - 48px),780px)!important}@media(min-width:821px){.mimg video{height:min(calc(var(--vh) - 48px),780px)!important}}@media(max-width:820px){.mbox{max-height:var(--vh)!important}.mimg video{height:min(calc(var(--vh) * .78),calc(100vw * 16 / 9))!important}}.frame{max-width:none;background:linear-gradient(135deg,rgba(255,255,255,.5),rgba(255,255,255,.22)),radial-gradient(900px 520px at 88% 8%,color-mix(in srgb,var(--gold2) 85%,transparent),transparent 70%),radial-gradient(800px 600px at 4% 96%,color-mix(in srgb,var(--gold) 35%,transparent),transparent 70%),linear-gradient(135deg,color-mix(in srgb,var(--cream) 80%,var(--goldd)) 0%,color-mix(in srgb,var(--cream) 70%,var(--gold2)) 45%,color-mix(in srgb,var(--cream) 62%,var(--gold)) 100%);box-shadow:none;backdrop-filter:none}.nav a.hub i{font-style:normal;opacity:.6;margin-left:4px}.nav a.hub.err i{color:#c2412d;opacity:1}';document.head.appendChild(hs);
var nav=$('nav'),VI={};['cola','cambios'].forEach(function(v){var a=document.createElement('a');a.href='#';a.className='hub';a.dataset.vista=v;a.innerHTML=v==='cola'?'Cola<i></i>':'Cambios<i></i>';
  a.onclick=function(e){e.preventDefault();hub({tipo:'vista',vista:v})};nav.appendChild(a);VI[v]=a});
addEventListener('message',function(e){var m=e.data;if(!m||!m.brixxRedes||m.tipo!=='contadores')return;
  VI.cola.querySelector('i').textContent=m.errores?m.errores+' con error':(m.cola?String(m.cola):'');VI.cola.classList.toggle('err',!!m.errores);
  VI.cambios.querySelector('i').textContent=m.cambios?String(m.cambios):''});
var altoAnt=0,medir=function(){var h=Math.ceil(document.body.getBoundingClientRect().height);if(Math.abs(h-altoAnt)>1){altoAnt=h;hub({tipo:'alto',alto:h})}};
new ResizeObserver(medir).observe(document.body);addEventListener('load',medir);
addEventListener('message',function(e){var m=e.data;if(!m||!m.brixxRedes||m.tipo!=='pantalla')return;var s=document.documentElement.style;s.setProperty('--vt',m.top+'px');s.setProperty('--vh',m.alto+'px')});
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href^="#"]');if(!a||a.getAttribute('href')==='#')return;var el=document.getElementById(a.getAttribute('href').slice(1));if(el){e.preventDefault();hub({tipo:'ir',y:el.getBoundingClientRect().top})}},true);
refresh();hub({tipo:'listo'});
})();</script>`
