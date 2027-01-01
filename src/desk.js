// One case. The logs are never typed by hand: they come from really running the three files in a Worker.
let cur=null,S=null,step1='read',busy=false,level='',seek='',follow='',skip=false,fast=false;
const phone=()=>innerWidth<=760,wait=ms=>new Promise(r=>setTimeout(r,ms));
function run(c,files){
  return new Promise(end=>{
    let w,url,k;const stop=r=>{clearTimeout(k);if(w)w.terminate();if(url)URL.revokeObjectURL(url);end(r)};
    try{
      url=URL.createObjectURL(new Blob([source(c,BROWSER_BOOT)],{type:'text/javascript'}));w=new Worker(url);
      k=setTimeout(()=>stop({built:false,file:'this browser',msg:'the server did not start. Reload the page and try again.'}),9000);
      w.onmessage=e=>{if(e.data.ready){clearTimeout(k);k=setTimeout(()=>stop({built:false,file:'',msg:'It ran for too long and was stopped. Is there an endless loop?'}),2500);w.postMessage({files,variants:c.variants})}else stop(e.data)};
      w.onerror=e=>{e.preventDefault();stop({built:false,file:'',msg:e.message||'it could not start'})};
    }catch(x){stop({built:false,file:'this browser',msg:x.message})}
  });
}
const names=()=>Object.keys(cur.files),orig=f=>cur.files[f].code,loose=f=>S.code[f]!==S.live[f];
const clock=t=>new Date(t).toISOString().slice(11,19);

// The recorder
function row(l,prev){
  const f=l.src in cur.files,x=m=>4+45*Math.min(1.15,Math.max(0,m)/cur.meter.max),d=document.createElement('div');
  d.className='line '+l.lv+(f?' f':'');d.role='option';d.id='l'+$('sheet').children.length;d.dataset.v=l.lv;d.dataset.s=l.src;
  const ids=esc(l.text).replace(cur.idre,m=>'<u>'+m+'</u>');
  d.innerHTML='<svg viewBox="0 0 62 100" preserveAspectRatio="none" aria-hidden="true"><path d="M'+x(prev)+' 0L'+x(l.m)+' 60V100"/></svg><time>'+clock(l.t)+'</time><span class="src'+(f?' f':'')+'">'+esc(l.src)+'</span><p>'+(l.lv==='WARN'?'Warning: ':l.lv==='ERROR'?'Error: ':'')+ids+'</p>';
  d.hidden=hides(d);$('machine').style.setProperty('--pen',x(l.m)*(phone()?.71:1)-6+'px');return d;
}
const has=(d,id)=>[...d.querySelectorAll('u')].some(u=>u.textContent===id);
const hides=d=>!!((level&&d.dataset.v!==level)||(seek&&!d.textContent.toLowerCase().includes(seek))||(follow&&!has(d,follow)));
function sift(){for(const d of $('sheet').children)d.hidden=hides(d);document.querySelectorAll('.lv').forEach(b=>b.setAttribute('aria-pressed',String(!follow&&b.dataset.v===level)));label()}
function label(){$('mlabel').innerHTML=follow?'Only '+esc(follow)+' <button class="text" id="unfollow">Show all</button>':'Red pen: '+esc(cur.meter.label.toLowerCase());if(follow)$('unfollow').onclick=()=>{follow='';sift()}}
function setSign(ok){const s=$('sign');if(s.classList.contains('open')===ok)return;const set=()=>{s.textContent=ok?'Open':'Closed';s.classList.toggle('open',ok)};
  if(calm)return set();const me=cur;s.animate([{transform:'perspective(400px) rotateX(0)'},{transform:'perspective(400px) rotateX(90deg)'}],{duration:170,easing:'ease-in'});setTimeout(()=>{if(cur!==me)return;set();s.animate([{transform:'perspective(400px) rotateX(-90deg)'},{transform:'perspective(400px) rotateX(0)'}],{duration:480,easing:'cubic-bezier(.22,.9,.18,1)'})},170)}
