// Calendario, por mes o por huerta, con buscador: reportes guardados y órdenes completadas.
(function(){
const locale=()=>({es:'es-MX',en:'en-CA',fr:'fr-CA'})[appLanguage]||'es-MX';
const plain=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const asDate=s=>new Date(s+'T12:00:00');
const format=(s,o)=>{const t=asDate(s).toLocaleDateString(locale(),o);return t.charAt(0).toUpperCase()+t.slice(1)};
const validDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'');
const noDate=()=>tr('Sin fecha','No date');
const short=o=>validDate(o.date)?format(o.date,{day:'numeric',month:'short',year:'numeric'}):noDate();
const newest=(a,b)=>(b.date||'').localeCompare(a.date||'')||(b.savedAt||'').localeCompare(a.savedAt||'');

const style=document.createElement('style');
style.textContent=`
.hist-tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;background:#e5ece7;border-radius:10px;padding:4px}
.hist-tabs button{border:0;border-radius:8px;background:none;color:#183b2b;font-weight:bold;min-height:44px;padding:6px 2px}
.hist-tabs button[aria-pressed="true"]{background:#183b2b;color:#fff}
.hist-search{width:100%;margin-top:10px;padding:10px;border:1px solid #aab5ac;border-radius:8px;font:inherit;font-size:16px}
.cal-head{display:flex;align-items:center;justify-content:space-between;margin:12px 0 6px}
.cal-head button{border:0;border-radius:8px;background:#e5ece7;color:#183b2b;font-size:22px;min-width:44px;min-height:44px}
.cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px;text-align:center}
.cal span{font-size:12px;color:#657168;padding:4px 0}
.cal button{border:1px solid #dde4de;border-radius:8px;background:#fff;color:#172019;min-height:46px;padding:3px 0;font:inherit;line-height:1.1}
.cal button.has{background:#e5ece7;font-weight:bold}
.cal button.today{border-color:#183b2b;border-width:2px}
.cal button[aria-pressed="true"]{background:#183b2b;color:#fff}
.cal small{display:block;height:13px;font-size:11px;color:#c62828}
.cal button[aria-pressed="true"] small{color:#fff}
.hist-group{margin-top:10px;border:1px solid #dde4de;border-radius:10px;padding:0 10px}
.hist-group summary{cursor:pointer;font-weight:bold;color:#183b2b;padding:13px 0;min-height:44px}
.hist-group summary small{font-weight:normal;color:#657168}
.hist-root .report{flex-wrap:wrap}
.hist-root .report-actions button{min-height:40px}
`;
document.head.appendChild(style);

const el=(tag,text,cls,parent)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;if(parent)parent.appendChild(e);return e};
const button=(text,fn,parent,cls)=>{const b=el('button',text,cls,parent);b.type='button';b.onclick=fn;return b};

