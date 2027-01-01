// The lines: categories, levels and one row for each case. The demo case is not in the list.
const DEMO=CASES.splice(CASES.findIndex(c=>c.id==='demo-cakes'),1)[0];
const CATS=['Shops','Tickets','Food','Banking','Health','Travel','Games','Chat','School','Smart home'],LEVELS=['easy','medium','hard'],Up=s=>s[0].toUpperCase()+s.slice(1);
CASES.sort((a,b)=>CATS.indexOf(a.category)-CATS.indexOf(b.category)||LEVELS.indexOf(a.level)-LEVELS.indexOf(b.level));
const FIRST=['total-is-1205','coupon-leak'],find=id=>id===DEMO.id?DEMO:CASES.find(c=>c.id===id);
const KEY='nightshift-v2';let store={};try{store=JSON.parse(localStorage.getItem(KEY))||{}}catch{}
const mem=id=>Object.hasOwn(store,id)?store[id]:store[id]={},keep=()=>{try{localStorage.setItem(KEY,JSON.stringify(store));return true}catch{return false}};
const done=id=>Object.hasOwn(store,id)?store[id].done:'';
// A case is a broken desk lamp. It stands up and lights when the case is solved.
const LAMP='<svg class="lamp" viewBox="0 0 44 40" aria-hidden="true"><path class="arm" d="M20 37h18M29 37l5-14"/><g class="top"><path class="arm" d="M34 23L23 11"/><g transform="translate(23 11) rotate(36)"><path class="ray" d="M-6 9h12l6 17h-24z"/><path class="shade" d="M-2.6-2.5h5.2l5 11.5h-15.2z"/></g></g></svg>';
const state=c=>done(c.id)?'lit':Object.hasOwn(store,c.id)&&store[c.id].code?'half':'';
let fresh='',hide=false,calling=null,cat='',lev='',word='';
function street(){
  $('houses').innerHTML=['',...CATS].map(n=>{const mine=CASES.filter(c=>!n||c.category===n);return'<button class="chip" data-c="'+n+'" aria-pressed="'+(cat===n&&!word)+'">'+(n||'All')+'<small>'+mine.filter(c=>done(c.id)).length+'/'+mine.length+'</small></button>'}).join('');
  const q=word.toLowerCase(),show=CASES.filter(c=>(q?(c.title+' '+c.site+' '+c.symptom+' '+c.category).toLowerCase().includes(q):!cat||c.category===cat)&&(!lev||c.level===lev)&&(!hide||!done(c.id)||c.id===fresh));
  $('list').innerHTML=show.map(c=>{const d=done(c.id);const s=state(c);return'<li><a href="#'+c.id+'" class="'+(c.id===fresh?'':s)+'" data-id="'+c.id+'">'+LAMP+'<span><b>'+esc(c.title)+'</b><small>'+esc(c.site)+'</small></span><span class="kind">'+esc(c.category)+'</span><span class="lev '+c.level+'">'+Up(c.level)+'</span><span class="stat">'+(d==='help'?'Solved with help':d?'Solved':s?'Started':'Not solved')+'</span></a></li>'}).join('');
  $('none').hidden=show.length>0;document.querySelectorAll('[data-l]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.l===lev)));
  const n=CASES.filter(c=>done(c.id)).length;$('intro').textContent=$('score').textContent=n+' of '+CASES.length+' solved';$('meter').style.width=n/CASES.length*100+'%';$('hide').setAttribute('aria-pressed',String(hide));
  if(fresh){const id=fresh;fresh='';setTimeout(()=>$('list').querySelector('[data-id="'+id+'"]')?.classList.add('lit'),calm?0:600)}
}
const nextCase=from=>{const i=from?CASES.indexOf(from):-1;return(!from&&(CASES.find(c=>state(c)==='half')||FIRST.map(find).find(c=>c&&!done(c.id))))||CASES.slice(i+1).concat(CASES).find(c=>!done(c.id)&&c!==from)||CASES[(i+1)%CASES.length]};

function ring(c){calling=c;const half=state(c)==='half';$('tag').innerHTML='<b>'+(half?'You were on: ':CASES.some(c=>done(c.id))?'Next case: ':'First case: ')+esc(c.title)+'</b><span class="lev '+c.level+'">'+Up(c.level)+'</span>';$('call').textContent=half?'Continue solving':'Start solving'}
const answer=id=>{if(location.hash==='#'+id)route();else location.hash=id};
$('houses').onclick=e=>{const b=e.target.closest('button');if(!b)return;cat=b.dataset.c;word=$('q').value='';street();$('houses').querySelector('[data-c="'+cat+'"]').focus({preventScroll:true})};
document.querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>{lev=b.dataset.l;street()});
$('hide').onclick=()=>{hide=!hide;street()};$('q').oninput=e=>{word=e.target.value.trim();street()};
const show=(a,b)=>()=>{$(a).scrollIntoView({behavior:calm?'auto':'smooth'});$(b).focus({preventScroll:true})};$('see').onclick=$('gocases').onclick=show('street','streetname');$('gohow').onclick=show('how','howname');
$('call').onclick=()=>answer(calling.id);$('watch').onclick=()=>answer(DEMO.id);
let sure=0;$('clear').onclick=e=>{if(!sure){e.target.textContent='Press again to erase everything';sure=setTimeout(()=>{sure=0;e.target.textContent='Clear my progress'},4000);return}clearTimeout(sure);sure=0;store={};keep();e.target.textContent='Progress cleared';cur=null;street();ring(nextCase())};

