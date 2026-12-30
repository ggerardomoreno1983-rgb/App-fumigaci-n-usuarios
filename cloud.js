// Usuarios y órdenes en línea. El maestro crea; cada usuario recibe las suyas.
(function(){
const VARS=['PAU','JERSEY','LOBO','MC','SP','CORT','EMP','SUN','GALA','ALL'];
const FIELDS=[['orchard','Huerta','Orchard'],['date','Fecha de aplicación','Application date','date'],['author','Elaboró la orden','Order prepared by'],['block','Bloque a tratar','Block to treat'],['tractor','Tractor','Tractor'],['sprinkler','Modelo de aspersor','Sprayer model'],['hatank','HA / TANK','HA / TANK'],['calibration','Calibración y chorros','Calibration and nozzles','area'],['water','Fuente de agua','Water source'],['notes','Instrucciones','Instructions','area']];
const t=tr;
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const cfg=window.VERGER_CONFIG||{};
const ready=!!(cfg.url&&cfg.key&&window.supabase);
const db=ready?supabase.createClient(cfg.url,cfg.key):null;
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}};
const write=(k,v)=>{try{v===null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const saved=read('vuCache',null);
let me=saved?.me||null,users=saved?.users||[],orders=saved?.orders||[],view={name:'list'},offline=false,first=false,filter='all';
const cache=()=>write('vuCache',me&&{me,users,orders});
const forget=()=>{me=null;users=[];orders=[];filter='all';cache()};

const panel=document.createElement('section');panel.id='ordersPanel';panel.className='panel hidden no-print';
document.querySelector('main').insertBefore(panel,$('paper'));
const navBtn=document.createElement('button');navBtn.id='ordersBtn';navBtn.type='button';navBtn.onclick=()=>{show({name:'list'});refresh()};
document.querySelector('nav').insertBefore(navBtn,$('langToggle'));

// Maestro y usuarios de órdenes tienen los mismos permisos.
const isManager=()=>me&&(me.role==='master'||me.role==='orders');
const roleName=r=>r==='master'?t('Maestro','Master'):r==='orders'?t('Usuario de órdenes','Order user'):t('Fumigador','Applicator');
const nameOf=id=>(users.find(u=>u.id===id)||(me&&me.id===id?me:{})).name||'';
const full=rec=>({...rec.data,operator:nameOf(rec.assigned_to)||rec.worker_name||'',variety:rec.data.variety||[],products:rec.data.products||[]});
const queue=()=>read('vuDoneQueue',[]);
// Lo marcado sin conexión se muestra ya como hecho.
const isDone=rec=>{const q=queue().find(x=>x.id===rec.id&&x.seen===rec.updated_at);return q?q.done:!!rec.completed_at};

const reportOf=rec=>queue().find(x=>x.id===rec.id)?.report||rec.report||null;
const reportButton=(rec,secondary)=>button(t('Ver reporte','View report'),()=>window.previewPDF(reportOf(rec)),secondary);

async function flush(userId){
 for(const q of queue()){
  if(q.user!==userId)continue;
  const r=await db.rpc('complete_order',{order_id:q.id,done:q.done,seen:q.seen,...(q.report?{report:q.report}:{})});
  if(r.error)throw r.error;
  write('vuDoneQueue',queue().filter(x=>x.key!==q.key));
 }
}
function mark(rec,done,report){
 // Un reporte que aún no se envía no se pierde si la orden vuelve a cambiar de estado.
 const waiting=report||queue().find(x=>x.id===rec.id)?.report;
 write('vuDoneQueue',[...queue().filter(x=>x.id!==rec.id),{id:rec.id,seen:rec.updated_at,done,user:me.id,report:waiting,key:Date.now()+Math.random()}]);
 refresh();
}
// La llama el reporte al compartirse. El identificador lleva la versión de la orden.
window.orderDone=(key,report)=>{
 const [id,seen]=String(key||'').split('|');
 if(me&&orders.some(o=>o.id===id&&o.assigned_to===me.id))mark({id,updated_at:seen},true,report);
};

async function ask(body){
 const r=await db.functions.invoke('usuarios',{body});
 if(!r.error)return r.data;
 let code='';try{code=(await r.error.context.json()).error}catch(e){}
 throw new Error(code||r.error.message);
}
const problem=e=>{const m=String(e?.message||e);
 return /different|same_password/i.test(m)?t('La contraseña nueva debe ser distinta de la actual.','The new password must be different from the current one.')
 :/already|registered|exists/i.test(m)?t('Ese usuario ya está dado de alta.','That user is already registered.')
 :/password/i.test(m)?t('La contraseña no se aceptó. Usa 8 caracteres o más.','The password was not accepted. Use 8 or more characters.')
 :/username|email/i.test(m)?USER_HELP()
 :t('No se pudo completar. Revisa tu conexión.','Could not complete. Check your connection.')};

const DOMAIN='@usuarios.invalid';
const slug=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/[\s.]+/g,'.').replace(/^\.|\.$/g,'');
// Las cuentas anteriores entran con su correo.
const toEmail=v=>v.includes('@')?v.trim().toLowerCase():slug(v)+DOMAIN;
const userOf=u=>u.email.replace(DOMAIN,'');
const validUser=v=>/^[a-z0-9._-]{3,30}$/.test(slug(v));
const USER_HELP=()=>t('El nombre de usuario debe tener de 3 a 30 letras o números.','The username must have 3 to 30 letters or numbers.');

let running=null;
function refresh(){return running||(running=load().finally(()=>running=null))}
async function load(){
 if(!ready)return;
 try{
  const s=await db.auth.getSession();if(s.error)throw s.error;
  if(!s.data.session){if(me)forget();first=(await ask({action:'status'})).first;offline=false}
  else{
   const uid=s.data.session.user.id;
   await flush(uid);
   const p=await db.from('profiles').select('*');if(p.error)throw p.error;
   const mine=p.data.find(u=>u.id===uid);
   if(!mine||!mine.active){await db.auth.signOut({scope:'local'});forget();uiAlert(t('Este usuario no está dado de alta o está desactivado.','This user is not registered or is disabled.'))}
   else{const o=await db.from('orders').select('*').order('created_at',{ascending:false});if(o.error)throw o.error;me=mine;users=p.data;orders=o.data;offline=false;cache()}
  }
 }catch(e){offline=true}
 // No borra lo que se está escribiendo.
 const typing=panel.contains(document.activeElement)&&document.activeElement.matches('input,textarea,select');
 if(!panel.classList.contains('hidden')&&view.name==='list'&&!typing)render();else navLabel();
}
function navLabel(){
 const seen=read('vuSeen',[]);
 const n=me&&!isManager()?orders.filter(o=>!isDone(o)&&!seen.includes(o.id+'|'+o.updated_at)).length:0;
 navBtn.textContent=t('Órdenes','Orders')+(n?' ('+n+')':'');
}
const markSeen=rec=>{const s=read('vuSeen',[]),k=rec.id+'|'+rec.updated_at;if(!s.includes(k))write('vuSeen',[...s,k].slice(-500))};
function show(v){view=v;$('formPanel').classList.add('hidden');$('savedPanel').classList.add('hidden');panel.classList.remove('hidden');render();window.scrollTo(0,0)}
function button(label,fn,secondary){const b=document.createElement('button');b.type='button';b.textContent=label;if(secondary)b.className='secondary';b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){await uiAlert(problem(e))}b.disabled=false};return b}
function bar(...buttons){const d=document.createElement('div');d.className='actions';d.append(...buttons);panel.appendChild(d)}
function danger(label,fn){const b=button(label,fn);b.style.cssText='background:#c62828;color:#fff';return b}
const back=()=>button(t('Volver a órdenes','Back to orders'),()=>show({name:'list',done:view.done}),true);
function row(title,sub,...buttons){const d=document.createElement('div');d.className='report';d.innerHTML='<div><strong>'+esc(title)+'</strong><small>'+esc(sub)+'</small></div>';const a=document.createElement('div');a.className='report-actions';a.append(...buttons);d.appendChild(a);panel.appendChild(d)}
const field=(id,label,type)=>'<label class="field">'+label+'<input id="'+id+'" type="'+(type||'text')+'" autocapitalize="'+(type?'off':'words')+'" autocomplete="off"></label>';
const val=id=>$(id).value.trim();
const check=r=>{if(r.error)throw r.error};

