// The street: one building for each category, one window for each case.
const CATS=['Shops','Tickets','Food','Banking','Health','Travel','Games','Chat','School','Smart home'],LEVELS=['easy','medium','hard'],Up=s=>s[0].toUpperCase()+s.slice(1);
CASES.sort((a,b)=>CATS.indexOf(a.category)-CATS.indexOf(b.category)||LEVELS.indexOf(a.level)-LEVELS.indexOf(b.level));
const FIRST=['total-is-1205','coupon-leak'],find=id=>CASES.find(c=>c.id===id);
const KEY='nightshift-v2';let store={};try{store=JSON.parse(localStorage.getItem(KEY))||{}}catch{}
const mem=id=>Object.hasOwn(store,id)?store[id]:store[id]={},keep=()=>{try{localStorage.setItem(KEY,JSON.stringify(store))}catch{}};
const done=id=>Object.hasOwn(store,id)?store[id].done:'';
const ROOFS={
  Shops:'<path class="trim" d="M4 22h104v10H4z"/><path class="hot" d="M8 142h96l6 16H2z"/><path fill="#f7efdf" d="M26 142h15l-1 16H23zM58 142h14l2 16H57zM88 142h13l6 16H91z"/>',
  Tickets:'<path class="trim" d="M12 6h88v26H12z"/><g fill="#ffe3ad"><circle cx="22" cy="19" r="3"/><circle cx="39" cy="19" r="3"/><circle cx="56" cy="19" r="3"/><circle cx="73" cy="19" r="3"/><circle cx="90" cy="19" r="3"/></g>',
  Food:'<path class="trim" d="M0 32 20 14h72l20 18z"/><path class="hot" d="M76 0h14v18H76z"/>',
  Banking:'<path class="trim" d="M0 32 56 4l56 28z"/><circle cx="56" cy="22" r="6" fill="#ffe3ad"/>',
  Health:'<path class="trim" d="M10 24h92v8H10z"/><path class="hot" d="M50 0h12v7h7v11h-7v7H50v-7h-7V7h7z"/>',
  Travel:'<path class="trim" d="M36 32V14h40v18z"/><path class="wall" d="M28 4h56l-6 14H34z"/><path class="hot" d="M54-10h3V4h-3zM57-10l14 4-14 4z"/>',
  Games:'<path class="trim" d="M10 32V20h16V10h16v10h28V10h16v10h16v12z"/><circle class="hot" cx="56" cy="8" r="6"/><path class="hot" d="M54 12h4v10h-4z"/>',
  Chat:'<path class="trim" d="M10 24h92v8H10z"/><path fill="none" stroke="#d9c08a" stroke-width="3" d="M56 24V2M44 4c-5 5-5 11 0 16M68 4c5 5 5 11 0 16"/>',
  School:'<path class="trim" d="M0 32 38 20V6L56-6 74 6v14l38 12z"/><circle cx="56" cy="14" r="8" fill="#f7efdf"/><path stroke="#14262b" stroke-width="2" d="M56 9v5l4 2" fill="none"/>',
  'Smart home':'<path class="hot" d="M-2 34 56-2l58 36z"/><circle cx="56" cy="22" r="5" fill="#ffe3ad"/>'};
let cat='',lev='',word='';
function house(name){
  const mine=CASES.filter(c=>c.category===name),rows=LEVELS.map(l=>mine.filter(c=>c.level===l));let w='';
  rows.forEach((r,f)=>{const each=Math.min(24,84/Math.max(1,r.length)),gap=(92-r.length*(each-6))/(r.length+1);r.forEach((c,i)=>{const d=done(c.id);w+='<rect class="w '+(d==='yes'?'on':d?'half':'')+'" x="'+(10+gap+i*(each-6+gap)).toFixed(1)+'" y="'+(110-f*33)+'" width="'+(each-6)+'" height="21"/>'})});
  const n=mine.filter(c=>done(c.id)).length;
  return'<button class="house" data-c="'+esc(name)+'" aria-pressed="'+(cat===name)+'"><svg viewBox="0 -12 112 192" aria-hidden="true"><rect class="wall" x="8" y="30" width="96" height="150"/>'+ROOFS[name]+w+'<rect class="door" x="46" y="150" width="20" height="30"/></svg><span>'+esc(name)+'<small>'+n+' of '+mine.length+' open</small></span></button>';
}
function street(){
  const at=$('houses').scrollLeft;$('houses').innerHTML=CATS.filter(n=>CASES.some(c=>c.category===n)).map(house).join('');$('houses').scrollLeft=at;
  const q=word.toLowerCase(),show=CASES.filter(c=>(q?(c.title+' '+c.site+' '+c.symptom+' '+c.category).toLowerCase().includes(q):!cat||c.category===cat)&&(!lev||c.level===lev));
  $('list').innerHTML=show.map(c=>{const d=done(c.id);return'<li><a href="#'+c.id+'"><span class="tab '+(d?'open':'')+'">'+(d?'Open':'Closed')+'</span><span><b>'+esc(c.title)+'</b><small>'+esc(c.site)+(cat&&!q?'':', '+esc(c.category))+'</small></span><span class="lev">'+Up(c.level)+(d==='help'?'<br>with help':'')+'</span></a></li>'}).join('');
  $('none').hidden=show.length>0;$('allcats').setAttribute('aria-pressed',String(!cat));document.querySelectorAll('[data-l]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.l===lev)));
  const n=CASES.filter(c=>done(c.id)).length;$('intro').textContent=CASES.length+' websites are closed tonight. Each building is a category and each window is a case. Easy cases are on the ground floor, hard ones at the top. '+(n?'You have reopened '+n+'.':'Reopen a website and its window lights up.');
}
const nextCase=from=>{const i=from?CASES.indexOf(from):-1;return(!from&&FIRST.map(find).find(c=>c&&!done(c.id)))||CASES.slice(i+1).concat(CASES).find(c=>!done(c.id)&&c!==from)||CASES[(i+1)%CASES.length]};
let calling=null;
function ring(c){calling=c;const half=Object.hasOwn(store,c.id)&&store[c.id].code&&!done(c.id);$('tag').innerHTML='<b>'+esc(c.site)+'</b>'+esc(c.symptom);$('call').textContent=half?'Go back to this case':'Answer the call'}
$('houses').onclick=e=>{const b=e.target.closest('.house');if(b){cat=b.dataset.c;word=$('q').value='';street();$('houses').querySelector('[aria-pressed=true]').focus({preventScroll:true})}};
document.querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>{lev=b.dataset.l;street()});
$('allcats').onclick=()=>{cat='';street()};$('q').oninput=e=>{word=e.target.value.trim();street()};
$('see').onclick=()=>{$('street').scrollIntoView({behavior:calm?'auto':'smooth'});$('streetname').focus({preventScroll:true})};
$('call').onclick=()=>{if(location.hash==='#'+calling.id)route();else location.hash=calling.id};
let sure=0;$('clear').onclick=e=>{if(!sure){e.target.textContent='Press again to erase everything';sure=setTimeout(()=>{sure=0;e.target.textContent='Clear my progress'},4000);return}clearTimeout(sure);sure=0;store={};keep();e.target.textContent='Progress cleared';cur=null;street();ring(nextCase())};

