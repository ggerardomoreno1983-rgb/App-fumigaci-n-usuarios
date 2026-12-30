// Borrador del reporte: se guarda solo mientras se llena y se recupera al volver a abrir.
(function(){
const KEY='vergerDraft';
const read=()=>{try{return JSON.parse(localStorage.getItem(KEY))}catch(e){return null}};
const drop=()=>{try{localStorage.removeItem(KEY)}catch(e){}};
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify({at:Date.now(),data:values()}))}catch(e){}};
const later=()=>setTimeout(save,0);
const form=$('appform');
['input','change'].forEach(type=>form.addEventListener(type,later));
// Botones como "Modificar orden" o las sugerencias cambian el reporte sin escribir.
form.addEventListener('click',e=>{const b=e.target.closest('button');if(b&&(b.id==='modifyOrder'||!b.closest('.actions')))later()});
const wrap=(name,fn)=>{const f=window[name];if(f)window[name]=fn(f)};
wrap('startOrderReport',f=>o=>{f(o);save()});
wrap('newReport',f=>()=>{f();drop()});
wrap('saveReport',f=>()=>{const named=!!$('operator').value.trim();f();if(named)setTimeout(drop,0)});
wrap('sendReport',f=>async o=>{const sent=await f(o);if(sent&&read()?.data.id===o.id)drop();return sent});
addEventListener('load',()=>{
 const draft=read();if(!draft)return;
 // Si lo último que se hacía era una orden, esa pantalla tiene prioridad.
 if(window.orderDraftTime?.()>draft.at)return;
 applyValues(draft.data);document.querySelector('#ordersPanel')?.classList.add('hidden');showForm();
 $('status').textContent=tr('Se recuperó tu reporte','Your report was restored');
});
})();
