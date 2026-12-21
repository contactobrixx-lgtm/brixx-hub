/**
 * Puente entre el panel de redes (la plantilla de la skill, que queda igual) y el hub, para el panel de brixx en /redes.
 * Se inyecta después del script de la plantilla y reemplaza lo que en el panel de un cliente vive en el navegador:
 * - el calendario y el Plan de contenido muestran la cola real (`redes_publicaciones`, que manda el hub con postMessage);
 * - "Nueva publicación", el "+" del calendario, el formulario del día, editar y Replicar (Publicar ahora / Programar)
 *   le piden al hub que abra su formulario (fotos, texto con Claude, día y hora), que es el que publica solo;
 * - el tilde del Plan no se toca a mano: lo pone Instagram cuando sale.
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
refresh();hub({tipo:'listo'});
})();</script>`
