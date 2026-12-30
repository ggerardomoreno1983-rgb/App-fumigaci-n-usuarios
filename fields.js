// "Equipo limpiado e inspeccionado" es una casilla; "ALL" marca todas las variedades.
(function(){
const box=$('equipment');
const native=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'checked');
// Los reportes anteriores traían texto: se conserva y la casilla aparece marcada.
let text='';
Object.defineProperty(box,'value',{get:()=>native.get.call(box)?(text||'✓'):'',set:v=>{text=v&&v!=='✓'?String(v):'';native.set.call(box,!!v)}});
$('appform').addEventListener('reset',()=>text='');
document.addEventListener('change',e=>{
 const x=e.target;if(x.name!=='variety'&&x.name!=='or-variety')return;
 const all=[...document.querySelectorAll('input[name="'+x.name+'"]')];
 if(x.value==='ALL')all.forEach(v=>v.checked=x.checked);
 else if(!x.checked)all.find(v=>v.value==='ALL').checked=false;
});
})();
