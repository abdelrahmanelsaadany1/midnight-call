// The lines: categories, levels and one row for each case. The demo case is not in the list.
const DEMO=CASES.splice(CASES.findIndex(c=>c.id==='demo-cakes'),1)[0];
const CATS=['Shops','Tickets','Food','Banking','Health','Travel','Games','Chat','School','Smart home'],LEVELS=['easy','medium','hard'],Up=s=>s[0].toUpperCase()+s.slice(1);
CASES.sort((a,b)=>CATS.indexOf(a.category)-CATS.indexOf(b.category)||LEVELS.indexOf(a.level)-LEVELS.indexOf(b.level));
const FIRST=['total-is-1205','coupon-leak'],find=id=>id===DEMO.id?DEMO:CASES.find(c=>c.id===id);
const KEY='nightshift-v2';let store={};try{store=JSON.parse(localStorage.getItem(KEY))||{}}catch{}
const mem=id=>Object.hasOwn(store,id)?store[id]:store[id]={},keep=()=>{try{localStorage.setItem(KEY,JSON.stringify(store))}catch{}};
const done=id=>Object.hasOwn(store,id)?store[id].done:'';
let calling=null,cat='',lev='',word='';
function street(){
  $('houses').innerHTML=['',...CATS].map(n=>{const mine=CASES.filter(c=>!n||c.category===n);return'<button class="chip" data-c="'+n+'" aria-pressed="'+(cat===n&&!word)+'">'+(n||'All')+'<small>'+mine.filter(c=>done(c.id)).length+'/'+mine.length+'</small></button>'}).join('');
  const q=word.toLowerCase(),show=CASES.filter(c=>(q?(c.title+' '+c.site+' '+c.symptom+' '+c.category).toLowerCase().includes(q):!cat||c.category===cat)&&(!lev||c.level===lev));
  $('list').innerHTML=show.map(c=>{const d=done(c.id);return'<li><a href="#'+c.id+'"><span class="tab '+(d?'open':'')+'">'+(d?'Open':'Closed')+'</span><span><b>'+esc(c.title)+'</b><small>'+esc(c.site)+(cat&&!q?'':', '+esc(c.category))+'</small></span><span class="lev">'+Up(c.level)+(d==='help'?'<br>with help':'')+'</span></a></li>'}).join('');
  $('none').hidden=show.length>0;document.querySelectorAll('[data-l]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.l===lev)));
  const n=CASES.filter(c=>done(c.id)).length;$('intro').textContent=CASES.length+' websites are down tonight. '+(n?'You have reopened '+n+'.':'Pick any one to start.');
}
const nextCase=from=>{const i=from?CASES.indexOf(from):-1;return(!from&&FIRST.map(find).find(c=>c&&!done(c.id)))||CASES.slice(i+1).concat(CASES).find(c=>!done(c.id)&&c!==from)||CASES[(i+1)%CASES.length]};

function ring(c){calling=c;const half=Object.hasOwn(store,c.id)&&store[c.id].code&&!done(c.id);$('tag').innerHTML='<b>Calling now: '+esc(c.site)+'</b>'+esc(c.symptom);$('call').textContent=half?'Go back to this call':'Answer the call'}
const answer=id=>{if(location.hash==='#'+id)route();else location.hash=id};
$('houses').onclick=e=>{const b=e.target.closest('button');if(!b)return;cat=b.dataset.c;word=$('q').value='';street();$('houses').querySelector('[data-c="'+cat+'"]').focus({preventScroll:true})};
document.querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>{lev=b.dataset.l;street()});
$('q').oninput=e=>{word=e.target.value.trim();street()};
$('see').onclick=()=>{$('street').scrollIntoView({behavior:calm?'auto':'smooth'});$('streetname').focus({preventScroll:true})};
$('call').onclick=()=>answer(calling.id);$('watch').onclick=()=>answer(DEMO.id);
let sure=0;$('clear').onclick=e=>{if(!sure){e.target.textContent='Press again to erase everything';sure=setTimeout(()=>{sure=0;e.target.textContent='Clear my progress'},4000);return}clearTimeout(sure);sure=0;store={};keep();e.target.textContent='Progress cleared';cur=null;street();ring(nextCase())};

