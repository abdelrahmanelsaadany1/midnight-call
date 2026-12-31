// The lines: one column for each category, one line for each case. The demo case is not on the board.
const DEMO=CASES.splice(CASES.findIndex(c=>c.id==='demo-cakes'),1)[0];
const CATS=['Shops','Tickets','Food','Banking','Health','Travel','Games','Chat','School','Smart home'],LEVELS=['easy','medium','hard'],Up=s=>s[0].toUpperCase()+s.slice(1);
CASES.sort((a,b)=>CATS.indexOf(a.category)-CATS.indexOf(b.category)||LEVELS.indexOf(a.level)-LEVELS.indexOf(b.level));
const FIRST=['total-is-1205','coupon-leak'],find=id=>id===DEMO.id?DEMO:CASES.find(c=>c.id===id);
const KEY='nightshift-v2';let store={};try{store=JSON.parse(localStorage.getItem(KEY))||{}}catch{}
const mem=id=>Object.hasOwn(store,id)?store[id]:store[id]={},keep=()=>{try{localStorage.setItem(KEY,JSON.stringify(store))}catch{}};
const done=id=>Object.hasOwn(store,id)?store[id].done:'';
let calling=null,cat='',lev='',word='';
function column(name){
  const mine=CASES.filter(c=>c.category===name),n=mine.filter(c=>done(c.id)).length;
  return'<div class="col"><button class="cat" data-c="'+esc(name)+'">'+esc(name)+'<small>'+n+' of '+mine.length+'</small></button>'+mine.map(c=>{const d=done(c.id);return'<button class="jack '+(d==='yes'?'on':d?'half':'')+(calling===c?' ring':'')+'" data-id="'+c.id+'" aria-label="'+esc(c.title+', '+c.site+', '+c.level+(d?', open':', closed'))+'"><i></i></button>'}).join('')+'</div>';
}
function street(){
  $('houses').innerHTML=CATS.map(column).join('');
  const q=word.toLowerCase(),show=CASES.filter(c=>(q?(c.title+' '+c.site+' '+c.symptom+' '+c.category).toLowerCase().includes(q):!cat||c.category===cat)&&(!lev||c.level===lev));
  $('list').innerHTML=show.map(c=>{const d=done(c.id);return'<li><a href="#'+c.id+'"><span class="tab '+(d?'open':'')+'">'+(d?'Open':'Closed')+'</span><span><b>'+esc(c.title)+'</b><small>'+esc(c.site)+(cat&&!q?'':', '+esc(c.category))+'</small></span><span class="lev">'+Up(c.level)+(d==='help'?'<br>with help':'')+'</span></a></li>'}).join('');
  $('none').hidden=show.length>0;$('allcats').setAttribute('aria-pressed',String(!cat));document.querySelectorAll('[data-l]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.l===lev)));
  const n=CASES.filter(c=>done(c.id)).length;$('intro').textContent=CASES.length+' websites are down tonight. '+(n?'You have reopened '+n+'.':'Pick any line.');
}
const nextCase=from=>{const i=from?CASES.indexOf(from):-1;return(!from&&FIRST.map(find).find(c=>c&&!done(c.id)))||CASES.slice(i+1).concat(CASES).find(c=>!done(c.id)&&c!==from)||CASES[(i+1)%CASES.length]};

function ring(c){calling=c;board.querySelector('.ring')?.classList.remove('ring');board.querySelector('.jack[data-id="'+c.id+'"]')?.classList.add('ring');about(null)}
function about(c){const x=c||calling,half=Object.hasOwn(store,x.id)&&store[x.id].code&&!done(x.id);$('tag').innerHTML='<b>'+esc(x.site)+(c?'<span>'+Up(x.level)+'</span>':'<span>calling now</span>')+'</b>'+esc(x.symptom);if(!c)$('call').textContent=half?'Go back to this call':'Answer the call';clearTimeout(about.t);about.t=setTimeout(()=>{const w=c?c.category:'Midnight Call';if(w!==said&&!$('home').hidden)write(w,{x:c?(CATS.indexOf(c.category)+.5)/10*bw:bw/2})},c?140:500)}
const answer=id=>{if(location.hash==='#'+id)route();else location.hash=id};
$('houses').onclick=e=>{const j=e.target.closest('.jack'),b=e.target.closest('.cat');if(j){const id=j.dataset.id;connect(id,()=>answer(id))}else if(b){cat=b.dataset.c;word=$('q').value='';street();ring(calling);$('see').click()}};
$('houses').onpointerover=e=>{const j=e.target.closest('.jack');if(j&&e.pointerType==='mouse')about(find(j.dataset.id))};$('houses').onpointerleave=()=>about(null);$('houses').onfocusin=e=>{const j=e.target.closest('.jack');if(j&&j.matches(':focus-visible'))about(find(j.dataset.id))};
document.querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>{lev=b.dataset.l;street()});
$('allcats').onclick=()=>{cat='';street()};$('q').oninput=e=>{word=e.target.value.trim();street()};
$('see').onclick=()=>{$('street').scrollIntoView({behavior:calm?'auto':'smooth'});$('streetname').focus({preventScroll:true})};
$('call').onclick=()=>connect(calling.id,()=>answer(calling.id));$('watch').onclick=()=>answer(DEMO.id);
let sure=0;$('clear').onclick=e=>{if(!sure){e.target.textContent='Press again to erase everything';sure=setTimeout(()=>{sure=0;e.target.textContent='Clear my progress'},4000);return}clearTimeout(sure);sure=0;store={};keep();e.target.textContent='Progress cleared';cur=null;street();ring(nextCase())};