function lines(o){
 const out=[];FIELDS.forEach(([k,es,en])=>{if(o[k])out.push([t(es,en),o[k]])});
 if(o.operator)out.unshift([t('Trabajador asignado','Assigned worker'),o.operator]);
 if(o.variety.length)out.push([t('Variedades','Varieties'),o.variety.join(', ')]);
 o.products.forEach((p,i)=>{if(p.name||p.mix||p.qty)out.push([t('Producto ','Product ')+(i+1),[p.name,p.mix&&t('mezcla en tanque: ','tank mix: ')+p.mix,p.qty&&t('por hectárea: ','per hectare: ')+p.qty].filter(Boolean).join(' · ')])});
 return out;
}

function renderAccess(){
 if(first){
  panel.innerHTML='<h2>'+t('Crear usuario maestro','Create the master user')+'</h2><p class="muted">'+t('Es la primera vez. Quien se registre aquí elaborará las órdenes y dará de alta a los demás.','First time setup. Whoever registers here will create orders and add the other users.')+'</p><div class="grid">'+field('new-user',t('Nombre de usuario','Username'),'text')+field('new-pass',t('Contraseña (mínimo 8)','Password (min. 8)'),'password')+'</div>';
  bar(button(t('Crear usuario maestro','Create the master user'),async()=>{
   const username=val('new-user'),password=$('new-pass').value;
   if(!validUser(username)){await uiAlert(USER_HELP());return}
   if(password.length<8){await uiAlert(t('Escribe una contraseña de 8 caracteres o más.','Enter a password of 8+ characters.'));return}
   await ask({action:'first',username,password});first=false;
   check(await db.auth.signInWithPassword({email:toEmail(username),password}));document.activeElement.blur();await refresh();show({name:'list'});
  }));
  return;
 }
 panel.innerHTML='<h2>'+t('Iniciar sesión','Sign in')+'</h2><p class="muted">'+t('Entra para recibir tus órdenes. Los reportes se pueden hacer sin iniciar sesión.','Sign in to receive your orders. Reports can be made without signing in.')+'</p><div class="grid">'+field('login-user',t('Usuario','User'),'text')+field('login-pass',t('Contraseña','Password'),'password')+'</div>';
 bar(button(t('Entrar','Log in'),async()=>{
  const r=await db.auth.signInWithPassword({email:toEmail(val('login-user')),password:$('login-pass').value});
  if(r.error){await uiAlert(t('Usuario o contraseña incorrectos, o no hay conexión.','Wrong username or password, or no connection.'));return}
  document.activeElement.blur();await refresh();show({name:'list'});
 }));
}

