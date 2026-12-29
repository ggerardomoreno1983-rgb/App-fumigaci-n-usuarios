// Avisos propios de la app. Los del navegador muestran la dirección del sitio ("... dice").
(function(){
let queue=Promise.resolve();
function open(message,kind){
 const run=()=>new Promise(resolve=>{
  const d=document.createElement('dialog');d.className='app-dialog no-print';
  d.style.cssText='width:min(90vw,380px);max-height:85vh;overflow:auto;border:0;border-radius:14px;padding:18px;box-shadow:0 10px 40px #0005;color:#172019';
  const add=(tag,text,css,parent=d)=>{const el=document.createElement(tag);el.textContent=text;el.style.cssText=css;parent.appendChild(el);return el};
  add('h2','Verger Thompson','margin:0 0 10px;font-size:17px;color:#183b2b');
  add('p',message,'margin:0;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere');
  let input=null;
  if(kind==='prompt'){input=add('input','','width:100%;margin-top:12px;padding:10px;border:1px solid #aab5ac;border-radius:6px;font:inherit;font-size:16px');input.autocomplete='off';input.autocapitalize='off'}
  const row=add('div','','display:flex;gap:8px;justify-content:flex-end;margin-top:16px');
  let answer=kind==='prompt'?null:false;
  const button=(text,light,fn)=>{const b=add('button',text,'min-width:96px;min-height:44px;padding:10px 14px;border:0;border-radius:8px;font:inherit;font-weight:bold;cursor:pointer;'+(light?'background:#e5ece7;color:#183b2b':'background:#183b2b;color:#fff'),row);b.type='button';b.onclick=fn;return b};
  if(kind!=='alert')button(tr('Cancelar','Cancel'),true,()=>d.close()).dataset.role='cancel';
  const ok=button(tr('Aceptar','OK'),false,()=>{answer=input?input.value:true;d.close()});ok.dataset.role='ok';
  if(input)input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();ok.click()}};
  d.addEventListener('close',()=>{d.remove();resolve(answer)});
  document.body.appendChild(d);d.showModal();(input||ok).focus();
 });
 return queue=queue.then(run,run);
}
window.uiAlert=m=>open(m,'alert');
window.uiConfirm=m=>open(m,'confirm');
window.uiPrompt=m=>open(m,'prompt');
})();