async function print(night,title,slow){
  const me=cur,sh=$('sheet');sh.innerHTML='';clueOn();sh.removeAttribute('aria-activedescendant');let prev=0;
  sh.append(row({t:night.lines[0]?.t??cur.start??0,lv:'ship',src:'server',text:title,m:0},0));
  const total=slow&&!calm?(fast?1400:3800):0,n=night.lines.length;skip=!total;$('skip').hidden=skip;const t0=performance.now();let i=0;
  while(i<n){
    const to=skip?n:Math.min(n,Math.ceil((performance.now()-t0)/total*n));const stick=sh.scrollHeight-sh.scrollTop-sh.clientHeight<90;
    for(;i<to;i++){sh.append(row(night.lines[i],prev));prev=night.lines[i].m}
    if(slow&&stick)sh.scrollTop=sh.scrollHeight;
    if(i<n){await new Promise(r=>{setTimeout(r,80);requestAnimationFrame(r)});if(cur!==me)return false}
  }
  $('skip').hidden=true;if(slow)fast=true;return true;
}
const sheet=$('sheet');let at=-1;
const clueText=d=>d.querySelector('.src').textContent+': '+d.querySelector('p').textContent;
function clueOn(d){const on=!!d&&!d.classList.contains('ship');$('clue').disabled=!on;$('clue').textContent=on?'Copy the marked log line here':'Click a log line to copy it here'}
function pick(d){sheet.querySelector('.cur')?.classList.remove('cur');if(!d)return;d.classList.add('cur');clueOn(d);sheet.setAttribute('aria-activedescendant',d.id);d.scrollIntoView({block:'nearest'})}
function openFile(d){if(d.dataset.s in cur.files){pick(d);widen(names().indexOf(d.dataset.s),true);go('fix')}}
sheet.addEventListener('click',e=>{const u=e.target.closest('u'),d=e.target.closest('.line');if(u){follow=follow===u.textContent?'':u.textContent;sift();return}if(!d||String(getSelection()))return;if(d.classList.contains('f'))openFile(d);else if(!d.classList.contains('ship'))pick(d)});
sheet.addEventListener('keydown',e=>{const all=[...sheet.children].filter(d=>!d.hidden),i=all.findIndex(d=>d.classList.contains('cur'));
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();pick(all[Math.max(0,Math.min(all.length-1,i+(e.key==='ArrowDown'?1:-1)))])}
  else if(e.key==='Enter'&&all[i])openFile(all[i]);
  else if(e.key.toLowerCase()==='f'&&!e.ctrlKey&&!e.metaKey){const u=all[i]?.querySelector('u');follow=follow||!u?'':u.textContent;sift();pick(all[i])}});
$('find').oninput=e=>{seek=e.target.value.trim().toLowerCase();sift()};
document.querySelectorAll('.lv').forEach(b=>b.onclick=()=>{level=b.dataset.v;follow='';sift()});
$('skip').onclick=()=>skip=true;