function renderUsers(){
 panel.innerHTML='<h2>'+t('Usuarios','Users')+'</h2><div class="grid"><label class="field">'+t('Tipo de usuario','User type')+'<select id="new-role"><option value="">'+t('Selecciona…','Select…')+'</option><option value="worker">'+roleName('worker')+'</option><option value="orders">'+roleName('orders')+'</option></select></label>'+field('new-user',t('Nombre de usuario','Username'),'text')+field('new-pass',t('Contraseña (mínimo 8)','Password (min. 8)'),'text')+'</div>';
 bar(button(t('Dar de alta','Add user'),async()=>{
  const role=$('new-role').value,username=val('new-user'),password=$('new-pass').value;
  if(!role){await uiAlert(t('Selecciona si es fumigador o usuario de órdenes.','Select applicator or order user.'));return}
  if(!validUser(username)){await uiAlert(USER_HELP());return}
  if(password.length<8){await uiAlert(t('Escribe una contraseña de 8 caracteres o más.','Enter a password of 8+ characters.'));return}
  await ask({action:'create',role,username,password});document.activeElement.blur();
  await uiAlert(t('Usuario dado de alta. Entrégale su usuario y contraseña.','User added. Give them their username and password.'));await refresh();render();
 }),back());
 users.filter(u=>u.role!=='master'&&u.id!==me.id).sort((a,b)=>a.role.localeCompare(b.role)||a.name.localeCompare(b.name)).forEach(u=>row(u.name,roleName(u.role)+' · '+userOf(u)+(u.active?'':' · '+t('Desactivado','Disabled')),
  button(t('Contraseña','Password'),async()=>{const password=await uiPrompt(t('Nueva contraseña (mínimo 8) para ','New password (min. 8) for ')+u.name);if(password===null)return;await ask({action:'password',id:u.id,password});await uiAlert(t('Contraseña cambiada.','Password changed.'))}),
  button(u.active?t('Desactivar','Disable'):t('Activar','Enable'),async()=>{check(await db.from('profiles').update({active:!u.active}).eq('id',u.id));await refresh();render()}),
  danger(t('Eliminar','Remove'),async()=>{
   if(!await uiConfirm(t('¿Eliminar al usuario ','Remove the user ')+u.name+'?'))return;
   if(!await uiConfirm(t('Confirma otra vez: esto no se puede deshacer. Sus órdenes se conservan. ¿Eliminar definitivamente a ','Confirm again: this cannot be undone. Their orders are kept. Permanently remove ')+u.name+'?'))return;
   await ask({action:'delete',id:u.id});users=users.filter(x=>x.id!==u.id);cache();await refresh();render();
  })));
}

