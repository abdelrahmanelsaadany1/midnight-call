const $=i=>document.getElementById(i),body=document.body,room=$('room'),R=document.documentElement.style;
const motion=matchMedia('(prefers-reduced-motion:reduce)');let calm=motion.matches;motion.addEventListener('change',e=>calm=e.matches);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
$('title').innerHTML=['Night','Shift'].map(w=>'<span aria-hidden="true">'+[...w].map(c=>'<i data-c="'+c+'">'+c+'</i>').join('')+'</span>').join(' ');
const letters=[...document.querySelectorAll('h1 i')];

// The lamp. It lights by itself on every visit and reload. The cord stays a real switch.
let W=0,H=0,arm=0,mids=[],ang=0,av=0,pull=0,pv=0,dip=0,dv=0,on=0,open=0,lit=false,litAt=0,first=true,drag=null,raf=0,last=0;
function measure(){
  const r=room.getBoundingClientRect();if(!r.width)return;W=r.width;H=r.height;
  arm=parseFloat(getComputedStyle(document.querySelector('.wire')).height)-162+document.querySelector('.lamp svg').getBoundingClientRect().width*.42;
  mids=letters.map(l=>{let ox=l.offsetWidth/2,oy=l.offsetHeight/2,e=l;while(e&&e!==room){ox+=e.offsetLeft;oy+=e.offsetTop;e=e.offsetParent}return[ox,oy]});wake();
}
const ease=t=>1-Math.pow(1-Math.min(1,Math.max(0,t)),4);
function step(d){
  if(!calm){const side=drag?Math.max(-.3,Math.min(.3,-drag.dx*.0022)):0;av+=(-(drag?60:15)*(Math.sin(ang)-side)-(drag?9:.95)*av)*d;ang+=av*d}else ang=av=0;
  if(drag)pull+=(drag.to-pull)*Math.min(1,d*28);else{pv+=(-420*pull-17*pv)*d;pull+=pv*d}
  dv+=(300*(pull*.2-dip)-16*dv)*d;dip+=dv*d;
}
function draw(now){
  const t=(now-litAt)/1000;
  if(lit){on=calm?ease(t/.3):t<.09?t/.09*.75:t<.2?.75-(t-.09)/.11*.45:Math.min(1,.3+(t-.2)/.2*.7);open=calm?1:ease((t-.06)/1.6)}
  else if(on>0){on=Math.max(0,on-.07);open=on}
  const bx=-Math.sin(ang)*arm,by=Math.cos(ang)*arm+dip,reach=H*.34,m=Math.max(W,H),grow=.42+open*.62;
  for(const[k,v]of[['--ang',ang+'rad'],['--bx',bx+'px'],['--by',by+'px'],['--dip',dip+'px'],['--pull',pull],['--on',on],['--blk',(1-on)*(first?1:.7)],['--dim',1-open*.2],
    ['--lx',W/2+bx-Math.sin(ang)*reach*1.5+'px'],['--ly',by+reach+'px'],['--rx',m*grow+'px'],['--ry',m*grow*.8+'px']])room.style.setProperty(k,v);
  if(on>0)letters.forEach((l,i)=>{l.style.setProperty('--sx',(mids[i][0]-W/2-bx)*.055+'px');l.style.setProperty('--sy',(mids[i][1]-by)*.05+'px')});
}
function loop(now){
  let d=Math.min(.05,(now-last)/1000);last=now;while(d>0){step(Math.min(d,1/240));d-=1/240}draw(now);
  const moving=drag||Math.abs(ang)+Math.abs(av)+Math.abs(pull)*.02+Math.abs(pv)*.002+Math.abs(dv)*.01>.0015||(lit?now-litAt<1900:on>0);
  raf=moving&&!$('home').hidden?requestAnimationFrame(loop):0;
}
function wake(){if(!raf){last=performance.now();raf=requestAnimationFrame(loop)}}
function light(next){if(next===lit)return;lit=next;litAt=performance.now();if(lit)setTimeout(()=>first=false,800);$('knob').setAttribute('aria-label',lit?'Turn off the lamp':'Turn on the lamp');if(!calm)av+=(ang>=0?1:-1)*(lit?1.2:.5);wake()}
function tug(){if(calm){light(!lit);return}pv=1100;wake();setTimeout(()=>light(!lit),130)}
const knob=$('knob');
knob.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,dx:0,to:0,far:0};knob.setPointerCapture(e.pointerId);wake()});
knob.addEventListener('pointermove',e=>{if(!drag)return;drag.dx=e.clientX-drag.x;const y=Math.max(0,e.clientY-drag.y);drag.to=110*(1-Math.exp(-y/95));drag.far=Math.max(drag.far,Math.hypot(drag.dx,y))});
const drop=ok=>{if(!drag)return;const d=drag;drag=null;pv=0;if(ok){if(d.far<7)tug();else if(d.to>32)light(!lit)}wake()};
knob.addEventListener('pointerup',()=>drop(true));knob.addEventListener('pointercancel',()=>drop(false));knob.addEventListener('click',e=>{if(e.detail===0)tug()});
let px=0;room.addEventListener('pointermove',e=>{const v=e.clientX-px;px=e.clientX;if(lit&&!drag&&!calm&&e.pointerType==='mouse'&&e.clientY<arm+90&&Math.abs(e.clientX-W/2)<120){av-=Math.max(-.12,Math.min(.12,v*.004));wake()}});
function sunrise(){
  if('scrollRestoration'in history)history.scrollRestoration='manual';scrollTo(0,0);
  room.style.setProperty('--on',0);room.style.setProperty('--blk',1);$('words').classList.add('pre');measure();
  const go=()=>{setTimeout(()=>{if(!lit&&!drag)tug()},calm?0:300);setTimeout(()=>$('words').classList.remove('pre'),calm?0:950)};
  const seen=()=>{if(document.hidden)document.addEventListener('visibilitychange',seen,{once:true});else Promise.race([document.fonts?document.fonts.ready:0,new Promise(r=>setTimeout(r,400))]).then(()=>{measure();go()})};seen();
}
addEventListener('resize',measure);if(document.fonts)document.fonts.ready.then(measure);