function reportRow(o,parent,title,sub){
 const div=el('div','','report',parent),info=el('div','','',div);
 el('strong',title,'',info);el('small',sub.filter(Boolean).join(' · '),'',info);
 const acts=el('div','','report-actions',div);
 button(tr('Abrir','Open'),()=>{applyValues(o);showForm();$('status').textContent=tr('Reporte guardado abierto','Saved report opened');window.scrollTo({top:0,behavior:'smooth'})},acts);
 button('PDF',()=>{applyValues(o);previewPDF()},acts);
 button(tr('Compartir','Share'),()=>{applyValues(o);shareReport()},acts);
 button(tr('Borrar','Delete'),async()=>{if(await uiConfirm(tr('¿Borrar este reporte guardado?','Delete this saved report?'))){storeReports(allReports().filter(x=>x.id!==o.id));renderSaved()}},acts);
}
function makeViews(KEY,row,words){
let mode='calendar';try{mode=localStorage.getItem(KEY)||mode}catch(e){}
if(!['calendar','month','orchard'].includes(mode))mode='calendar';
let month=null,day=null,search='',items=[],root=null,box=null;
const opened=new Set(),closed=new Set();
const orchardName=o=>(o.orchard||'').trim()||tr('Sin huerta','No orchard');
const operatorName=o=>(o.operator||'').trim()||tr('Sin nombre','No name');
const block=o=>o.block?tr('Bloque: ','Block: ')+o.block:'';
const empty=(text,parent)=>el('p',text,'muted',parent);

function calendar(list,host){
 const now=today();
 if(!month){const last=list.map(o=>o.date).filter(validDate).sort().pop();month=(last||now).slice(0,7);day=last||now}
 const [y,m]=month.split('-').map(Number);
 const move=n=>{const d=new Date(y,m-1+n,1,12);month=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');day=month===now.slice(0,7)?now:null;results()};
 const head=el('div','','cal-head',host);
 button('‹',()=>move(-1),head).setAttribute('aria-label',tr('Mes anterior','Previous month'));
 el('strong',format(month+'-01',{month:'long',year:'numeric'}),'',head);
 button('›',()=>move(1),head).setAttribute('aria-label',tr('Mes siguiente','Next month'));
 const grid=el('div','','cal',host);
 // 1 de enero de 2024 fue lunes.
 for(let i=1;i<=7;i++)el('span',format('2024-01-0'+i,{weekday:'short'}).replace('.','').slice(0,3),'',grid);
 for(let i=(new Date(y,m-1,1).getDay()+6)%7;i>0;i--)el('div','','',grid);
 for(let d=1,n=new Date(y,m,0).getDate();d<=n;d++){
  const iso=month+'-'+String(d).padStart(2,'0'),count=list.filter(o=>o.date===iso).length;
  const b=button('',()=>{day=iso;results()},grid,(count?'has ':'')+(iso===now?'today':''));
  el('div',String(d),'',b);el('small',count?'●'+(count>1?count:''):'','',b);
  b.dataset.date=iso;b.setAttribute('aria-pressed',String(iso===day&&!search));
  b.setAttribute('aria-label',format(iso,{day:'numeric',month:'long'})+', '+count+' '+words.noun());
 }
 // Al buscar se muestran las coincidencias de cualquier fecha.
 if(search){list.forEach(o=>row(o,host,orchardName(o),[short(o),operatorName(o),block(o)]));return}
 if(!day){empty(words.tap(),host)}
 else{
  el('h2',format(day,{weekday:'long',day:'numeric',month:'long'}),'',host).style.marginTop='16px';
  const rows=list.filter(o=>o.date===day);
  rows.forEach(o=>row(o,host,orchardName(o),[operatorName(o),block(o)]));
  if(!rows.length)empty(words.noDay(),host);
 }
 const undated=list.filter(o=>!validDate(o.date));
 if(undated.length){el('h2',noDate(),'',host).style.marginTop='16px';undated.forEach(o=>row(o,host,orchardName(o),[operatorName(o),block(o)]))}
}

function group(host,key,title,extra,openByDefault){
 const d=el('details','','hist-group',host),s=el('summary',title+' ','',d);el('small',extra,'',s);
 d.open=!!search||opened.has(key)||(openByDefault&&!closed.has(key));
 s.onclick=()=>{if(d.open){opened.delete(key);closed.add(key)}else{closed.delete(key);opened.add(key)}};
 return d;
}
function collect(list,keyOf){const map=new Map();list.forEach(o=>{const k=keyOf(o);if(!map.has(k))map.set(k,[]);map.get(k).push(o)});return map}

function byMonth(list,host){
 let first=true;
 collect(list,o=>validDate(o.date)?o.date.slice(0,7):'').forEach((rows,k)=>{
  const d=group(host,'m'+k,k?format(k+'-01',{month:'long',year:'numeric'}):noDate(),'('+rows.length+')',first);first=false;
  rows.forEach(o=>row(o,d,(k?format(o.date,{day:'numeric',weekday:'short'})+' · ':'')+orchardName(o),[operatorName(o),block(o)]));
 });
}
function byOrchard(list,host){
 [...collect(list,o=>plain(o.orchard))].sort(([a],[b])=>!a-!b||a.localeCompare(b)).forEach(([k,rows])=>{
  const d=group(host,'h'+k,orchardName(rows[0]),'('+rows.length+') · '+tr('última: ','last: ')+short(rows[0]),false);
  rows.forEach(o=>row(o,d,short(o),[operatorName(o),block(o)]));
 });
}

function results(){
 const all=items;box.innerHTML='';
 const q=plain(search),list=all.filter(o=>!q||plain(o.orchard).includes(q)||plain(o.operator).includes(q)).sort(newest);
 if(!all.length){empty(words.none(),box);if(mode!=='calendar')return}
 else if(!list.length)empty(words.noMatch(),box);
 ({calendar,month:byMonth,orchard:byOrchard})[mode](list,box);
}
function draw(){
 root.innerHTML='';
 const tabs=el('div','','hist-tabs',root);
 [['calendar',tr('Calendario','Calendar')],['month',tr('Por mes','By month')],['orchard',tr('Por huerta','By orchard')]].forEach(([id,label])=>{
  const b=button(label,()=>{mode=id;try{localStorage.setItem(KEY,id)}catch(e){}draw()},tabs);b.dataset.view=id;b.setAttribute('aria-pressed',String(mode===id));
 });
 const input=el('input','','hist-search',root);input.type='search';input.value=search;input.autocomplete='off';
 input.placeholder=tr('Buscar huerta o fumigador','Search orchard or applicator');input.setAttribute('aria-label',input.placeholder);
 input.oninput=()=>{search=input.value;results()};
 box=el('div','','hist-results',root);
 results();
}
return(target,list)=>{root=target;items=list;root.classList.add('hist-root');draw()};
}
window.historyViews=makeViews;

const reports=makeViews('vergerHistoryView',reportRow,{
 noun:()=>tr('reportes','reports'),
 tap:()=>tr('Toca un día para ver sus reportes.','Tap a day to see its reports.'),
 noDay:()=>tr('No hay reportes este día.','There are no reports on this day.'),
 none:()=>tr('Todavía no hay reportes guardados.','There are no saved reports yet.'),
 noMatch:()=>tr('No encontré reportes con esa búsqueda.','No reports match your search.')
});
window.renderSaved=()=>reports($('savedList'),allReports());
renderSaved();
})();