function renderPassword(){
 panel.innerHTML='<h2>'+t('Cambiar contraseña','Change password')+'</h2><p class="muted">'+esc(me.name)+'</p><div class="grid">'+field('pw-old',t('Contraseña actual','Current password'),'password')+field('pw-new',t('Contraseña nueva (mínimo 8)','New password (min. 8)'),'password')+field('pw-again',t('Repite la contraseña nueva','Repeat the new password'),'password')+'</div>';
 bar(button(t('Guardar contraseña','Save password'),async()=>{
  const old=$('pw-old').value,password=$('pw-new').value;
  if(password.length<8){await uiAlert(t('Escribe una contraseña de 8 caracteres o más.','Enter a password of 8+ characters.'));return}
  if(password!==$('pw-again').value){await uiAlert(t('Las contraseñas nuevas no coinciden.','The new passwords do not match.'));return}
  if((await db.auth.signInWithPassword({email:me.email,password:old})).error){await uiAlert(t('La contraseña actual no es correcta, o no hay conexión.','The current password is wrong, or there is no connection.'));return}
  check(await db.auth.updateUser({password}));document.activeElement.blur();await uiAlert(t('Contraseña cambiada.','Password changed.'));show({name:'list'});
 }),back());
}

function collectOrder(){
 const data={};FIELDS.forEach(([k])=>data[k]=val('or-'+k));
 data.variety=[...document.querySelectorAll('input[name="or-variety"]:checked')].map(x=>x.value);
 data.products=[0,1,2,3,4].map(i=>({name:val('or-name'+i),mix:val('or-mix'+i),qty:val('or-qty'+i)}));
 return data;
}
// Borrador de la orden: se conserva hasta enviarla o descartarla.
const orderDraft=()=>{const d=read('vuOrderDraft',null);return d&&me&&d.user===me.id&&isManager()?d:null};
window.orderDraftTime=()=>orderDraft()?.at||0;
function saveOrderDraft(){
 if(view.name!=='edit'||!$('or-orchard'))return;
 write('vuOrderDraft',{user:me.id,at:Date.now(),row:{id:view.row.id,assigned_to:$('or-user').value,data:collectOrder()}});
}
['input','change'].forEach(type=>panel.addEventListener(type,()=>setTimeout(saveOrderDraft,0)));
panel.addEventListener('click',e=>{const b=e.target.closest('button');if(b&&!b.closest('.actions'))setTimeout(saveOrderDraft,0)});
function resumeOrder(){
 const row={...orderDraft().row};
 if(row.id&&!orders.some(o=>o.id===row.id))delete row.id;
 show({name:'edit',row});
}
function renderEdit(){
 const rec=view.row,o=rec.data;
 panel.innerHTML='<h2>'+t('Elaborar orden','Create order')+'</h2><label class="field">'+t('Enviar a','Send to')+'<select id="or-user"><option value="">—</option>'+users.filter(u=>u.role==='worker'&&u.active).map(u=>'<option value="'+esc(u.id)+'"'+(u.id===rec.assigned_to?' selected':'')+'>'+esc(u.name)+'</option>').join('')+'</select></label><div class="grid" style="margin-top:10px">'+FIELDS.map(([k,es,en,type])=>'<label class="field'+(type==='area'?' full':'')+'">'+t(es,en)+(type==='area'?'<textarea id="or-'+k+'">'+esc(o[k])+'</textarea>':'<input id="or-'+k+'" type="'+(type||'text')+'" value="'+esc(o[k])+'">')+'</label>').join('')+'</div><div class="field" style="margin-top:12px">'+t('Variedades','Varieties')+'<div class="checks">'+VARS.map(v=>'<label><input type="checkbox" name="or-variety" value="'+v+'"'+((o.variety||[]).includes(v)?' checked':'')+'> '+v+'</label>').join('')+'</div></div>'+[0,1,2,3,4].map(i=>{const p=(o.products||[])[i]||{};return '<h2 style="margin:16px 0 8px">'+t('Producto ','Product ')+(i+1)+'</h2><div class="grid">'+[['name','Nombre','Name'],['mix','Mezcla en tanque','Tank mix'],['qty','Cantidad por hectárea','Quantity per hectare']].map(([k,es,en])=>'<label class="field">'+t(es,en)+'<input id="or-'+k+i+'" value="'+esc(p[k])+'"></label>').join('')+'</div>'}).join('');
 bar(button(t('Guardar y enviar','Save and send'),async()=>{
  const data=collectOrder(),assigned_to=$('or-user').value;
  if(!assigned_to||!data.orchard){await uiAlert(t('Elige el usuario y escribe la huerta.','Choose the user and enter the orchard.'));return}
  saveOrderDraft();
  check(rec.id?await db.from('orders').update({assigned_to,data}).eq('id',rec.id):await db.from('orders').insert({assigned_to,data}));
  write('vuOrderDraft',null);window.rememberValues?.(data);document.activeElement.blur();await uiAlert(t('Orden enviada.','Order sent.'));show({name:'list'});await refresh();
 }),back());
}

