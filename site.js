/* Σελίδα διαμονής. Οι καλεσμένοι διαβάζουν χωρίς σύνδεση τη συλλογή public/main/hotels του Firestore.
   Το ζευγάρι συνδέεται με Google και, αν οι κανόνες του το επιτρέπουν, βλέπει τη «Διαχείριση». */
(function(){
'use strict';
var $=function(id){return document.getElementById(id)};
function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
function num(v){if(v===''||v==null)return null;var n=Number(v);return isFinite(n)?n:null}
var dfmt=new Intl.DateTimeFormat('el-GR',{day:'numeric',month:'long',year:'numeric'});
function fmtDate(ms){var d=new Date(ms);return isNaN(d)?'':dfmt.format(d)}
function webUrl(u){u=String(u||'').trim();if(!u)return '';if(/^https?:\/\//i.test(u))return u;if(/^[\w-]+(\.[\w-]+)+/.test(u))return 'https://'+u;return ''}
var statusEl=$('status');
function setStatus(t,bad){statusEl.hidden=!t;statusEl.textContent=t||'';statusEl.classList.toggle('bad',!!bad)}

var db=null,auth=null,me=null,admin=false,managing=false;
var live=new Map(),loaded=false,notes=new Map(),rows=new Map(),chains={},pendingFocus=null,site={};
var PUB='public/main/',PRIV='weddings/main/';
var DEFAULT_CENTER=[39.523,21.100]; /* περίπου τα Πράμαντα· το ακριβές σημείο το ορίζει το ζευγάρι */

/* ---------- guest view ---------- */
var villageFilter='';
function km(h){if(site.lat==null||site.lng==null||h.lat==null||h.lng==null)return null;var r=Math.PI/180,a=Math.sin((h.lat-site.lat)*r/2),b=Math.sin((h.lng-site.lng)*r/2);
  return 12742*Math.asin(Math.sqrt(a*a+Math.cos(site.lat*r)*Math.cos(h.lat*r)*b*b))}
function kmText(d){return d<0.15?'δίπλα στον γάμο':'περίπου '+(d<10?d.toFixed(1).replace('.',','):Math.round(d))+' χλμ από τον γάμο, σε ευθεία'}
function near(h){return h.minutes!=null?h.minutes:(km(h)!=null?km(h)*4:Infinity)}
function dirUrl(h){var u='https://www.google.com/maps/dir/?api=1&destination=',m=/query_place_id=([\w-]+)/.exec(h.maps||'');
  u+=(h.lat!=null&&h.lng!=null)?h.lat+','+h.lng:encodeURIComponent(h.name+' '+(h.village||'Πράμαντα'));return m?u+'&destination_place_id='+m[1]:u}
function hue(t){var n=0;t=String(t||'');for(var i=0;i<t.length;i++)n=(n*31+t.charCodeAt(i))%997;return 198+n%28}
function telHref(p){return 'tel:'+String(p).replace(/[^\d+]/g,'')}
function renderChips(all){var box=$('chips'),count={};all.forEach(function(h){var v=h.village||'';if(v)count[v]=(count[v]||0)+1});
  var vs=Object.keys(count).sort(function(a,b){return count[b]-count[a]||a.localeCompare(b,'el')});
  if(villageFilter&&!count[villageFilter])villageFilter='';box.hidden=vs.length<2;box.textContent='';if(vs.length<2)return;
  [''].concat(vs).forEach(function(v){var b=el('button','chip',v?v+' '+count[v]:'Όλα '+all.length);b.type='button';b.setAttribute('aria-pressed',String(villageFilter===v));
    b.addEventListener('click',function(){villageFilter=v;renderGuest()});box.appendChild(b)})}
function state(h){if(h.free==null)return{k:'none',t:'Ρωτήστε το κατάλυμα'};
  if(h.free<=0)return{k:'bad',t:'Πλήρες'};if(h.free<=2)return{k:'warn',t:'Τελευταία δωμάτια'};return{k:'good',t:'Διαθέσιμα'}}
function rank(h){return h.free==null?1:(h.free>0?0:2)}
function inf(v){return v==null?Infinity:v}
function named(){return Array.from(live.values()).filter(function(h){return h&&h.name})}
function mapsUrl(h){var m=webUrl(h.maps);if(m)return m;
  if(h.lat!=null&&h.lng!=null)return 'https://www.google.com/maps?q='+h.lat+','+h.lng;
  return 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(h.name+' '+(h.village||'Πράμαντα'))}
function renderGuest(){var all=named(),arr=all.slice(),mode=$('sort').value;renderChips(all);
  if(villageFilter)arr=arr.filter(function(h){return h.village===villageFilter});
  if($('onlyFree').checked)arr=arr.filter(function(h){return h.free==null||h.free>0});
  arr.sort(function(a,b){
    if(mode==='near')return near(a)-near(b)||rank(a)-rank(b);
    if(mode==='price')return inf(a.price)-inf(b.price)||rank(a)-rank(b);
    return rank(a)-rank(b)||near(a)-near(b)||String(a.name).localeCompare(String(b.name),'el')});
  var list=$('list');list.textContent='';
  arr.forEach(function(h){var s=state(h),c=el('article','card s-'+s.k);c.id='card-'+h.id;
    if(typeof h.photo==='string'&&h.photo.indexOf('data:image/')===0){var im=el('img');im.src=h.photo;im.alt='Φωτογραφία: '+h.name;im.loading='lazy';c.appendChild(im)}
    else{var ph=el('div','ph');ph.style.setProperty('--h',hue(h.village||h.name));ph.appendChild(el('span','ph-l',String(h.name).trim().charAt(0).toUpperCase()));if(h.village)ph.appendChild(el('span','ph-v',h.village));ph.setAttribute('aria-hidden','true');c.appendChild(ph)}
    var b=el('div','body');c.appendChild(b);
    b.appendChild(el('h2','',h.name));
    var where=[];if(h.village)where.push(h.village);
    if(h.minutes!=null)where.push(h.minutes<=0?'στην πλατεία':h.minutes+' λεπτά από την πλατεία');
    if(where.length)b.appendChild(el('p','where',where.join(' · ')));
    var d=km(h);if(d!=null)b.appendChild(el('p','dist',kmText(d)));
    var av=el('div','avail');
    if(h.free!=null){av.appendChild(el('b','',String(Math.max(h.free,0))));
      av.appendChild(el('span','',h.rooms!=null?'από '+h.rooms+' δωμάτια ελεύθερα':(h.free===1?'δωμάτιο ελεύθερο':'δωμάτια ελεύθερα')))}
    av.appendChild(el('span','pill '+s.k,s.t));b.appendChild(av);
    var dl=el('dl','facts');
    if(h.rooms!=null){dl.appendChild(el('dt','','Μέγεθος'));dl.appendChild(el('dd','',h.rooms+(h.rooms===1?' δωμάτιο':' δωμάτια')+(h.beds!=null?' · '+h.beds+' κλίνες':'')))}
    if(h.price!=null){dl.appendChild(el('dt','','Τιμή'));dl.appendChild(el('dd','','από '+h.price+' € τη βραδιά'))}
    if(h.phone){dl.appendChild(el('dt','','Τηλέφωνο'));var dd=el('dd'),a=el('a','',h.phone);a.href=telHref(h.phone);dd.appendChild(a);dl.appendChild(dd)}
    if(dl.children.length)b.appendChild(dl);
    if(h.guestNote)b.appendChild(el('p','gnote',h.guestNote));
    var links=el('div','links'),u=webUrl(h.url);
    if(h.phone){var t=el('a','main','Κλήση');t.href=telHref(h.phone);links.appendChild(t)}
    var g=el('a',h.phone?'':'main','Οδηγίες');g.href=dirUrl(h);g.target='_blank';g.rel='noopener';links.appendChild(g);
    if(u){var w=el('a','','Ιστοσελίδα');w.href=u;w.target='_blank';w.rel='noopener';links.appendChild(w)}
    if(map&&h.lat!=null&&h.lng!=null){var sm=el('button','','Στον χάρτη');sm.type='button';sm.addEventListener('click',function(){focusPin(h.id)});links.appendChild(sm)}
    b.appendChild(links);
    if(h.updated){var up=fmtDate(h.updated);if(up)b.appendChild(el('p','upd','Ενημερώθηκε '+up))}
    list.appendChild(c)});
  var freeRooms=0,known=false;all.forEach(function(h){if(h.free!=null){known=true;freeRooms+=Math.max(h.free,0)}});
  var s=all.length?(all.length===1?'1 κατάλυμα':all.length+' καταλύματα'):'';
  if(all.length&&known)s+=' · '+(freeRooms===1?'1 ελεύθερο δωμάτιο':freeRooms+' ελεύθερα δωμάτια');
  $('sum').textContent=s;
  var emp=$('empty');emp.hidden=arr.length>0;
  emp.textContent=all.length?'Κανένα κατάλυμα δεν ταιριάζει με τα φίλτρα που διαλέξατε.':(loaded?'Τα καταλύματα θα ανακοινωθούν σύντομα.':'Φόρτωση καταλυμάτων…')}
$('share').addEventListener('click',function(){var b=this,u=location.origin+location.pathname,done=function(t){b.textContent=t;setTimeout(function(){b.textContent='Στείλτε τη σελίδα'},2500)};
  if(navigator.share){navigator.share({title:document.title,text:'Πού θα μείνετε για τον γάμο στα Πράμαντα',url:u}).catch(function(){});return}
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(u).then(function(){done('Ο σύνδεσμος αντιγράφηκε')},function(){done(u)});else done(u)});
$('sort').addEventListener('change',renderGuest);$('onlyFree').addEventListener('change',renderGuest);

/* ---------- map ---------- */
var map=null,layer=null,picking=null,fitted=false,marks=new Map();
function focusPin(id){var mk=marks.get(id);if(!map||!mk)return;$('mapBox').scrollIntoView({behavior:'smooth',block:'center'});map.setView(mk.getLatLng(),Math.max(map.getZoom(),16));mk.openPopup()}
var COLORS={good:'#2f7d4f',warn:'#a86a12',bad:'#b03a34',none:'#55657c'};
function initMap(){if(map||!window.L)return;$('mapBox').hidden=false;
  map=L.map('map',{scrollWheelZoom:false}).setView(DEFAULT_CENTER,13);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(map);
  layer=L.layerGroup().addTo(map);
  map.on('click',function(e){if(!picking)return;var p=picking;stopPick();var lat=+e.latlng.lat.toFixed(6),lng=+e.latlng.lng.toFixed(6);
    if(p.type==='wedding')write('site',function(){return db.doc(PUB+'settings/site').set({lat:lat,lng:lng},{merge:true})});
    else save(p.id,{lat:lat,lng:lng})})}
function pin(color){return L.divIcon({className:'pin',iconSize:[28,38],iconAnchor:[14,37],popupAnchor:[0,-34],
  html:'<svg viewBox="0 0 28 38" width="28" height="38" aria-hidden="true"><path d="M14 1C6.8 1 1 6.8 1 14c0 9.4 13 23 13 23s13-13.600 13-23C27 6.800 21.200 1 14 1z" fill="'+color+'" stroke="#fff" stroke-width="2"/><circle cx="14" cy="14" r="5" fill="#fff"/></svg>'})}
function popup(h,s){var b=el('div','pop');b.appendChild(el('strong',null,h.name));
  if(h.village)b.appendChild(el('div','pop-sub',h.village));
  b.appendChild(el('div','pop-st',h.free!=null?Math.max(h.free,0)+' ελεύθερα δωμάτια':s.t));
  if(h.phone){var t=el('a',null,h.phone);t.href='tel:'+h.phone.replace(/[^+\d]/g,'');b.appendChild(t)}
  var row=el('div','pop-links'),g=el('a','btn','Οδηγίες');g.href=dirUrl(h);g.target='_blank';g.rel='noopener';row.appendChild(g);
  var c=$('card-'+h.id);if(c&&!managing){var d=el('button','btn','Λεπτομέρειες');d.type='button';d.addEventListener('click',function(){map.closePopup();c.scrollIntoView({behavior:'smooth',block:'center'});c.classList.add('flash');setTimeout(function(){c.classList.remove('flash')},1600)});row.appendChild(d)}
  b.appendChild(row);return b}
function renderMap(){if(!map)return;layer.clearLayers();marks.clear();var pts=[];
  if(site.lat!=null&&site.lng!=null){pts.push([site.lat,site.lng]);
    L.circleMarker([site.lat,site.lng],{radius:11,color:'#fff',weight:3,fillColor:'#1d5fb0',fillOpacity:1}).bindTooltip('Ο γάμος',{permanent:true,direction:'top',offset:[0,-10]}).addTo(layer)}
  named().forEach(function(h){if(h.lat==null||h.lng==null)return;pts.push([h.lat,h.lng]);var s=state(h);
    var mk=L.marker([h.lat,h.lng],{icon:pin(COLORS[s.k]),title:h.name,riseOnHover:true}).addTo(layer);
    mk.bindPopup(function(){return popup(h,s)},{maxWidth:260,closeButton:true});marks.set(h.id,mk);
    mk.on('click',function(){if(picking)mk.closePopup()})});
  if(pts.length&&!fitted&&!picking){fitted=true;if(pts.length===1)map.setView(pts[0],14);else map.fitBounds(pts,{padding:[40,40],maxZoom:15})}}
function startPick(p,label){if(!map){setStatus('Ο χάρτης δεν φόρτωσε, οπότε δεν μπορεί να οριστεί θέση. Ανανεώστε τη σελίδα.',true);return}
  picking=p;$('map').classList.add('picking');var n=$('pickNote');n.hidden=false;n.textContent='Πατήστε πάνω στον χάρτη το σημείο για: '+label+'. Μεγεθύνετε πρώτα όσο χρειάζεται.';
  $('mapBox').scrollIntoView({behavior:'smooth',block:'center'})}
function stopPick(){picking=null;$('map').classList.remove('picking');$('pickNote').hidden=true}
$('pickWedding').addEventListener('click',function(){startPick({type:'wedding'},'τον γάμο (εκκλησία ή πλατεία)')});

/* ---------- writes ---------- */
function fail(e){var c=e&&e.code;
  if(c==='permission-denied')setStatus('Ο λογαριασμός σας δεν έχει δικαίωμα αλλαγών στα καταλύματα. Ελέγξτε τους κανόνες του Firebase.',true);
  else setStatus('Η αλλαγή δεν αποθηκεύτηκε. Ελέγξτε τη σύνδεση και δοκιμάστε ξανά.',true)}
function write(key,fn){chains[key]=(chains[key]||Promise.resolve()).then(fn).catch(fail);return chains[key]}
function save(id,patch){if(!db||!admin)return;patch.updated=Date.now();write('h/'+id,function(){return db.doc(PUB+'hotels/'+id).update(patch)})}
function setVal(input,v){if(document.activeElement===input)return;var s=v==null?'':String(v);if(input.value!==s)input.value=s}

/* ---------- photo ---------- */
function shrink(file,max,q){return new Promise(function(res,rej){var url=URL.createObjectURL(file),im=new Image();
  im.onload=function(){var k=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);
    c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(url);res(c.toDataURL('image/jpeg',q))};
  im.onerror=function(){URL.revokeObjectURL(url);rej(new Error('image'))};im.src=url})}
function setPhoto(id,file,msg){msg.textContent='Επεξεργασία φωτογραφίας…';
  shrink(file,1000,0.72).then(function(d){return d.length>450000?shrink(file,760,0.6):d}).then(function(d){
    if(d.length>700000){msg.textContent='Η φωτογραφία είναι πολύ μεγάλη. Δοκιμάστε μια μικρότερη.';return}
    save(id,{photo:d});msg.textContent='Η φωτογραφία αποθηκεύτηκε.'},function(){msg.textContent='Το αρχείο δεν διαβάζεται ως εικόνα. Δοκιμάστε JPG ή PNG.'})}

/* ---------- manage view ---------- */
var FIELDS=[['name','Όνομα καταλύματος','text','w3'],['village','Χωριό','text','w3'],['rooms','Δωμάτια συνολικά','number',''],['free','Ελεύθερα','number','w2'],['price','Τιμή από (€/βραδιά)','number',''],['minutes','Λεπτά από πλατεία','number',''],['phone','Τηλέφωνο','tel',''],
  ['url','Ιστοσελίδα ή σελίδα κράτησης','url','w3'],['maps','Σύνδεσμος Google Maps (προαιρετικό)','url','w3'],['guestNote','Σημείωση για καλεσμένους','text','w6']];
function manageRow(id){var row=el('div','mrow');row.dataset.id=id;var f={};
  FIELDS.forEach(function(d){var name=d[0],lab=el('label',d[3]);lab.appendChild(document.createTextNode(d[1]));
    var i=el('input');i.type=d[2]==='url'?'text':d[2];i.id=name+'-'+id;lab.htmlFor=i.id;if(d[2]==='number'){i.min='0';i.step='1';i.inputMode='numeric'}if(d[2]==='url'){i.inputMode='url';i.autocapitalize='off'}
    function commit(){var p={};p[name]=d[2]==='number'?num(i.value):i.value.trim();save(id,p)}
    i.addEventListener('change',commit);f[name]=i;
    if(name==='free'){var box=el('div','step'),minus=el('button','','−'),plus=el('button','','+');minus.type=plus.type='button';
      minus.id='minus-'+id;plus.id='plus-'+id;minus.setAttribute('aria-label','Ένα δωμάτιο λιγότερο');plus.setAttribute('aria-label','Ένα δωμάτιο περισσότερο');
      minus.addEventListener('click',function(){i.value=Math.max((num(i.value)||0)-1,0);commit()});
      plus.addEventListener('click',function(){i.value=(num(i.value)||0)+1;commit()});
      box.appendChild(minus);box.appendChild(i);box.appendChild(plus);lab.appendChild(box)}
    else lab.appendChild(i);
    row.appendChild(lab)});
  /* φωτογραφία και θέση */
  var media=el('div','media');f.thumb=el('img');f.thumb.alt='';f.thumb.hidden=true;media.appendChild(f.thumb);
  var fl=el('label');fl.appendChild(document.createTextNode('Φωτογραφία'));var file=el('input');file.type='file';file.accept='image/*';file.id='photo-'+id;fl.htmlFor=file.id;fl.appendChild(file);media.appendChild(fl);
  f.rm=el('button','','Αφαίρεση φωτογραφίας');f.rm.type='button';f.rm.id='rmphoto-'+id;f.rm.hidden=true;media.appendChild(f.rm);
  f.pick=el('button','','Ορισμός θέσης στον χάρτη');f.pick.type='button';f.pick.id='pick-'+id;media.appendChild(f.pick);
  f.msg=el('span');f.msg.setAttribute('role','status');media.appendChild(f.msg);row.appendChild(media);
  file.addEventListener('change',function(){if(file.files&&file.files[0])setPhoto(id,file.files[0],f.msg);file.value=''});
  f.rm.addEventListener('click',function(){save(id,{photo:''});f.msg.textContent='Η φωτογραφία αφαιρέθηκε.'});
  f.pick.addEventListener('click',function(){var h=live.get(id)||{};startPick({type:'hotel',id:id},h.name||'το κατάλυμα')});
  var nl=el('label','w6');nl.appendChild(document.createTextNode('Εσωτερική σημείωση (δεν τη βλέπουν οι καλεσμένοι)'));
  var ta=el('textarea');ta.id='inote-'+id;ta.rows=1;nl.htmlFor=ta.id;nl.appendChild(ta);row.appendChild(nl);f.inote=ta;
  ta.addEventListener('change',function(){var v=ta.value.trim();write('n/'+id,function(){return db.doc(PRIV+'hotelnotes/'+id).set({note:v})})});
  var foot=el('div','mfoot');f.upd=el('span');foot.appendChild(f.upd);
  var del=el('button','del','Διαγραφή καταλύματος');del.type='button';del.id='del-'+id;var t=null;
  del.addEventListener('click',function(){if(!del.classList.contains('sure')){del.classList.add('sure');del.textContent='Σίγουρα διαγραφή;';t=setTimeout(function(){del.classList.remove('sure');del.textContent='Διαγραφή καταλύματος'},3500);return}
    clearTimeout(t);write('h/'+id,function(){return db.doc(PUB+'hotels/'+id).delete()});write('n/'+id,function(){return db.doc(PRIV+'hotelnotes/'+id).delete()})});
  foot.appendChild(del);row.appendChild(foot);
  return {el:row,f:f}}
function paintRow(id){var r=rows.get(id),h=live.get(id);if(!r||!h)return;
  FIELDS.forEach(function(d){setVal(r.f[d[0]],h[d[0]])});
  setVal(r.f.inote,notes.get(id)||'');
  var has=typeof h.photo==='string'&&h.photo.indexOf('data:image/')===0;r.f.thumb.hidden=!has;if(has&&r.f.thumb.src!==h.photo)r.f.thumb.src=h.photo;r.f.rm.hidden=!has;
  r.f.pick.textContent=h.lat!=null?'Αλλαγή θέσης στον χάρτη':'Ορισμός θέσης στον χάρτη';
  r.f.upd.textContent=(h.lat!=null?'Έχει θέση στον χάρτη. ':'Δεν έχει θέση στον χάρτη. ')+(h.updated?'Τελευταία αλλαγή '+fmtDate(h.updated):'')}
function syncManage(){if(!admin)return;var mlist=$('mlist');
  var ids=Array.from(live.keys()).sort(function(a,b){return (live.get(a).created||0)-(live.get(b).created||0)});
  ids.forEach(function(id){var r=rows.get(id);if(!r){r=manageRow(id);rows.set(id,r);mlist.appendChild(r.el)}paintRow(id);
    if(pendingFocus===id){pendingFocus=null;if(managing)setTimeout(function(){r.f.name.focus()},0)}});
  rows.forEach(function(r,id){if(!live.has(id)){r.el.remove();rows.delete(id)}});
  $('mempty').hidden=live.size>0;$('addHotel').disabled=!loaded}
function showManage(on){managing=on;$('manage').hidden=!on;$('guest').hidden=on;$('manageBtn').setAttribute('aria-pressed',String(on));
  $('manageBtn').textContent=on?'Προβολή καλεσμένων':'Διαχείριση';if(on)syncManage();else{stopPick();renderGuest()}}
$('manageBtn').addEventListener('click',function(){showManage(!managing)});
/* Έτοιμη λίστα: όνομα, χωριό, τηλέφωνο, θέση και σύνδεσμος Google Maps. Δωμάτια, τιμές και διαθεσιμότητα τα συμπληρώνει το ζευγάρι. */
var SEED=[
 ['Oikies Katogi','Πράμαντα','+30 699 891 3714',39.5227738,21.1026266,'ChIJ18Iwn7VZWRMRfkjCviiWTZY'],
 ['Archontiko Vourloka','Πράμαντα','+30 697 374 0901',39.5216411,21.1040198,'ChIJGU4-0LJZWRMR-7Mle5GcXmE'],
 ['Armonia','Πράμαντα','+30 693 697 5765',39.5230487,21.1061354,'ChIJfVSfEwBZWRMRD6xIgikWiHA'],
 ["Sofia's House",'Πράμαντα','',39.5226055,21.1046321,'ChIJpwhuQPFZWRMRcCN_ncNZfo0'],
 ['Liontos Rooms','Πράμαντα','+30 697 754 3217',39.5243528,21.0931636,'ChIJEVYRMQXjWxMRoWKUXXnQoFI'],
 ['Remvi Guest House','Πράμαντα','+30 693 676 2693',39.5249733,21.0941105,'ChIJ6T6j-EtZWRMR14NJWxYHzMI'],
 ['Anavasi Mountain Resort','Τσόπελα','+30 2659 061141',39.5211762,21.1193915,'ChIJo1aZG_NYWRMRgBJeXpDDx7U'],
 ['Orizontes Tzoumerkon Hotel Resort','Τσόπελα','+30 2659 061002',39.518161,21.120722,'ChIJnbHC6IVYWRMR9H88Bx7_ksM'],
 ['Bal de neige','Τσόπελα','+30 2659 061353',39.5185226,21.1236407,'ChIJ4W0UeRVZWRMR5BXgPw9beYY'],
 ['Hotel Tzoumerka','Τσόπελα','+30 2659 061590',39.5185202,21.1242945,'ChIJw5w9UvFYWRMRvJVwDkjMABE'],
 ['Koferita Hotel','Μελισσουργοί','+30 2659 063909',39.5120871,21.1411754,'ChIJVeKB9qlZWRMRXK1IoMUDSEE'],
 ['Agathi','Μελισσουργοί','+30 2659 061200',39.5076081,21.1451177,'ChIJIyNlzQBZWRMRr8zJTITAKm8'],
 ['Archontiko Tzoumerkon','Άγναντα','+30 2685 031777',39.4737316,21.0814314,'ChIJNU6Fzk_9WxMRmFofTU7IOn4']
];
var seeding=false,siteLoaded=false;
function seedNow(btn){if(!db||!admin||!loaded||seeding)return;
  var have=new Set(named().map(function(h){return h.name.trim().toLowerCase()}));
  var todo=SEED.filter(function(x){return !have.has(x[0].toLowerCase())});
  if(!todo.length){if(btn)btn.textContent='Υπάρχουν ήδη όλα';return}
  seeding=true;if(btn)btn.disabled=true;var t=Date.now();
  Promise.all(todo.map(function(x,i){return db.collection(PUB+'hotels').doc().set({name:x[0],village:x[1],rooms:null,free:null,price:null,minutes:null,phone:x[2],url:'',
    maps:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(x[0]+' '+x[1])+'&query_place_id='+x[5],guestNote:'',photo:'',lat:x[3],lng:x[4],created:t+i,updated:t})}))
  .then(function(){fitted=false;renderMap();if(btn)btn.textContent='Προστέθηκαν '+todo.length+' καταλύματα';return db.doc(PUB+'settings/site').set({seeded:true},{merge:true})})
  .catch(fail).then(function(){seeding=false;if(btn)btn.disabled=false})}
/* Την πρώτη φορά που μπαίνει διαχειριστής και η λίστα είναι άδεια, η έτοιμη λίστα μπαίνει μόνη της. */
function maybeSeed(){if(admin&&loaded&&siteLoaded&&!seeding&&live.size===0&&!site.seeded)seedNow($('seedHotels'))}
$('seedHotels').addEventListener('click',function(){seedNow(this)});
/* Επίσημα στοιχεία από το μητρώο του Ξενοδοχειακού Επιμελητηρίου (δωμάτια, κλίνες, ιστοσελίδα). Μπαίνουν μία φορά και δεν πατάνε ό,τι έχει γράψει το ζευγάρι. */
var XEE={'orizontes tzoumerkon hotel resort':[12,26,'https://www.orizontestzoumerkon.gr'],'anavasi mountain resort':[15,34,'https://www.anavasihotel.gr'],
 'archontiko vourloka':[5,10,''],'hotel tzoumerka':[20,38,''],'koferita hotel':[12,29,'https://www.koferitahotel.gr']};
var PHILO=['Philoxenion','Τσόπελα','+30 2659 061000',39.5225199,21.1240938,'ChIJhUMiy-tZWRMRA6AiWk5BpIc',10,26,'https://philoxenion.com'];
var xeeBusy=false;
function maybeXee(){if(!(admin&&loaded&&siteLoaded)||xeeBusy||seeding||site.xee1||live.size===0)return;xeeBusy=true;var t=Date.now(),jobs=[],hasPhilo=false;
  live.forEach(function(h,id){var k=String(h.name||'').trim().toLowerCase();if(k.indexOf('philoxenion')===0||k.indexOf('φιλοξ')===0)hasPhilo=true;
    var x=XEE[k];if(!x)return;var p={beds:x[1],updated:t};if(h.rooms==null)p.rooms=x[0];if(!h.url&&x[2])p.url=x[2];
    jobs.push(db.doc(PUB+'hotels/'+id).update(p))});
  if(!hasPhilo){var x=PHILO;jobs.push(db.collection(PUB+'hotels').doc().set({name:x[0],village:x[1],rooms:x[6],beds:x[7],free:null,price:null,minutes:null,phone:x[2],url:x[8],
    maps:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(x[0]+' '+x[1])+'&query_place_id='+x[5],guestNote:'',photo:'',lat:x[3],lng:x[4],created:t,updated:t}))}
  Promise.all(jobs).then(function(){return db.doc(PUB+'settings/site').set({xee1:true},{merge:true})}).catch(fail).then(function(){xeeBusy=false})}

$('addHotel').addEventListener('click',function(){if(!db||!admin)return;var ref=db.collection(PUB+'hotels').doc();pendingFocus=ref.id;
  write('h/'+ref.id,function(){return ref.set({name:'',village:'',rooms:null,free:null,price:null,minutes:null,phone:'',url:'',maps:'',guestNote:'',photo:'',lat:null,lng:null,created:Date.now(),updated:Date.now()})})});

/* ---------- start ---------- */
addEventListener('error',function(e){setStatus('Σφάλμα στη σελίδα: '+(e.message||'άγνωστο'),true)});
renderGuest();
if(!window.firebase||!window.FIREBASE_CONFIG){loaded=true;renderGuest();setStatus('Η σελίδα δεν φόρτωσε πλήρως. Ελέγξτε τη σύνδεση και ανανεώστε.',true);return}
firebase.initializeApp(window.FIREBASE_CONFIG);
auth=firebase.auth();db=firebase.firestore();
initMap();
db.collection(PUB+'hotels').onSnapshot(function(snap){loaded=true;var m=new Map();
  snap.docs.forEach(function(d){var v=Object.assign({},d.data()||{});v.id=d.id;m.set(d.id,v)});live=m;
  syncManage();if(!managing)renderGuest();renderMap();maybeSeed();maybeXee()},
  function(){loaded=true;renderGuest()});
db.doc(PUB+'settings/site').onSnapshot(function(snap){site=snap.exists?(snap.data()||{}):{};siteLoaded=true;if(!managing)renderGuest();renderMap();maybeSeed();maybeXee()},function(){});

function becomeAdmin(){admin=true;$('manageBtn').hidden=false;$('orgLink').hidden=false;syncManage();maybeSeed();maybeXee();
  db.collection(PRIV+'hotelnotes').onSnapshot(function(snap){notes=new Map();snap.docs.forEach(function(d){notes.set(d.id,(d.data()||{}).note||'')});
    rows.forEach(function(r,id){setVal(r.f.inote,notes.get(id)||'')})},function(){})}
$('signIn').addEventListener('click',function(){auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(function(e){var c=e&&e.code;
  if(c==='auth/popup-closed-by-user'||c==='auth/cancelled-popup-request')return;
  setStatus(c==='auth/popup-blocked'?'Ο browser μπλόκαρε το παράθυρο σύνδεσης. Επιτρέψτε τα αναδυόμενα παράθυρα και δοκιμάστε ξανά.':'Η σύνδεση απέτυχε. Κωδικός: '+(c||'άγνωστος'),true)})});
$('signOut').addEventListener('click',function(){auth.signOut().then(function(){location.reload()})});
auth.onAuthStateChanged(function(u){me=u;$('signIn').hidden=!!u;$('signOut').hidden=!u;$('who').textContent=u?(u.email||''):'';
  if(!u||admin)return;
  db.doc(PRIV+'settings/main').get().then(function(){becomeAdmin()},function(){
    $('who').textContent=(u.email||'')+' · χωρίς δικαίωμα διαχείρισης'})});
})();
