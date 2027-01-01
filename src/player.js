// The small demo film. Every picture is made from one number, the time, so pause, restart and seek are exact.
{const LEN=16,ICON={play:'<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z" fill="currentColor"/></svg>',pause:'<svg viewBox="0 0 24 24"><path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor"/></svg>'};
let clock=0,playing=false,held=false,stamp=0;const part=(a,b)=>hold((clock-a)/(b-a),0,1);
function picture(){
  const add=' * qty'.slice(0,Math.round(part(6.4,8)*6)),after=clock>10.4,typing=clock>6&&clock<8.4;
  $('pv-code').innerHTML='async function <i>priceOf</i>(name, qty) {\n  const cake = await db.find(name);\n'+'<span class="'+(clock>5&&clock<9?'hot':'')+'">  return cake.price<u>'+add+'</u>'+(typing?'<s></s>':'')+';</span>\n}';
  const L=after?[[10.6,'order.js','K11 wants 3 cakes'],[11.3,'price.js','3 x lemon = 36'],[12,'pay.js','K11 charged 36']]:[[.5,'order.js','K11 wants 3 cakes'],[1.3,'price.js','3 x lemon = 12'],[2.1,'pay.js','K11 charged 12']];
  $('pv-log').innerHTML=L.map((l,n)=>'<div style="opacity:'+part(l[0],l[0]+.3)+';transform:translateY('+(1-part(l[0],l[0]+.3))*8+'px)" class="'+(!after&&n===1&&clock>3?'bad':after&&n&&clock>12.4?'good':'')+'"><span>'+l[1]+'</span>'+l[2]+'</div>').join('');
  const open=clock>13;$('pv-sign').textContent=open?'Open':'Closed';$('pv-sign').className=open?'open':'';$('pv-dep').className='dep'+(clock>9.5&&clock<10?' hit':'')+(clock>8?' rdy':'');
  $('pv-cap').textContent=clock<2.8?'Read the logs.':clock<5?'3 cakes, but only one was paid.':clock<8.4?'Fix the code.':clock<10.4?'Deploy it.':clock<13?'Read the new logs.':'The website is open again.';
  const K=[[0,82,88],[2.6,82,88],[3.4,60,86],[5,60,86],[6,62,38],[8.4,62,38],[9.3,89,56],[10.2,89,56],[11.5,92,72],[16,92,72]];let n=0;while(n<K.length-2&&clock>K[n+1][0])n++;const a=K[n],b=K[n+1],q=ease(hold((clock-a[0])/(b[0]-a[0]),0,1));$('pv-cur').style.left=a[1]+(b[1]-a[1])*q+'%';$('pv-cur').style.top=a[2]+(b[2]-a[2])*q+'%';const now=clock<2.8?0:clock<5?1:clock<8.4?2:3;[...$('steps').children].forEach((li,n)=>li.classList.toggle('now',playing&&n===now));$('pv-seek').value=clock/LEN*1000;$('pv-seek').style.setProperty('--p',clock/LEN*100+'%');
}
function film(on){if(on&&clock>=LEN)clock=0;playing=on;$('pv-play').innerHTML=on?ICON.pause:ICON.play;$('pv-play').setAttribute('aria-label',on?'Pause the demo':'Play the demo');$('player').classList.toggle('on',on);if(!on)picture();if(on){stamp=performance.now();requestAnimationFrame(reel)}}
function reel(now){if(!playing)return;clock=Math.min(LEN,clock+Math.max(0,now-stamp)/1000);stamp=now;picture();if(clock>=LEN)film(false);else requestAnimationFrame(reel)}
$('player').addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&!held&&!calm&&!playing)film(true)});
// It plays once by itself after the light is on, and rests when nobody can see it.
let first=true,seen=false;new IntersectionObserver(l=>{seen=l[0].isIntersecting;if(!seen&&playing)film(false);else if(seen&&first&&!calm)setTimeout(()=>{if(first&&seen&&!held&&!playing){first=false;film(true)}},2600)},{threshold:.4}).observe($('scr'));
$('pv-play').onclick=$('scr').onclick=()=>{first=false;held=playing;film(!playing)};$('pv-re').onclick=()=>{clock=0;held=false;picture();film(true)};$('pv-seek').oninput=e=>{clock=e.target.value/1000*LEN;picture()};film(false);clock=LEN>0?2.7:0;picture();clock=0;

}