// The three scripts
const paintCode=s=>{let h='',i=0;for(const m of s.matchAll(/(\/\/.*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\b(async|await|function|const|let|var|if|else|return|try|catch|finally|for|of|in|while|do|new|throw|switch|case|break|continue|default|class|typeof|true|false|null|undefined)\b|\b(\d[\d_.]*)\b/g)){h+=esc(s.slice(i,m.index))+'<span class="'+(m[1]?'c':m[2]?'s':m[3]?'k':'n')+'">'+esc(m[0])+'</span>';i=m.index+m[0].length}h+=esc(s.slice(i));let open='';return h.split('\n').map(l=>{const t=open+l;open='';const o=[...t.matchAll(/<span[^>]*>|<\/span>/g)].reduce((x,m)=>m[0]==='</span>'?'':m[0],'');if(o)open=o;return'<div>'+(t||' ')+(o?'</span>':'')+'</div>'}).join('')};
function bays(){
  $('slab').innerHTML=names().map((f,i)=>'<div class="bay" data-i="'+i+'"><header><span>'+f+'</span><em></em></header><div class="code"><div class="fit"><pre aria-hidden="true"></pre><textarea aria-label="'+f+'" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="soft"></textarea></div></div><div class="plug" aria-hidden="true"></div></div>').join('');
  $('slots').innerHTML=names().map((f,i)=>'<button data-i="'+i+'">'+f+'<small></small></button>').join('');
  $('slab').querySelectorAll('.bay').forEach((b,i)=>{const t=b.querySelector('textarea'),f=names()[i];
    t.onfocus=()=>{widen(i);if(!phone())go('fix')};
    t.oninput=()=>{S.code[f]=t.value;paint(i);mem(cur.id).code={...S.code};keep()};
    t.onkeydown=e=>{const cmd=e.ctrlKey||e.metaKey;
      if(cmd&&e.key==='Enter'){e.preventDefault();$('deploy').click()}
      else if(cmd&&(e.key===']'||e.key==='[')){e.preventDefault();shift(t,e.key===']')}
      else if(e.key==='Enter'&&!e.isComposing){const line=t.value.slice(0,t.selectionStart).split('\n').pop(),ind=line.match(/^\s*/)[0]+(/[{([]\s*$/.test(line)?'  ':'');if(ind){e.preventDefault();type('\n'+ind)}}
      else if(e.key==='Escape')t.blur()};
  });
  for(const b of $('slab').children)grown.observe(b);
  names().forEach((_,i)=>{const t=$('slab').children[i].querySelector('textarea');t.value=S.code[names()[i]];paint(i)});
  $('slots').onclick=e=>{const b=e.target.closest('button');if(b)widen(+b.dataset.i)};
}
const type=s=>{if(!document.execCommand('insertText',false,s)){const t=document.activeElement;t.setRangeText(s,t.selectionStart,t.selectionEnd,'end');t.dispatchEvent(new Event('input'))}};
function shift(t,more){const a=t.value.lastIndexOf('\n',t.selectionStart-1)+1,b=t.selectionEnd;t.setSelectionRange(a,b);type(t.value.slice(a,b).split('\n').map(l=>more?'  '+l:l.replace(/^ {1,2}/,'')).join('\n'))}
function paint(i){const f=names()[i],b=$('slab').children[i],s=S.code[f],was=b.classList.contains('loose'),now=loose(f);
  b.querySelector('pre').innerHTML=paintCode(s);b.classList.toggle('loose',now);b.querySelector('em').textContent=now?'changed, not live':'live';tellButtons();
  $('slots').children[i].querySelector('small').textContent=now?'changed':'live';if(was!==now)wires(400)}
function put(code){names().forEach((f,i)=>{S.code[f]=code[f]??S.code[f];$('slab').children[i].querySelector('textarea').value=S.code[f];paint(i)})}
function widen(i,focus){$('slab').dataset.w=i;[...$('slab').children].forEach((b,n)=>b.classList.toggle('on',n===i));[...$('slots').children].forEach((b,n)=>b.setAttribute('aria-pressed',String(n===i)));wires(480);
  if(focus&&!phone()){const t=$('slab').children[i].querySelector('textarea');setTimeout(()=>{t.focus({preventScroll:true});const r=$('slab').getBoundingClientRect();if(r.bottom>innerHeight+60)$('slab').scrollIntoView({behavior:calm?'auto':'smooth',block:'end'})},30)}}
$('keys').innerHTML=[...'{}();"=.<!'].map(k=>'<button tabindex="-1">'+esc(k)+'</button>').join('');
$('keys').onpointerdown=e=>{const b=e.target.closest('button');if(b){e.preventDefault();const t=$('slab').querySelector('.on textarea');if(document.activeElement!==t)t.focus({preventScroll:true});type(b.textContent)}};

// The cables: every script runs into Deploy, Deploy into Restart, and the power goes back up to the recorder.
let sag=0,sagTo=0,wireUntil=0,wireRaf=0,paths=[];
const grown=new ResizeObserver(()=>wires(60));grown.observe($('rig'));
function wires(ms=0){wireUntil=Math.max(wireUntil,performance.now()+ms);if(!wireRaf)wireRaf=requestAnimationFrame(cable)}
function cable(now){
  wireRaf=0;if($('desk').hidden)return;sag+=(sagTo-sag)*(calm?1:.16);
  const o=$('rig').getBoundingClientRect(),box=e=>{const r=e.getBoundingClientRect();return{x:r.left-o.left,y:r.top-o.top,w:r.width,h:r.height}},d=box($('deploy')),r=box($('restart')),m=box($('machine')),P=[];
  const from=[...(phone()?$('slots'):$('slab')).children];
  from.forEach((b,i)=>{const s=box(b),x=s.x+s.w/2,y=s.y+s.h+(phone()?0:loose(names()[i])?15:3),X=d.x+d.w/2+(i-1)*Math.min(64,d.w/4),Y=d.y,k=(Y-y)*.62+sag;P.push('M'+x+' '+y+'C'+x+' '+(y+k)+' '+X+' '+(Y-k+sag)+' '+X+' '+Y)});
  if(Math.abs(r.y-d.y)<30){const y=d.y+d.h/2;P.push('M'+r.x+' '+y+'Q'+(d.x+d.w+r.x)/2+' '+(y+12+sag)+' '+(d.x+d.w)+' '+y)}else P.push('');
  if(!phone()){const x=d.x+d.w/2,y=d.y+d.h,q=(m.y-y)/2;P.push('M'+x+' '+y+'C'+x+' '+(y+q+sag)+' '+x+' '+(m.y-q)+' '+x+' '+(m.y+2))}else P.push('');
  const w=$('wires');if(!paths.length||!paths[0].isConnected){w.innerHTML=P.map(()=>'<path class="c"/>').join('')+P.map(()=>'<path class="p" pathLength="1" style="display:none"/>').join('');paths=[...w.children]}
  P.forEach((p,i)=>{paths[i].setAttribute('d',p||'M0 0');paths[i].style.display=p?'':'none';paths[i+5].setAttribute('d',p||'M0 0')});
  if(now<wireUntil||Math.abs(sag-sagTo)>.3)wireRaf=requestAnimationFrame(cable);
}
function pulse(i,ms,frames,bad){const p=paths[i+5];if(calm||!p||paths[i].style.display==='none')return Promise.resolve();p.classList.toggle('bad',!!bad);p.style.display='';const a=p.animate(frames||[{strokeDashoffset:.1},{strokeDashoffset:-1}],{duration:ms,easing:'cubic-bezier(.5,0,.2,1)'});return Promise.race([a.finished.catch(()=>{}),wait(ms+400)]).then(()=>{a.cancel();p.style.display='none'})}
const plugs=(i,out)=>{const b=$('slab').children[i];b.classList.toggle('loose',out);wires(400)};
addEventListener('resize',()=>{if(cur){wires(100);go(step1)}});

// Read, Think, Fix, Deploy
function go(s,jump){
  if(!cur)return;step1=s;$('app').dataset.step=s;
  for(const b of $('path').querySelectorAll('button'))if(b.dataset.s===s)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');
  const b=$('path').querySelector('[aria-current]');$('path').style.setProperty('--at',b.offsetTop+12+'px');$('path').style.setProperty('--atx',b.offsetLeft+b.offsetWidth/2-8+'px');wires(80);
  if(jump&&!phone()){const t={read:$('sheet'),think:$('theory'),fix:$('slab').querySelector('.on textarea')||$('slab').querySelector('textarea'),deploy:$('deploy')}[s];t.focus({preventScroll:true});({read:$('sheet'),think:$('note'),fix:$('slab'),deploy:$('deploy')})[s].scrollIntoView({behavior:calm?'auto':'smooth',block:'center'})}
}
$('path').onclick=e=>{const b=e.target.closest('[data-s]');if(b)go(b.dataset.s,true)};
$('sheet').onfocus=()=>{if(!phone()&&!busy)go('read')};$('theory').onfocus=()=>{if(!phone())go('think')};
// Notes: only for the player. Saved while typing, never checked, shown next to the real cause at the end.
$('theory').oninput=e=>{mem(cur.id).theory=e.target.value;$('saved').textContent=keep()?'Saved':'Not saved: this browser blocks it'};
$('clue').onclick=()=>{const d=$('sheet').querySelector('.cur');if(!d)return;const t=$('theory'),line=clueText(d);t.value=t.value.trimEnd()+(t.value.trim()?'\n':'')+line+'\n';t.dispatchEvent(new Event('input'));t.scrollTop=t.scrollHeight};
function hints(){const m=mem(cur.id),n=m.hints||0;$('hints').innerHTML=cur.hints.slice(0,n).map(h=>'<li>'+esc(h)+'</li>').join('');$('hint').textContent=n<3?(n?'Give me another hint':'Give me a hint'):'Show me the fix'}
$('hint').onclick=()=>{const m=mem(cur.id);if(!phone())setTimeout(()=>$('hint').scrollIntoView({block:'nearest',behavior:calm?'auto':'smooth'}),60);if((m.hints||0)<3){m.hints=(m.hints||0)+1;keep();hints();wires(60)}else{m.helped=true;put(cur.fix);m.code={...S.code};keep();const i=names().findIndex(f=>cur.fix[f]);widen(i,true);go('fix');say('<p>The fix is in the code now. Compare it with the logs, then deploy it.</p>','low')}};
const say=(h,id='reply')=>{const at=$(id);at.innerHTML=h;wires(120);if(h&&!calm)at.animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:500,easing:'cubic-bezier(.22,.9,.18,1)'})};
const showReply=()=>{if(phone())return;const c=$('caller');c.scrollTo({top:$('sign').offsetTop-c.offsetTop-16,behavior:calm?'auto':'smooth'})};
const count=(n,before)=>{$('count').innerHTML=n.good+' of '+n.total+' '+esc(cur.goal)+(before!=null?'<span>before: '+before+'</span>':'')};
const working=b=>{busy=b;for(const i of['deploy','restart'])$(i).setAttribute('aria-disabled',String(b))};

// Each button says what it will do right now.
function tellButtons(){const n=names().filter(loose).length;$('dsub').textContent=n?'Sends your '+(n>1?n+' changed files':'changed file')+' live':'No changes to send yet';$('rsub').textContent=n?'Same code, without your changes':'Runs the same code again'}
$('deploy').onclick=async()=>{
  if(busy)return;const me=cur,m=mem(cur.id),files={...S.code};working(true);go('deploy');say('<p>Deploying all three files...</p>','low');
  const job=run(cur,files);names().forEach((_,i)=>setTimeout(()=>{if(cur===me)plugs(i,false)},calm?0:i*60));if(!calm)await wait(200);wires(60);
  const travel=Promise.all(names().map((_,i)=>pulse(i,700)));const r=await job;if(cur!==me)return;
  if(!r.built){
    await travel;const bad=names().indexOf(r.file);await Promise.all(names().map((_,i)=>bad<0||i===bad?pulse(i,840,[{strokeDashoffset:-.8},{strokeDashoffset:-.35,offset:.4},{strokeDashoffset:.1}],true):0));if(cur!==me)return;
    names().forEach((_,i)=>paint(i));names().forEach((f,i)=>plugs(i,loose(f)||i===bad));working(false);if(bad>=0)widen(bad);
    say('<p><b>It did not start.</b> '+(r.file?esc(r.file)+': ':'')+esc(r.msg)+'</p><p>The last working release is still running, so nothing changed for customers.</p>','low');return;
  }
  await travel;if(cur!==me)return;$('deploy').classList.add('lit');setTimeout(()=>$('deploy').classList.remove('lit'),900);
  S.live=files;S.release++;m.deploys=(m.deploys||0)+1;keep();names().forEach((_,i)=>paint(i));
  pulse(4,460);if(!calm)await wait(380);if(cur!==me)return;
  if(phone())$('path').scrollIntoView({behavior:calm?'auto':'smooth'});
  say('');say('','low');follow='';seek=$('find').value='';level='';sift();
  const later=r.runs.length>1&&!r.pass,n=later?r.runs.at(-1):r.runs[0],before=S.good;$('count').textContent='Reading the new logs...';
  if(!await print(n,'release '+S.release+' is live, all three files',true)||cur!==me)return;
  count(n,before);setSign(r.pass);working(false);
  if(r.pass)return win();
  S.good=n.good+' of '+n.total;const bad=n.checks.filter(k=>k.bad.length),more=(m.hints||0)<3;
  say('<p><b>'+(later?'Better, but not fixed. The first night went well, and then another night failed. These are its logs.':'Still broken.')+'</b> '+(before?'Before: '+before+'. ':'')+'Now: '+n.good+' of '+n.total+'.</p><ul>'+bad.slice(0,3).map(k=>'<li>Not true yet: '+esc(k.name.charAt(0).toLowerCase()+k.name.slice(1))+'. For example: '+esc(k.bad[0])+'.</li>').join('')+'</ul>'+(more?'<div class="do"><button class="chip" id="nudge">Give me a hint</button></div>':''));
  showReply();if(more)$('nudge').onclick=()=>{$('hint').click();const h=cur.hints[(m.hints||1)-1];$('nudge').parentNode.outerHTML='<p>Hint: '+esc(h)+'</p>'};
};
function win(){
  const m=mem(cur.id),c=cur,first1=!m.done;if(first1&&c!==DEMO)fresh=c.id;if(m.done!=='yes')m.done=m.helped?'help':'yes';keep();$('desk').classList.add('won');const nx=nextCase(c),th=(m.theory||'').trim();
  say('<h3 id="won" tabindex="-1">'+esc(c.site)+' is open again</h3><p>'+esc(c.explain)+'</p><p>Developers call this: <b>'+esc(c.bugName)+'</b>.</p>'+(th?'<p>Your notes, to compare:</p><p class="mine">'+esc(th)+'</p>':'')+'<p>'+m.deploys+(m.deploys===1?' deploy':' deploys')+', '+(m.hints||0)+(m.hints===1?' hint':' hints')+(m.helped?', and the fix was shown':'')+'.</p><div class="do"><button class="go" id="next">Next case: '+esc(nx.title)+'</button><button class="chip" id="home2">Back to all cases</button></div>');
  $('next').onclick=()=>location.hash=nx.id;$('home2').onclick=()=>location.hash='';
  $('won').focus({preventScroll:true});showReply();
}
$('restart').onclick=async()=>{
  if(busy)return;const me=cur;working(true);go('deploy');say('<p>Turning the server off and on. The code stays the same...</p>','low');$('rig').classList.add('off');sagTo=calm?0:16;wires(500);const job=run(cur,S.live);if(!calm)await wait(700);const r=await job;if(cur!==me)return;
  $('rig').classList.remove('off');sagTo=0;wires(600);await pulse(3,300);pulse(4,420);if(cur!==me)return;
  say('');say('','low');
  if(r.built){const n=r.runs.at(-1);if(!await print(n,'server restarted, same code',true)||cur!==me)return;count(n);setSign(r.pass)}
  working(false);say(r.pass?'<p>Everything still works after the restart.</p>':'<p><b>The same thing happened again.</b> A restart does not fix a bug, it only runs the same code again. '+(names().some(loose)?'Your changes are not live yet. Press Deploy my fix.':'Change the code, then press Deploy my fix.')+'</p>');
};
$('undo').onclick=()=>{put(Object.fromEntries(names().map(f=>[f,orig(f)])));delete mem(cur.id).code;keep();say('<p>All three files are back to the original code.'+(names().some(loose)?' Deploy to make it live.':'')+'</p>','low')};
$('back').onclick=()=>location.hash='';

async function openCase(c){
  if(c===DEMO)delete store[c.id];cur=c;c.idre??=new RegExp(c.idLike,'g');const o=Object.fromEntries(Object.keys(c.files).map(f=>[f,c.files[f].code])),m=mem(c.id);
  S={live:{...o},code:{...o,...(m.code||{})},release:1,good:null};
  if(!$('home').hidden)homeY=scrollY;$('home').hidden=true;$('desk').hidden=false;$('desk').classList.remove('won');scrollTo(0,0);$('caller').scrollTop=0;$('tournext').textContent='Next';document.title=c.title+', Midnight Call';
  $('ctitle').textContent=c.title;$('symptom').textContent=c.site+'. '+c.symptom;$('says').textContent=c.says.who+': "'+c.says.text+'"';$('uses').innerHTML=c.tools.map(t=>'<li>'+esc(t)+'</li>').join('');
  $('theory').value=m.theory||'';$('saved').textContent=m.theory?'Saved':'';clueOn();level=seek=follow=$('find').value='';$('reply').innerHTML=$('low').innerHTML='';$('sheet').innerHTML='';$('count').textContent='';$('sign').textContent='Closed';$('sign').classList.remove('open');sagTo=0;$('rig').classList.remove('off');
  bays();delete $('slab').dataset.w;$('slab').children[0].classList.add('on');$('slots').children[0].setAttribute('aria-pressed','true');hints();sift();go('read');$('ctitle').focus({preventScroll:true});wires(500);
  if(!calm&&phone()){from=null;$('desk').animate([{opacity:0},{opacity:1}],{duration:260,easing:'ease-out'})}else if(!calm){const x=from?from.x:innerWidth/2,y=from?from.y:innerHeight/2;from=null;$('desk').animate([{clipPath:'circle(16px at '+x+'px '+y+'px)'},{clipPath:'circle(150vmax at '+x+'px '+y+'px)'}],{duration:850,easing:'cubic-bezier(.6,0,.15,1)'})}
  working(true);const r=await run(c,S.live);if(cur!==c)return;working(false);
  if(!r.built){say('<p><b>This case could not start.</b> '+esc(r.msg)+'</p>');return}
  const n=r.runs[0];await print(n,'the night so far, release 1',false);if(cur!==c)return;S.good=n.good+' of '+n.total;count(n);$('sheet').scrollTop=0;wires(200);
}
function goHome(){endTour();cur=null;$('desk').hidden=true;$('home').hidden=false;document.title='Midnight Call';calling=nextCase();street();ring(calling);scrollTo(0,homeY)}
function route(){const c=find(location.hash.slice(1));if(c!==DEMO)endTour();if(c){if(cur!==c)openCase(c).then(()=>{if(c===DEMO&&cur===c)tour()})}else if(cur)goHome()}
addEventListener('hashchange',route);

// The demo: a ghost hand solves one small case with the real buttons and a real deploy.
let trip=0,hurry=null,over=false;
function endTour(){trip++;over=false;$('tour').hidden=$('ghost').hidden=true;$('app').inert=false;$('desk').classList.remove('touring');delete $('desk').dataset.look;if(cur)wires(100);hurry?.();if(Object.hasOwn(store,DEMO.id)){delete store[DEMO.id];keep()}}
async function tour(){
  const me=++trip,alive=()=>{if(me!==trip||cur!==DEMO)throw 0},hold=async ms=>{let k;await Promise.race([new Promise(r=>k=setTimeout(r,ms)),new Promise(r=>hurry=r)]);clearTimeout(k);hurry=null;alive()};
  const say1=(t,ms)=>{$('tourtext').textContent=t;return hold(ms)},g=$('ghost');
  const hand=async(el,fx=.5,fy=.5)=>{if(phone())el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect();g.style.transform='translate('+(r.left+r.width*fx)+'px,'+(r.top+r.height*fy)+'px)';await wait(calm?0:900);alive()};
  const look=w=>$('desk').dataset.look=w;
  const tap=()=>{if(!calm)g.firstChild.animate([{transform:'scale(1)'},{transform:'scale(.78)'},{transform:'scale(1)'}],{duration:320})};
  const keys=async(t,text,at0)=>{for(let n=0;n<text.length;n++){t.value=t.value.slice(0,at0+n)+text[n]+t.value.slice(at0+n);t.dispatchEvent(new Event('input'));await wait(calm?0:48);alive()}};
  try{
    $('tour').hidden=false;$('tourstop').textContent='Stop demo';$('tournote').hidden=false;look('logs');$('app').inert=true;$('desk').classList.add('touring');wires(100);g.hidden=calm;g.style.transform='translate('+innerWidth/2+'px,'+innerHeight*.6+'px)';
    await say1('Mira sold many cakes but got little money. I start with the logs, never with the code.',4600);
    const all=[...$('sheet').children],lines=all.filter(l=>l.textContent.includes('K11'));await hand(lines[0],.45);tap();pick(lines[0]);
    await say1('Order K11 wants 3 cakes. Pressing its number shows only the lines about K11.',3600);
    tap();lines[0].querySelector('u')?.click();await say1('3 cakes wanted, but only 12 charged. A lemon cake costs 12, so someone paid for one cake. Who counted?',5400);
    const f=all.find(l=>l.dataset.s==='price.js');if(phone())f.scrollIntoView({block:'center'});$('unfollow')?.click();await hand(f,.5);tap();pick(f);await say1('Here: 3 x lemon = 12. It should be 36. The file that wrote this line is price.js.',4600);
    go('think');look('note');await hand($('theory'),.3,.3);tap();$('tourtext').textContent='These are my notes. Nobody checks them, they only help me think.';await keys($('theory'),'The price does not use the quantity.',0);await hold(1500);
    const i=names().indexOf('price.js');go('read');look('logs');await hand(f.querySelector('.src'),.5);tap();look('code');widen(i);go('fix');await wait(calm?0:500);alive();
    const t=$('slab').children[i].querySelector('textarea');await hand(t,.45,.3);tap();await say1('This is price.js. It receives qty, but returns the price of one cake.',4200);
    $('tourtext').textContent='The fix is small: multiply by qty.';await keys(t,' * qty',t.value.indexOf('= cake.price')+12);await say1('See the plug: price.js is changed, but customers still get the old code.',4400);
    look('deploy');await hand($('deploy'));tap();$('tourtext').textContent='Deploy sends my new code live. Then I read the new logs.';$('deploy').click();await wait(300);while($('deploy').getAttribute('aria-disabled')==='true'){alive();await wait(100)}alive();look('result');
    await say1('Open again: '+$('count').firstChild.textContent+'. Read, think, fix, deploy. That is the whole game.',6000);
    g.hidden=true;$('tournote').hidden=true;$('tourstop').textContent='Back to all cases';$('tourtext').textContent='Your turn. Now try a real case.';$('tournext').textContent='Solve my first case';over=true;
  }catch(x){if(x){console.error(x);endTour()}}
}
$('tournext').onclick=()=>{if(over)location.hash=nextCase().id;else hurry?.()};$('tourstop').onclick=()=>{location.hash=''};
// A press anywhere else in the demo points back to the two buttons that work.
$('desk').addEventListener('click',e=>{if($('desk').classList.contains('touring')&&!e.target.closest('#tour')&&!calm)$('tour').animate([{scale:1},{scale:1.035},{scale:1}],{duration:420,easing:'ease-out'})});

// Start: always the home page, and its lamp turns on, also after a reload inside a case.
{const c0=find(location.hash.slice(1)),c=c0&&c0!==DEMO?c0:nextCase();calling=c;street();ring(c);sunrise()}