function renderDetail(){
 const rec=view.row,o=full(rec),done=isDone(rec);
 panel.innerHTML='<h2>'+t('Orden de fumigación','Spray order')+'</h2><p class="muted">'+(done?t('Completada','Completed'):t('Pendiente','Pending'))+(done&&!reportOf(rec)?' · '+t('No se ha recibido el reporte del fumigador.','The applicator report has not been received.'):'')+'</p>'+lines(o).map(([a,b])=>'<p style="margin:0 0 10px;white-space:pre-wrap"><b>'+esc(a)+':</b> '+esc(b)+'</p>').join('');
 const actions=[];
 if(!isManager()){
  actions.push(button(t('Crear reporte con esta orden','Start report from this order'),()=>toReport(o,rec)));
  if(done)actions.push(button(t('Volver a pendientes','Move back to pending'),()=>{mark(rec,false);show({name:'list'})},true));
 }else{
  actions.push(button(t('Compartir PDF','Share PDF'),async()=>{if(await window.shareOrderPdf(o))show({name:'list',done:view.done})}),
   button(t('Editar','Edit'),()=>show({name:'edit',row:rec}),true),
   button(t('Duplicar','Duplicate'),()=>show({name:'edit',row:{assigned_to:rec.assigned_to,data:{...rec.data,date:today()}}}),true));
  if(done)actions.push(button(t('Volver a pendientes','Move back to pending'),()=>{mark(rec,false);show({name:'list'})},true));
  actions.push(button(t('Borrar','Delete'),async()=>{if(!await uiConfirm(t('¿Borrar esta orden?','Delete this order?')))return;check(await db.from('orders').delete().eq('id',rec.id));orders=orders.filter(x=>x.id!==rec.id);show({name:'list'});await refresh()},true));
 }
 if(reportOf(rec))actions.unshift(reportButton(rec));
 bar(...actions,back());
}

