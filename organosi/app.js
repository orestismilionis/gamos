/* Οργάνωση γάμου. Τα δεδομένα ζουν στο Firestore, κάτω από το weddings/main, σε πέντε συλλογές:
   tasks, guests, tables, budget, vendors, και στο έγγραφο settings/main. Η πρόσβαση ελέγχεται από τους κανόνες του Firestore (firestore.rules). */
(function(){
'use strict';
var $=function(id){return document.getElementById(id)};
var WEDDING=new Date(2027,7,28);
var eur=new Intl.NumberFormat('el-GR',{maximumFractionDigits:0});
var dateFmt=new Intl.DateTimeFormat('el-GR',{day:'numeric',month:'short'});
var monthFmt=new Intl.DateTimeFormat('el-GR',{month:'long',year:'numeric'});
function money(n){return eur.format(Math.round(n||0))+' €'}
function today0(){var d=new Date();d.setHours(0,0,0,0);return d}
function dayDiff(a,b){return Math.round((a-b)/86400000)}
function num(v){if(v===''||v==null)return null;var n=Number(v);return isFinite(n)?n:null}
function parseDate(s){if(!s)return null;var p=String(s).split('-');var d=new Date(+p[0],+p[1]-1,+p[2]);return isNaN(d)?null:d}
function iso(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
function pct(a,b){return b>0?Math.min(100,100*a/b)+'%':'0%'}

/* ---------- header and views ---------- */
(function(){var n=dayDiff(WEDDING,today0());
  if(n>0){$('days').textContent=n;$('daysLabel').textContent=n===1?'ημέρα μέχρι τον γάμο':'ημέρες μέχρι τον γάμο'}
  else if(n===0){$('days').textContent='Σήμερα';$('daysLabel').textContent='είναι ο γάμος'}
  else{$('daysLabel').textContent='Ο γάμος έγινε στις 28 Αυγούστου 2027'}})();
var VIEWS=['overview','tasks','guests','seating','budget','vendors'];
function showView(){var v=location.hash.slice(1);if(VIEWS.indexOf(v)<0)v='overview';
  VIEWS.forEach(function(x){$('view-'+x).hidden=x!==v;var t=$('tab-'+x);if(x===v)t.setAttribute('aria-current','page');else t.removeAttribute('aria-current')})}
addEventListener('hashchange',showView);showView();

var statusEl=$('status');
function setStatus(text,bad){statusEl.hidden=!text;statusEl.textContent=text||'';statusEl.classList.toggle('bad',!!bad)}

/* ---------- state ---------- */
var db=null,canWrite=true,chains={},pendingFocus=null;
var S={tasks:new Map(),guests:new Map(),tables:new Map(),budget:new Map(),vendors:new Map()};
var ready={};
var total=null,totalLoaded=false,totalExists=false;

function fail(e){var c=e&&e.code;
  if(c==='permission-denied'){canWrite=false;applyWrite();setStatus('Ο λογαριασμός σας δεν έχει δικαίωμα αλλαγών.',true)}
  else if(c==='resource-exhausted')setStatus('Ξεπεράστηκε το ημερήσιο όριο της βάσης. Δοκιμάστε ξανά αύριο.',true)
  else setStatus('Η αλλαγή δεν αποθηκεύτηκε. Ελέγξτε τη σύνδεση και δοκιμάστε ξανά.',true)}
function write(key,fn){chains[key]=(chains[key]||Promise.resolve()).then(fn).catch(fail);return chains[key]}
function save(col,id,patch){if(!db||!canWrite)return;write(col+'/'+id,function(){return db.doc(col+'/'+id).update(patch)})}
function create(col,data,focus){if(!db||!canWrite)return null;var ref=db.collection(col).doc();if(focus)pendingFocus=ref.id;
  data.created=Date.now();return write(col+'/'+ref.id,function(){return ref.set(data)})}

/* ---------- generic rows ---------- */
function setVal(input,v){if(document.activeElement===input)return;var s=v==null?'':String(v);if(input.value!==s)input.value=s}
function fillSelect(sel,options){var sig=JSON.stringify(options);if(sel.dataset.sig===sig)return;if(document.activeElement===sel)return;
  var keep=sel.value;sel.textContent='';options.forEach(function(o){var op=el('option','',o[1]);op.value=o[0];sel.appendChild(op)});sel.dataset.sig=sig;sel.value=keep}
function delButton(col,id){var b=el('button','del','✕');b.type='button';b.id='del-'+col+'-'+id;b.setAttribute('aria-label','Διαγραφή');var t=null;
  b.addEventListener('click',function(){if(!b.classList.contains('sure')){b.classList.add('sure');b.textContent='Διαγραφή;';t=setTimeout(function(){b.classList.remove('sure');b.textContent='✕'},3500);return}
    clearTimeout(t);write(col+'/'+id,function(){return db.doc(col+'/'+id).delete()})});
  return b}
function makeRow(col,id,spec){var row=el('div','row');row.dataset.id=id;var f={};
  spec.forEach(function(s){
    if(s.type==='out'){var oc=el('div','cell c-'+s.k+' '+(s.cls||''));oc.appendChild(el('span','lab',s.label));f[s.k]=el('span','out'+(s.strong?' strong':''));oc.appendChild(f[s.k]);row.appendChild(oc);return}
    var c=el('label','cell c-'+s.k+' '+(s.cls||'')+(s.type==='check'?' chk':''));c.appendChild(el('span','lab',s.label));var i;
    if(s.type==='select'){i=el('select');fillSelect(i,typeof s.options==='function'?s.options():s.options)}
    else{i=el('input');i.type=s.type==='check'?'checkbox':s.type;if(s.type==='number'){i.min='0';i.step='1';i.inputMode='decimal'}if(s.ph)i.placeholder=s.ph}
    i.id=s.k+'-'+col+'-'+id;if(s.type==='check')i.setAttribute('aria-label',s.label);
    i.addEventListener('change',function(){var p={};p[s.k]=s.type==='check'?i.checked:(s.type==='number'?num(i.value):i.value.trim());
      var r=S[col].get(id);announce(col,s.k,p[s.k],r?r.data:{});save(col,id,p)});
    f[s.k]=i;c.appendChild(i);row.appendChild(c)});
  var dc=el('div','cell c-del');dc.appendChild(delButton(col,id));row.appendChild(dc);
  return {el:row,f:f,data:{}}}
function paintFields(r,spec){spec.forEach(function(s){if(s.type==='out')return;var i=r.f[s.k],v=r.data[s.k];
  if(s.type==='check'){if(document.activeElement!==i)i.checked=!!v}
  else if(s.type==='select'){if(typeof s.options==='function')fillSelect(i,s.options());setVal(i,v);if(i.value!==(v==null?'':String(v))&&document.activeElement!==i)i.value=''}
  else setVal(i,v)})}
function head(id,spec){var h=$(id);spec.forEach(function(s){h.appendChild(el('span',s.type==='number'||s.strong?'num':'',s.short||s.label))});h.appendChild(el('span'))}
function sync(col,listEl,spec,snap){var map=S[col],seen={};
  snap.docs.forEach(function(doc){var id=doc.id,r=map.get(id);seen[id]=1;
    if(!r){r=makeRow(col,id,spec);map.set(id,r);listEl.appendChild(r.el)}
    r.data=doc.data()||{};
    if(pendingFocus===id){pendingFocus=null;var first=r.el.querySelector('input[type=text]');if(first)setTimeout(function(){first.focus()},0)}});
  map.forEach(function(r,id){if(!seen[id]){r.el.remove();map.delete(id)}});
  if(col!=='tasks'&&!listEl.contains(document.activeElement)){var want=sorted(col).map(function(e){return e[1].el}),have=Array.prototype.slice.call(listEl.children);
    if(want.length!==have.length||want.some(function(n,i){return n!==have[i]}))want.forEach(function(n){listEl.appendChild(n)})}}

/* ---------- notifications (ntfy) ---------- */
var me=null,topics={},queue=[],queueTimer=null;
function myName(){var n=me&&(me.displayName||me.email)||'';return n.split(/[ @]/)[0]}
function announce(col,key,val,d){var m=null;
  if(col==='tasks'){if(key==='done'&&val&&d.title)m='Ολοκληρώθηκε: '+d.title;else if(key==='title'&&val&&!d.title)m='Νέα εργασία: '+val}
  else if(col==='guests'){if(key==='rsvp'&&d.name&&val!==(d.rsvp||'pending'))m=d.name+': '+(val==='yes'?'έρχεται':val==='no'?'δεν έρχεται':'εκκρεμεί');else if(key==='name'&&val&&!d.name)m='Νέα πρόσκληση: '+val}
  else if(col==='budget'){if(key==='paid'&&val&&val!==d.paid&&d.name)m='Νέα πληρωμή: '+d.name;else if(key==='name'&&val&&!d.name)m='Νέο έξοδο: '+val}
  else if(col==='vendors'){if(key==='status'&&val==='booked'&&d.status!=='booked'&&d.name)m='Κλείστηκε: '+d.name}
  if(m)notify(m)}
function notify(m){queue.push(m);clearTimeout(queueTimer);queueTimer=setTimeout(flush,20000)}
function send(topic,title,message){return fetch('https://ntfy.sh/',{method:'POST',body:JSON.stringify({topic:topic,title:title,message:message}),keepalive:true})}
function flush(){clearTimeout(queueTimer);if(!queue.length||!me)return;var lines=queue.slice(0,8);if(queue.length>8)lines.push('και '+(queue.length-8)+' ακόμη αλλαγές');queue=[];
  Object.keys(topics).forEach(function(uid){if(uid!==me.uid&&topics[uid])send(topics[uid],'Γάμος · '+myName(),lines.join('\n')).catch(function(){})})}
addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden')flush()});
addEventListener('pagehide',flush);

/* ---------- specs ---------- */
var SIDES=[['',''],['groom','Γαμπρού'],['bride','Νύφης'],['both','Κοινοί']];
var RSVP=[['pending','Εκκρεμεί'],['yes','Έρχεται'],['no','Δεν έρχεται']];
var VCATS=['Χώρος','Φαγητό και ποτό','Μουσική','Φωτογράφος και βίντεο','Στολισμός','Νυφικό και κοστούμι','Κομμωτήριο και μακιγιάζ','Προσκλητήρια και μπομπονιέρες','Μεταφορά','Διαμονή','Εξοπλισμός','Άλλο'];
var VSTATUS=[['cand','Υποψήφιος'],['talk','Σε επικοινωνία'],['offer','Έδωσε προσφορά'],['booked','Κλείστηκε'],['no','Απορρίφθηκε']];
function tableOptions(){var o=[['','Χωρίς τραπέζι']];sorted('tables').forEach(function(e){o.push([e[0],e[1].data.name||'Τραπέζι'])});return o}
function vendorOptions(){var o=[['','']];sorted('vendors').forEach(function(e){if(e[1].data.name)o.push([e[0],e[1].data.name])});return o}
function sorted(col){return Array.from(S[col].entries()).sort(function(a,b){return (a[1].data.created||0)-(b[1].data.created||0)})}

var SPEC={
 tasks:[{k:'done',label:'Ολοκληρώθηκε',type:'check'},{k:'title',label:'Εργασία',type:'text',ph:'Τι πρέπει να γίνει'},{k:'due',label:'Προθεσμία',type:'date'},{k:'who',label:'Υπεύθυνος',type:'text',ph:'Ποιος'},{k:'when',label:'',type:'out'}],
 guests:[{k:'name',label:'Όνομα ή οικογένεια',type:'text',cls:'full'},{k:'side',label:'Πλευρά',type:'select',options:SIDES,cls:'half'},{k:'adults',label:'Ενήλικες',short:'Ενήλ.',type:'number'},{k:'kids',label:'Παιδιά',type:'number'},
   {k:'phone',label:'Τηλέφωνο',type:'tel',cls:'half'},{k:'rsvp',label:'Απάντηση',type:'select',options:RSVP,cls:'half'},{k:'invited',label:'Στάλθηκε προσκλητήριο',short:'Προσκλ.',type:'check',cls:'half'},{k:'stay',label:'Διανυκτέρευση',short:'Διαν.',type:'check',cls:'half'},
   {k:'table',label:'Τραπέζι',type:'select',options:tableOptions,cls:'half'},{k:'note',label:'Σημείωση',type:'text',cls:'half'}],
 tables:[{k:'name',label:'Όνομα τραπεζιού',type:'text',ph:'π.χ. Τραπέζι 1',cls:'full'},{k:'seats',label:'Θέσεις',type:'number'},{k:'used',label:'Κατάληψη',type:'out'}],
 budget:[{k:'name',label:'Έξοδο',type:'text',ph:'Όνομα εξόδου',cls:'full'},{k:'estimate',label:'Εκτίμηση €',type:'number'},{k:'quote',label:'Προσφορά €',type:'number'},{k:'paid',label:'Πληρωμένα €',type:'number'},{k:'rest',label:'Υπόλοιπο',type:'out',strong:true},
   {k:'vendor',label:'Επαγγελματίας',type:'select',options:vendorOptions},{k:'note',label:'Σημείωση',type:'text',ph:'Προθεσμία πληρωμής…',cls:'full'}],
 vendors:[{k:'cat',label:'Κατηγορία',type:'select',options:[['','']].concat(VCATS.map(function(c){return [c,c]}))},{k:'name',label:'Επωνυμία',type:'text'},{k:'contact',label:'Υπεύθυνος επικοινωνίας',short:'Επικοινωνία',type:'text'},{k:'phone',label:'Τηλέφωνο',type:'tel'},
   {k:'status',label:'Κατάσταση',type:'select',options:VSTATUS},{k:'quote',label:'Προσφορά €',type:'number'},{k:'note',label:'Σημείωση',type:'text',cls:'full'},{k:'linked',label:'Στα έξοδα',type:'out',cls:'full'}]
};
head('guestHead',SPEC.guests);head('tableHead',SPEC.tables);head('budgetHead',SPEC.budget);head('vendorHead',SPEC.vendors);
VCATS.forEach(function(c){var o=el('option','',c);o.value=c;$('vFilterCat').appendChild(o)});

/* ---------- derived values ---------- */
function persons(d){return (d.adults==null?1:d.adults)+(d.kids||0)}
function planned(d){return d.quote!=null?d.quote:(d.estimate!=null?d.estimate:0)}
function seatedAt(tid){var n=0;S.guests.forEach(function(r){var d=r.data;if(d.table===tid&&d.rsvp!=='no'&&d.name)n+=persons(d)});return n}

/* ---------- tasks ---------- */
var taskList=$('taskList'),orderPending=false;
function taskGroup(d){if(d.done)return {o:'9',t:'Ολοκληρωμένες'};var due=parseDate(d.due);if(!due)return {o:'8',t:'Χωρίς προθεσμία'};
  if(due<today0())return {o:'0',t:'Εκπρόθεσμες'};return {o:'1'+d.due.slice(0,7),t:monthFmt.format(due)}}
function paintTask(r){paintFields(r,SPEC.tasks);var d=r.data,cls=r.el.classList,w=r.f.when;cls.remove('late','soon','done');w.textContent='';
  if(d.done){cls.add('done');w.textContent='Έγινε';return}
  var due=parseDate(d.due);if(!due)return;var n=dayDiff(due,today0());
  if(n<0){cls.add('late');w.appendChild(el('span','pill bad',n===-1?'Πριν από 1 ημέρα':'Πριν από '+(-n)+' ημέρες'))}
  else if(n===0){cls.add('soon');w.appendChild(el('span','pill warn','Σήμερα'))}
  else if(n<=7){cls.add('soon');w.appendChild(el('span','pill warn',n===1?'Αύριο':'Σε '+n+' ημέρες'))}
  else w.textContent=dateFmt.format(due)+' · σε '+n+' ημέρες'}
function reorderTasks(){var a=document.activeElement;
  if(a&&taskList.contains(a)&&a.tagName==='INPUT'){orderPending=true;return}
  orderPending=false;
  var arr=Array.from(S.tasks.values()).map(function(r){return {r:r,g:taskGroup(r.data)}});
  arr.sort(function(x,y){if(x.g.o!==y.g.o)return x.g.o<y.g.o?-1:1;var dx=x.r.data.due||'',dy=y.r.data.due||'';if(dx!==dy)return dx<dy?-1:1;return (x.r.data.created||0)-(y.r.data.created||0)});
  var sig=arr.map(function(x){return x.g.o+':'+x.r.el.dataset.id}).join('|');if(sig===taskList.dataset.sig&&taskList.children.length)return;taskList.dataset.sig=sig;
  taskList.querySelectorAll('.ghead').forEach(function(h){h.remove()});var last=null;
  arr.forEach(function(x){if(x.g.o!==last){last=x.g.o;taskList.appendChild(el('h2','ghead',x.g.t))}taskList.appendChild(x.r.el)})}
taskList.addEventListener('focusout',function(){setTimeout(function(){if(orderPending)reorderTasks()},0)});
document.querySelectorAll('#view-tasks .filters button').forEach(function(b){b.addEventListener('click',function(){
  taskList.dataset.filter=b.dataset.f;document.querySelectorAll('#view-tasks .filters button').forEach(function(x){x.setAttribute('aria-pressed',String(x===b))})})});
function taskStats(){var open=0,late=0,done=0,t0=today0();S.tasks.forEach(function(r){var d=r.data;if(d.done){done++;return}open++;var due=parseDate(d.due);if(due&&due<t0)late++});return {open:open,late:late,done:done,total:S.tasks.size}}

/* ---------- guests ---------- */
function guestStats(){var s={total:0,yes:0,pending:0,no:0,stay:0,parties:0,active:0,seated:0};
  S.guests.forEach(function(r){var d=r.data;if(!d.name)return;var p=persons(d);s.parties++;s.total+=p;
    if(d.rsvp==='yes')s.yes+=p;else if(d.rsvp==='no')s.no+=p;else s.pending+=p;
    if(d.rsvp!=='no'){s.active+=p;if(d.stay)s.stay+=p;if(d.table&&S.tables.has(d.table))s.seated+=p}});return s}
function paintGuest(r){paintFields(r,SPEC.guests);var cls=r.el.classList;cls.remove('ok','off');if(r.data.rsvp==='yes')cls.add('ok');else if(r.data.rsvp==='no')cls.add('off')}
function filterGuests(){var q=$('gSearch').value.trim().toLocaleLowerCase('el'),fr=$('gFilterRsvp').value,fs=$('gFilterSide').value,shown=0;
  S.guests.forEach(function(r){var d=r.data,ok=true;
    if(q&&String(d.name||'').toLocaleLowerCase('el').indexOf(q)<0)ok=false;
    if(fr&&(d.rsvp||'pending')!==fr)ok=false;if(fs&&d.side!==fs)ok=false;
    if(r.el.contains(document.activeElement))ok=true;r.el.hidden=!ok;if(ok)shown++});
  $('gShown').textContent=(q||fr||fs)&&S.guests.size?'Εμφανίζονται '+shown+' από '+S.guests.size:''}
['gSearch','gFilterRsvp','gFilterSide'].forEach(function(id){$(id).addEventListener('input',filterGuests)});

/* ---------- seating board ---------- */
var board=$('board'),selected=null;
function assign(gid,tid){if(!S.guests.has(gid))return;selected=null;if((S.guests.get(gid).data.table||'')===tid){renderBoard();return}save('guests',gid,{table:tid})}
function chip(id,d){var b=el('button','chip',d.name+' · '+persons(d));b.type='button';b.draggable=true;b.dataset.id=id;b.setAttribute('aria-pressed',String(selected===id));b.disabled=!canWrite||!db;
  b.addEventListener('dragstart',function(e){e.dataTransfer.setData('text/plain',id);e.dataTransfer.effectAllowed='move'});
  b.addEventListener('click',function(e){e.stopPropagation();selected=selected===id?null:id;board.querySelectorAll('.chip').forEach(function(c){c.setAttribute('aria-pressed',String(c.dataset.id===selected))})});
  return b}
function tcard(tid,title,sub,list,cls){var c=el('div','tcard '+cls);var h=el('h3');h.appendChild(el('span','',title));h.appendChild(el('small','',sub));c.appendChild(h);
  var box=el('div','chips');list.forEach(function(e){box.appendChild(chip(e[0],e[1].data))});c.appendChild(box);
  c.addEventListener('dragover',function(e){e.preventDefault();c.classList.add('target')});
  c.addEventListener('dragleave',function(){c.classList.remove('target')});
  c.addEventListener('drop',function(e){e.preventDefault();c.classList.remove('target');assign(e.dataTransfer.getData('text/plain'),tid)});
  c.addEventListener('click',function(){if(selected)assign(selected,tid)});
  return c}
function renderBoard(){
  var act=sorted('guests').filter(function(e){return e[1].data.name&&e[1].data.rsvp!=='no'});
  var sig=JSON.stringify([selected,canWrite&&!!db,act.map(function(e){var d=e[1].data;return [e[0],d.name,persons(d),d.table||'']}),sorted('tables').map(function(t){return [t[0],t[1].data.name,t[1].data.seats]})]);
  if(sig===board.dataset.sig)return;board.dataset.sig=sig;board.textContent='';
  var pool=act.filter(function(e){var t=e[1].data.table;return !t||!S.tables.has(t)});
  var pp=pool.reduce(function(n,e){return n+persons(e[1].data)},0);
  board.appendChild(tcard('','Χωρίς τραπέζι',pp+(pp===1?' άτομο':' άτομα'),pool,'pool'));
  sorted('tables').forEach(function(t){var tid=t[0],d=t[1].data,list=act.filter(function(e){return e[1].data.table===tid}),used=seatedAt(tid),seats=d.seats;
    var cls=seats!=null&&used>seats?'over':(seats!=null&&used===seats&&seats>0?'full':'');
    board.appendChild(tcard(tid,d.name||'Τραπέζι',seats!=null?used+' από '+seats:used+' άτομα',list,cls))})}
function paintTable(r){paintFields(r,SPEC.tables);var d=r.data,used=seatedAt(r.el.dataset.id),o=r.f.used;o.textContent='';r.el.classList.remove('late','ok');
  if(d.seats==null){o.textContent=used+(used===1?' άτομο':' άτομα');return}
  if(used>d.seats){r.el.classList.add('late');o.appendChild(el('span','pill bad',(used-d.seats)+' παραπάνω'))}
  else if(used===d.seats&&used>0){r.el.classList.add('ok');o.appendChild(el('span','pill good','Γεμάτο'))}
  else o.textContent=used+' από '+d.seats+' · '+(d.seats-used)+' ελεύθερες'}
$('copySeating').addEventListener('click',function(){var lines=[];
  sorted('tables').forEach(function(t){var tid=t[0],d=t[1].data,names=[];sorted('guests').forEach(function(e){var g=e[1].data;if(g.table===tid&&g.rsvp!=='no'&&g.name)names.push(g.name+' ('+persons(g)+')')});
    lines.push((d.name||'Τραπέζι')+' — '+seatedAt(tid)+(d.seats!=null?' από '+d.seats:'')+' άτομα: '+(names.join(', ')||'κανείς'))});
  var msg=$('copyMsg');if(!lines.length){msg.textContent='Δεν υπάρχουν τραπέζια για αντιγραφή.';return}
  try{navigator.clipboard.writeText(lines.join('\n')).then(function(){msg.textContent='Αντιγράφηκε. Επικολλήστε τη λίστα όπου θέλετε.'},function(){msg.textContent='Η αντιγραφή δεν επιτράπηκε από τον browser.'})}
  catch(e){msg.textContent='Η αντιγραφή δεν επιτράπηκε από τον browser.'}});

/* ---------- budget ---------- */
function paintBudget(r){paintFields(r,SPEC.budget);var d=r.data,p=planned(d),paid=d.paid||0,rest=p-paid,o=r.f.rest;o.textContent='';r.el.classList.remove('ok','late');
  if(p>0&&rest===0){r.el.classList.add('ok');o.appendChild(el('span','pill good','Εξοφλημένο'))}
  else if(rest<0){r.el.classList.add('late');o.appendChild(el('span','pill bad',money(-rest)+' παραπάνω'))}
  else o.textContent=money(rest)}
function budgetStats(){var p=0,paid=0;S.budget.forEach(function(r){p+=planned(r.data);paid+=r.data.paid||0});return {planned:p,paid:paid}}
function paintSummary(){var b=budgetStats(),p=b.planned,paid=b.paid;
  $('sumPlanned').textContent=money(p);$('sumPaid').textContent=money(paid);
  var tile=$('tileMargin');tile.classList.remove('bad','good');
  if(total==null){$('marginLabel').textContent='Περιθώριο';$('sumMargin').textContent='—'}
  else{var m=total-p;if(m<0){tile.classList.add('bad');$('marginLabel').textContent='Πάνω από το budget';$('sumMargin').textContent=money(-m)}
    else{tile.classList.add('good');$('marginLabel').textContent='Περιθώριο';$('sumMargin').textContent=money(m)}}
  var scale=Math.max(total||0,p,1);
  $('barPlanned').style.width=(100*p/scale)+'%';$('barPaid').style.width=(100*Math.min(paid,scale)/scale)+'%';
  $('bar').classList.toggle('over',total!=null&&p>total);
  $('legPaid').textContent='Πληρωμένα '+money(paid);$('legOpen').textContent='Απομένει να πληρωθούν '+money(Math.max(p-paid,0))}

/* ---------- vendors ---------- */
function paintVendor(r){paintFields(r,SPEC.vendors);var id=r.el.dataset.id,d=r.data,p=0,paid=0,n=0;
  S.budget.forEach(function(b){if(b.data.vendor===id){n++;p+=planned(b.data);paid+=b.data.paid||0}});
  r.f.linked.textContent=n?money(p)+' συμφωνημένα · '+money(paid)+' πληρωμένα':'';
  var cls=r.el.classList;cls.remove('ok','off','soon');if(d.status==='booked')cls.add('ok');else if(d.status==='no')cls.add('off');else if(d.status==='offer')cls.add('soon')}
function filterVendors(){var fc=$('vFilterCat').value,booked=0;S.vendors.forEach(function(r){var ok=!fc||r.data.cat===fc;if(r.el.contains(document.activeElement))ok=true;r.el.hidden=!ok;if(r.data.status==='booked')booked++});
  $('vMeta').textContent=S.vendors.size?booked+' κλεισμένοι από '+S.vendors.size:''}
$('vFilterCat').addEventListener('input',filterVendors);

/* ---------- overview ---------- */
function paintOverview(){var t=taskStats(),g=guestStats(),b=budgetStats(),booked=0;S.vendors.forEach(function(r){if(r.data.status==='booked')booked++});
  $('ovTasks').textContent=t.done+' από '+t.total;$('ovTasksBar').style.width=pct(t.done,t.total);
  $('ovTasksSub').textContent=t.late?(t.late===1?'1 εκπρόθεσμη':t.late+' εκπρόθεσμες'):(t.open?t.open+' εκκρεμείς':'');
  $('ovGuests').textContent=g.yes+' από '+g.total;$('ovGuestsBar').style.width=pct(g.yes,g.total);
  $('ovGuestsSub').textContent=g.total?g.pending+' εκκρεμούν · '+g.no+' δεν έρχονται':'';
  $('ovSeats').textContent=g.seated+' από '+g.active;$('ovSeatsBar').style.width=pct(g.seated,g.active);
  $('ovSeatsSub').textContent=S.tables.size?(S.tables.size===1?'1 τραπέζι':S.tables.size+' τραπέζια'):'';
  $('ovBudget').textContent=money(b.planned);$('ovBudgetBar').style.width=pct(b.planned,total||0);
  $('ovBudgetBarBox').classList.toggle('over',total!=null&&b.planned>total);$('ovBudgetBar').classList.toggle('soft',false);
  $('ovBudgetSub').textContent=(total!=null?'από budget '+money(total)+' · ':'')+'πληρωμένα '+money(b.paid);
  $('ovVendors').textContent=booked+' από '+S.vendors.size;$('ovVendorsBar').style.width=pct(booked,S.vendors.size);
  var cats={};S.vendors.forEach(function(r){if(r.data.cat&&r.data.status!=='no')cats[r.data.cat]=cats[r.data.cat]||r.data.status==='booked'});
  var open=Object.keys(cats).filter(function(c){return !cats[c]}).length;$('ovVendorsSub').textContent=open?(open===1?'1 κατηγορία χωρίς κλείσιμο':open+' κατηγορίες χωρίς κλείσιμο'):'';
  var list=$('ovNext');list.textContent='';
  var up=Array.from(S.tasks.values()).filter(function(r){return !r.data.done&&r.data.due&&r.data.title}).sort(function(x,y){return x.data.due<y.data.due?-1:1}).slice(0,6);
  up.forEach(function(r){var li=el('li'),due=parseDate(r.data.due),n=due?dayDiff(due,today0()):0;li.appendChild(el('span','',r.data.title+(r.data.who?' · '+r.data.who:'')));
    li.appendChild(el('span','',due?(n<0?'εκπρόθεσμη · ':'')+dateFmt.format(due):''));list.appendChild(li)});
  $('ovNextEmpty').hidden=up.length>0}

/* ---------- refresh everything derived ---------- */
function refresh(){
  S.tasks.forEach(paintTask);reorderTasks();
  var t=taskStats();var s=t.total?t.open+' εκκρεμείς από '+t.total:'';if(t.late)s+=' · '+t.late+(t.late===1?' εκπρόθεσμη':' εκπρόθεσμες');$('taskMeta').textContent=s;
  S.guests.forEach(paintGuest);filterGuests();
  var g=guestStats();$('gTotal').textContent=g.total;$('gYes').textContent=g.yes;$('gPending').textContent=g.pending;$('gNo').textContent=g.no;$('gStay').textContent=g.stay;
  $('gParties').textContent=g.parties?(g.parties===1?'σε 1 πρόσκληση':'σε '+g.parties+' προσκλήσεις'):'';
  S.tables.forEach(paintTable);renderBoard();
  S.budget.forEach(paintBudget);paintSummary();
  S.vendors.forEach(paintVendor);filterVendors();
  paintOverview();
  $('taskEmpty').hidden=!ready.tasks||S.tasks.size>0;$('guestEmpty').hidden=!ready.guests||S.guests.size>0;$('tableEmpty').hidden=!ready.tables||S.tables.size>0;
  $('budgetEmpty').hidden=!ready.budget||S.budget.size>0;$('vendorEmpty').hidden=!ready.vendors||S.vendors.size>0;
  applyWrite()}
function applyWrite(){var on=canWrite&&!!db;
  document.querySelectorAll('main input:not(.local),main select:not(.local),main .del,.chip').forEach(function(e){e.disabled=!on||(e.id==='total'&&!totalLoaded)});
  document.querySelectorAll('.del').forEach(function(b){b.hidden=!canWrite});
  [['addTask','tasks'],['addGuest','guests'],['bulkAdd','guests'],['addTable','tables'],['addBudget','budget'],['addVendor','vendors']].forEach(function(p){$(p[0]).disabled=!on||!ready[p[1]]});
  $('seedTasks').hidden=!(on&&ready.tasks&&S.tasks.size===0);$('seedBudget').hidden=!(on&&ready.budget&&S.budget.size===0)}

/* ---------- actions ---------- */
$('addTask').addEventListener('click',function(){if(taskList.dataset.filter==='done')$('f-all').click();create('tasks',{title:'',due:'',who:'',done:false},true)});
$('addGuest').addEventListener('click',function(){['gSearch','gFilterRsvp','gFilterSide'].forEach(function(id){$(id).value=''});create('guests',{name:'',side:'',adults:1,kids:null,phone:'',rsvp:'pending',invited:false,stay:false,table:'',note:''},true)});
$('addTable').addEventListener('click',function(){create('tables',{name:'Τραπέζι '+(S.tables.size+1),seats:10},false)});
$('addBudget').addEventListener('click',function(){create('budget',{name:'',estimate:null,quote:null,paid:null,vendor:'',note:''},true)});
$('addVendor').addEventListener('click',function(){$('vFilterCat').value='';create('vendors',{cat:'',name:'',contact:'',phone:'',status:'cand',quote:null,note:''},true)});
$('total').addEventListener('change',function(){if(!db||!totalLoaded)return;var v=num($('total').value);total=v;paintSummary();paintOverview();
  write('settings/main',function(){return db.doc('settings/main').set({total:v},{merge:true})})});
function seed(col,items,btn){if(!db||!canWrite||S[col].size)return;btn.disabled=true;var base=Date.now(),p=Promise.resolve();
  items.forEach(function(d,i){p=p.then(function(){var ref=db.collection(col).doc();d.created=base+i;return ref.set(d)})});
  p.catch(fail).then(function(){btn.disabled=false})}
$('bulkAdd').addEventListener('click',function(){var names=$('bulk').value.split('\n').map(function(s){return s.trim()}).filter(Boolean);if(!names.length||!db||!canWrite)return;
  var base=Date.now(),p=Promise.resolve(),btn=$('bulkAdd');btn.disabled=true;
  names.forEach(function(n,i){p=p.then(function(){return db.collection('guests').doc().set({name:n,side:'',adults:1,kids:null,phone:'',rsvp:'pending',invited:false,stay:false,table:'',note:'',created:base+i})})});
  p.then(function(){$('bulk').value='';notify(names.length===1?'Νέα πρόσκληση: '+names[0]:'Προστέθηκαν '+names.length+' προσκλήσεις')}).catch(fail).then(function(){btn.disabled=false})});
var TASK_SEED=[[230,'Κλείσιμο ημερομηνίας και ώρας με τον ιερέα'],[230,'Άδεια για τον χώρο της δεξίωσης'],[225,'Ορισμός κουμπάρων'],[215,'Πρώτη λίστα καλεσμένων'],[210,'Κλείσιμο φαγητού και ποτού'],[210,'Κλείσιμο μουσικής'],[210,'Κλείσιμο φωτογράφου και βίντεο'],[210,'Δέσμευση δωματίων για τους καλεσμένους'],[200,'Λύση για περίπτωση βροχής'],[190,'Ειδοποίηση «κρατήστε την ημερομηνία»'],[180,'Αναζήτηση νυφικού'],[150,'Επίσκεψη στον χώρο, μετρήσεις, δοκιμή φαγητού'],[150,'Κλείσιμο στολισμού και λουλουδιών'],[140,'Ενοικίαση εξοπλισμού: τραπέζια, καρέκλες, φωτισμός, ήχος'],[130,'Κοστούμι γαμπρού'],[120,'Βέρες'],[110,'Μεταφορά καλεσμένων'],[100,'Παραγγελία προσκλητηρίων και μπομπονιέρων'],[90,'Έναρξη δικαιολογητικών για την άδεια γάμου'],[75,'Αποστολή προσκλητηρίων'],[60,'Οριστικό μενού'],[60,'Τούρτα και γλυκά'],[45,'Κατάθεση δικαιολογητικών και έκδοση άδειας γάμου'],[40,'Πρόβα νυφικού'],[38,'Προθεσμία απαντήσεων καλεσμένων'],[21,'Δοκιμή κομμωτηρίου και μακιγιάζ'],[14,'Τελικός αριθμός ατόμων στο φαγητό'],[10,'Σχέδιο θέσεων'],[7,'Ωρολόγιο πρόγραμμα ημέρας σε όλους τους επαγγελματίες'],[5,'Τελικές πληρωμές'],[2,'Έλεγχος πρόγνωσης καιρού'],[-30,'Δήλωση του γάμου στο ληξιαρχείο']];
$('seedTasks').addEventListener('click',function(){var t0=today0();seed('tasks',TASK_SEED.map(function(x){var d=new Date(WEDDING);d.setDate(d.getDate()-x[0]);if(d<t0){d=new Date(t0);d.setDate(d.getDate()+14)}return {title:x[1],due:iso(d),who:'',done:false}}),$('seedTasks'))});
var BUDGET_SEED=['Φαγητό και ποτό','Ενοικίαση εξοπλισμού','Λύση για βροχή','Ρεύμα, φωτισμός, ήχος','Μουσική','Φωτογράφος και βίντεο','Στολισμός και λουλούδια','Νυφικό, κοστούμι, κομμωτήριο','Βέρες','Προσκλητήρια και μπομπονιέρες','Εκκλησία και παράβολα','Μεταφορά καλεσμένων','Τούρτα και γλυκά','Καθαριότητα και τουαλέτες','Απρόβλεπτα'];
$('seedBudget').addEventListener('click',function(){seed('budget',BUDGET_SEED.map(function(n){return {name:n,estimate:null,quote:null,paid:null,vendor:'',note:''}}),$('seedBudget'))});

/* ---------- data ---------- */
var loadTimer=null,LISTS={tasks:'taskList',guests:'guestList',tables:'tableList',budget:'budgetList',vendors:'vendorList'};
function loaded(snap){if(snap&&snap.metadata&&snap.metadata.fromCache)return;clearTimeout(loadTimer);
  if(statusEl.textContent.indexOf('Φόρτωση')===0||statusEl.textContent.indexOf('αργούν')>=0)setStatus(canWrite?'':'Βλέπετε τα δεδομένα χωρίς δικαίωμα αλλαγών.')}
function start(){
  loadTimer=setTimeout(function(){setStatus('Τα δεδομένα αργούν να φορτώσουν. Ό,τι βλέπετε μπορεί να μην είναι ενημερωμένο.')},10000);
  Object.keys(LISTS).forEach(function(col){db.collection(col).onSnapshot(function(snap){ready[col]=true;sync(col,$(LISTS[col]),SPEC[col],snap);refresh();loaded(snap)},dead)});
  db.doc('settings/main').onSnapshot(function(snap){if(!snap.metadata||!snap.metadata.fromCache)totalLoaded=true;
    totalExists=snap.exists;var d=snap.exists?snap.data():null;total=d&&d.total!=null?d.total:null;setVal($('total'),total);
    topics=d&&d.ntfy||{};if(me)setVal($('ntfyTopic'),topics[me.uid]||'');paintSummary();paintOverview();applyWrite()},dead)}
function dead(e){clearTimeout(loadTimer);
  if(e&&e.code==='permission-denied'){$('app').hidden=true;$('gate').hidden=false;$('signIn').hidden=true;$('gateOut').hidden=false;
    $('gateMsg').textContent='Ο λογαριασμός '+(me&&me.email||'')+' δεν έχει πρόσβαση σε αυτή την οργάνωση. Συνδεθείτε με άλλον λογαριασμό.';return}
  setStatus('Η σύνδεση με τα δεδομένα διακόπηκε. Ανοίξτε ξανά τη σελίδα.',true);db=null;applyWrite()}
refresh();
/* ---------- ntfy settings ---------- */
function ntfyMsg(t){$('ntfyMsg').textContent=t}
$('ntfyRandom').addEventListener('click',function(){var a=new Uint8Array(12);crypto.getRandomValues(a);$('ntfyTopic').value='gamos-'+Array.prototype.map.call(a,function(b){return ('0'+b.toString(16)).slice(-2)}).join('')});
$('ntfySave').addEventListener('click',function(){if(!db||!me||!totalLoaded)return;var t=$('ntfyTopic').value.trim();
  if(t&&!/^[A-Za-z0-9_-]{8,64}$/.test(t)){ntfyMsg('Το όνομα θέλει 8 έως 64 λατινικούς χαρακτήρες, αριθμούς, παύλες ή κάτω παύλες.');return}
  var p={ntfy:{}};p.ntfy[me.uid]=t;write('settings/main',function(){return db.doc('settings/main').set(p,{merge:true})}).then(function(){ntfyMsg(t?'Αποθηκεύτηκε. Γραφτείτε στο ίδιο κανάλι από την εφαρμογή ntfy.':'Οι ειδοποιήσεις σας απενεργοποιήθηκαν.')})});
$('ntfyTest').addEventListener('click',function(){var t=$('ntfyTopic').value.trim();if(!t){ntfyMsg('Γράψτε πρώτα το όνομα του καναλιού.');return}
  send(t,'Γάμος · δοκιμή','Οι ειδοποιήσεις δουλεύουν.').then(function(r){ntfyMsg(r.ok?'Στάλθηκε. Αν δεν τη δείτε στο κινητό, ελέγξτε ότι γραφτήκατε στο ίδιο κανάλι.':'Η υπηρεσία απάντησε με σφάλμα '+r.status+'.')},function(){ntfyMsg('Δεν ήταν δυνατή η αποστολή. Ελέγξτε τη σύνδεση.')})});
/* ---------- sign-in ---------- */
if(!window.firebase||!window.FIREBASE_CONFIG){$('gateMsg').textContent='Η εφαρμογή δεν φόρτωσε πλήρως. Ελέγξτε τη σύνδεση και ανοίξτε ξανά τη σελίδα.';$('signIn').hidden=true;return}
firebase.initializeApp(window.FIREBASE_CONFIG);
var auth=firebase.auth(),fs=firebase.firestore(),ROOT='weddings/main/';
$('signIn').addEventListener('click',function(){auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(function(e){var c=e&&e.code;
  $('gateMsg').textContent=c==='auth/unauthorized-domain'?'Η διεύθυνση αυτής της σελίδας δεν έχει δηλωθεί στο Firebase (Authentication, Settings, Authorized domains).':
    c==='auth/popup-blocked'?'Ο browser μπλόκαρε το παράθυρο σύνδεσης. Επιτρέψτε τα αναδυόμενα παράθυρα και δοκιμάστε ξανά.':
    c==='auth/operation-not-allowed'?'Η σύνδεση με Google δεν έχει ενεργοποιηθεί στο Firebase.':
    c==='auth/popup-closed-by-user'||c==='auth/cancelled-popup-request'?'Η σύνδεση ακυρώθηκε. Δοκιμάστε ξανά.':'Η σύνδεση απέτυχε. Δοκιμάστε ξανά.'})});
function out(){flush();auth.signOut().then(function(){location.reload()})}
$('signOut').addEventListener('click',out);$('gateOut').addEventListener('click',out);
var started=false;
auth.onAuthStateChanged(function(u){me=u;
  if(!u){$('gate').hidden=false;$('app').hidden=true;return}
  $('gate').hidden=true;$('app').hidden=false;$('who').textContent=u.email||u.displayName||'';
  if(started)return;started=true;
  db={doc:function(p){return fs.doc(ROOT+p)},collection:function(c){return fs.collection(ROOT+c)}};start()});
})();
