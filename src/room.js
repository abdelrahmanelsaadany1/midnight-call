const $=i=>document.getElementById(i),board=$('board');
const motion=matchMedia('(prefers-reduced-motion:reduce)');let calm=motion.matches;motion.addEventListener('change',e=>calm=e.matches);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// The sign: a wall of bulbs. It writes the name by itself, and the name of a category when you point at its lines.
const sign=$('bulbs'),sg=sign.getContext('2d');
let bw=0,bh=0,cols=0,rows=0,pitch=11,ox=0,oy=0,lum=new Float32Array(0),goal=new Float32Array(0),lag=new Float32Array(0),heat=new Float32Array(0),sprites=[],said='',signAt=0,dawnAt=0,signRaf=0,mx=-999,my=-999;
function bulbsize(){
  const r=sign.getBoundingClientRect();if(!r.width)return;const d=Math.min(2,devicePixelRatio||1);bw=r.width;bh=r.height;sign.width=bw*d;sign.height=bh*d;sg.setTransform(d,0,0,d,0,0);
  pitch=Math.max(6.5,Math.min(13,bw/116));cols=Math.floor(bw/pitch);rows=Math.floor(bh/pitch);ox=(bw-(cols-1)*pitch)/2;oy=(bh-(rows-1)*pitch)/2;
  const n=cols*rows;lum=new Float32Array(n);goal=new Float32Array(n);lag=new Float32Array(n);heat=new Float32Array(n);
  sprites=Array.from({length:17},(_,i)=>{const k=i/16,s=Math.ceil(pitch*2.6*d),c=document.createElement('canvas');c.width=c.height=s;const g=c.getContext('2d'),m=s/2,R=pitch*.36*d;
    if(k>.05){const q=g.createRadialGradient(m,m,R*.5,m,m,m);q.addColorStop(0,'rgba(255,196,104,'+.42*k+')');q.addColorStop(1,'rgba(255,170,80,0)');g.fillStyle=q;g.fillRect(0,0,s,s)}
    const mix=(a,b)=>Math.round(a+(b-a)*k);g.fillStyle='rgb('+mix(27,255)+','+mix(56,226)+','+mix(63,168)+')';g.beginPath();g.arc(m,m,R*(.78+.22*k),0,7);g.fill();return c});
}
function write(text,from){
  if(!cols)return;said=text;const two=cols<70&&text.includes(' '),lines=two?text.split(' '):[text],c=document.createElement('canvas'),S=4;c.width=cols*S;c.height=rows*S;
  const g=c.getContext('2d',{willReadFrequently:true}),lh=c.height/lines.length;let f=lh*1.12;const font=()=>g.font='900 '+f+'px "Big Shoulders Display",Impact,sans-serif';font();
  const wide=Math.max(...lines.map(l=>g.measureText(l).width));if(wide>c.width*.94){f*=c.width*.94/wide;font()}
  g.fillStyle='#fff';g.textAlign='center';g.textBaseline='alphabetic';lines.forEach((l,i)=>{const m=g.measureText(l);g.fillText(l,c.width/2,lh*i+lh/2+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2)});
  const px=g.getImageData(0,0,c.width,c.height).data,sx=from?from.x/pitch:0;
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){let a=0;for(let v=0;v<S;v++)for(let u=0;u<S;u++)a+=px[((y*S+v)*c.width+x*S+u)*4+3];const i=y*cols+x;goal[i]=a>S*S*255*.46?1:0;lag[i]=calm||!from?0:Math.abs(x-sx)/cols*420+Math.random()*130}
  signAt=performance.now();glow();
}
function glow(){if(!signRaf&&!$('home').hidden)signRaf=requestAnimationFrame(bulbs)}
function bulbs(now){
  signRaf=0;if($('home').hidden)return;const p=calm||!dawnAt?1:Math.min(1,Math.max(0,(now-dawnAt-350)/3400)),power=p*p*(3-2*p);let busy=p<1;sg.clearRect(0,0,bw,bh);const reach=pitch*7;
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    const i=y*cols+x,X=ox+x*pitch,Y=oy+y*pitch,t=now-signAt-lag[i];
    if(t>0){const w=goal[i],up=calm||p<1?1:.2;lum[i]+=(w-lum[i])*up}
    const dx=X-mx,dy=Y-my,q=dx*dx+dy*dy;if(q<reach*reach)heat[i]=Math.max(heat[i],(1-Math.sqrt(q)/reach)*.85);heat[i]*=.94;
    const v=Math.min(1,lum[i]*(goal[i]?.94:1)*power+heat[i]);if(t<0||Math.abs(goal[i]-lum[i])>.01||heat[i]>.01)busy=true;
    sg.globalAlpha=Math.min(1,Math.max(v*1.6,power));const s=sprites[Math.round(v*16)],z=pitch*2.6;sg.drawImage(s,X-z/2,Y-z/2,z,z);
  }
  if(busy)glow();
}
board.addEventListener('pointermove',e=>{if(calm)return;const r=sign.getBoundingClientRect();mx=e.clientX-r.left;my=e.clientY-r.top;if(my<bh+80)glow()});
board.addEventListener('pointerleave',()=>{mx=my=-999});

// Pressing a bulb opens its case, and the case grows out of that bulb.
let from=null;
function connect(id,then){const j=board.querySelector('.jack[data-id="'+id+'"]'),q=j?.getBoundingClientRect();from=q&&q.bottom>0&&q.top<innerHeight?{x:q.left+q.width/2,y:q.top+q.height/2}:null;then()}
function measure(){if($('home').hidden)return;bulbsize();write(said||'Midnight Call')}
let sized=0;addEventListener('resize',()=>{clearTimeout(sized);sized=setTimeout(measure,120)});
function sunrise(){
  if('scrollRestoration'in history)history.scrollRestoration='manual';scrollTo(0,0);
  Promise.race([document.fonts?document.fonts.load('900 40px "Big Shoulders Display"').catch(()=>{}):0,new Promise(r=>setTimeout(r,900))]).then(()=>{dawnAt=performance.now();measure();board.classList.add('dawn')});
}