// Las órdenes completadas usan las mismas vistas que el historial de reportes.
let completed=null;
function completedViews(root,list){
 completed=completed||window.historyViews('vergerCompletedView',(item,parent,title,sub)=>{
  const d=document.createElement('div');d.className='report';d.innerHTML='<div><strong>'+esc(title)+'</strong><small>'+esc(sub.filter(Boolean).join(' · '))+'</small></div>';
  const a=document.createElement('div');a.className='report-actions';a.append(button(t('Abrir','Open'),()=>{if(!isManager())markSeen(item.rec);show({name:'detail',row:item.rec,done:true})}));
  if(reportOf(item.rec))a.append(reportButton(item.rec));d.appendChild(a);parent.appendChild(d);
 },{
  noun:()=>t('órdenes','orders'),
  tap:()=>t('Toca un día para ver sus órdenes.','Tap a day to see its orders.'),
  noDay:()=>t('No hay órdenes este día.','There are no orders on this day.'),
  none:()=>t('No hay órdenes completadas.','There are no completed orders.'),
  noMatch:()=>t('No encontré órdenes con esa búsqueda.','No orders match your search.')
 });
 completed(root,list);
}
function renderList(){
 const done=!!view.done;
 panel.innerHTML='<h2>'+(done?t('Órdenes completadas','Completed orders'):t('Órdenes pendientes','Pending orders'))+'</h2><p class="muted">'+esc(me.name)+(isManager()?' · '+roleName(me.role):'')+(offline?' · '+t('Sin conexión: se muestra lo último recibido','Offline: showing last received'):'')+'</p>';
 const count=orders.filter(isDone).length,top=[];
 if(done)top.push(button(t('Ver pendientes','Show pending'),()=>show({name:'list'}),true));
 else{
  if(isManager())top.push(button(t('＋ Elaborar orden','＋ Create order'),()=>show({name:'edit',row:{data:{date:today(),author:me.name}}})));
  if(count)top.push(button(t('Completadas','Completed')+' ('+count+')',()=>show({name:'list',done:true}),true));
 }
 top.push(button(t('Actualizar','Refresh'),async()=>{await refresh();render()},true));
 bar(...top);
 if(!done&&orderDraft()){
  const d=orderDraft().row.data;
  row(t('Orden sin enviar','Unsent order'),d.orchard||t('Sin huerta','No orchard'),button(t('Continuar','Continue'),resumeOrder),
   button(t('Descartar','Discard'),async()=>{if(await uiConfirm(t('¿Descartar la orden sin enviar?','Discard the unsent order?'))){write('vuOrderDraft',null);render()}},true));
 }
 let list=orders.filter(o=>isDone(o)===done);
 if(isManager()){
  const workers=users.filter(u=>u.role==='worker');
  if(filter!=='all'&&!workers.some(u=>u.id===filter))filter='all';
  const label=document.createElement('label');label.className='field';label.style.marginTop='14px';label.textContent=t('Trabajador asignado','Assigned worker');
  const select=document.createElement('select');select.id='workerFilter';select.add(new Option(t('Todos','All')+' ('+list.length+')','all'));
  workers.forEach(u=>select.add(new Option(u.name+' ('+list.filter(o=>o.assigned_to===u.id).length+')',u.id,false,u.id===filter)));
  select.onchange=()=>{filter=select.value;select.blur();render()};label.appendChild(select);panel.appendChild(label);
  if(filter!=='all')list=list.filter(o=>o.assigned_to===filter);
 }
 if(done){
  const root=document.createElement('div');root.style.marginTop='14px';panel.appendChild(root);
  completedViews(root,list.map(rec=>({rec,orchard:rec.data.orchard,date:rec.data.date,block:rec.data.block,operator:nameOf(rec.assigned_to)||rec.worker_name||'',savedAt:rec.completed_at||''})));
  return;
 }
 if(!list.length)panel.insertAdjacentHTML('beforeend','<p class="muted">'+t('No hay órdenes pendientes.','There are no pending orders.')+'</p>');
 list.forEach(rec=>row(rec.data.orchard,(rec.data.date||'')+(isManager()?' · '+(nameOf(rec.assigned_to)||(rec.worker_name||'')+' ('+t('eliminado','removed')+')'):''),button(t('Abrir','Open'),()=>{if(!isManager())markSeen(rec);show({name:'detail',row:rec,done})})));
}

function render(){
 navLabel();
 if(!ready){panel.innerHTML='<h2>'+t('Órdenes','Orders')+'</h2><p>'+t('Falta conectar la base de datos.','The database is not connected yet.')+'</p>';return}
 if(!me){renderAccess();return}
 if(view.name==='users'&&isManager())renderUsers();
 else if(view.name==='edit'&&isManager())renderEdit();
 else if(view.name==='detail')renderDetail();
 else if(view.name==='password')renderPassword();
 else{view={name:'list',done:view.done};renderList()}
}
function toReport(o,rec){
 newReport();
 const set=(id,v)=>$(id).value=v||'';
 ['orchard','operator','block','tractor','sprinkler','hatank','calibration','water'].forEach(k=>set(k,o[k]));
 (o.products||[]).forEach((p,i)=>{set('p'+(i+1),p.name);set('mix'+(i+1),p.mix);set('qty'+(i+1),p.qty)});
 document.querySelectorAll('input[name="variety"]').forEach(x=>x.checked=(o.variety||[]).includes(x.value));
 window.startOrderReport?.({...o,id:rec.id+'|'+rec.updated_at});
}
const usersItem=document.createElement('button');usersItem.type='button';usersItem.id='usersItem';$('menuPop').appendChild(usersItem);
usersItem.onclick=()=>{$('menuPop').classList.remove('open');$('menuToggle').setAttribute('aria-expanded','false');if(isManager())show({name:'users'})};
const pwItem=document.createElement('button');pwItem.type='button';pwItem.id='passwordItem';$('menuPop').appendChild(pwItem);
const pwLabel=()=>pwItem.textContent=t('Cambiar contraseña','Change password');
pwItem.onclick=async()=>{$('menuPop').classList.remove('open');$('menuToggle').setAttribute('aria-expanded','false');if(!me)await uiAlert(t('Primero inicia sesión.','Sign in first.'));show({name:me?'password':'list'})};
pwLabel();
const outItem=document.createElement('button');outItem.type='button';outItem.id='signOutItem';$('menuPop').appendChild(outItem);
// Solo aparece con la sesión iniciada.
function outState(){outItem.textContent=t('Cerrar sesión','Sign out');outItem.style.display=me?'':'none';usersItem.textContent=t('Usuarios','Users');usersItem.style.display=isManager()?'':'none'}
outItem.onclick=async()=>{
 $('menuPop').classList.remove('open');$('menuToggle').setAttribute('aria-expanded','false');
 if(!me)return;
 if(queue().some(q=>q.user===me.id)){if(!await uiConfirm(t('Hay órdenes completadas sin enviar. Se enviarán cuando vuelvas a entrar. ¿Cerrar sesión?','Some completed orders are not sent yet. They will be sent when you sign in again. Sign out?')))return}
 else if(!await uiConfirm(t('¿Cerrar sesión?','Sign out?')))return;
 await db.auth.signOut({scope:'local'});forget();show({name:'list'});refresh();
};
$('menuToggle').addEventListener('click',outState);
outState();
window.backToOrders=()=>{if(!me)return;$('previewDialog')?.close();show({name:'list'})};
const wrap=(name,after)=>{const f=window[name];window[name]=function(...a){const r=f.apply(this,a);after();return r}};
['newReport','showForm','showSaved'].forEach(n=>wrap(n,()=>panel.classList.add('hidden')));
// Al cambiar de idioma se redibuja la pantalla sin perder lo que ya estaba escrito.
const keyOf=x=>x.id||(x.name?x.name+'|'+x.value:'');
function redraw(){
 const kept=new Map([...panel.querySelectorAll('input,select,textarea')].filter(keyOf).map(x=>[keyOf(x),{value:x.value,checked:x.checked}]));
 render();
 panel.querySelectorAll('input,select,textarea').forEach(x=>{const k=kept.get(keyOf(x));if(!k)return;if(x.type==='checkbox')x.checked=k.checked;else x.value=k.value});
}
wrap('applyLanguage',()=>{pwLabel();outState();if(panel.classList.contains('hidden'))navLabel();else redraw()});
// Sin sesión se muestra primero el acceso.
addEventListener('load',()=>{
 if(ready&&!me)show({name:'list'});
 // Si se cerró mientras se elaboraba una orden, se vuelve a ella.
 else if(orderDraft()){let report=0;try{report=JSON.parse(localStorage.getItem('vergerDraft'))?.at||0}catch(e){}if(orderDraft().at>report)resumeOrder()}
 refresh();
});
render();
addEventListener('online',refresh);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
setInterval(()=>{if(!document.hidden&&me)refresh()},60000);
})();
