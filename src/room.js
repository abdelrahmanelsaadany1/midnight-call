const $=i=>document.getElementById(i);
const motion=matchMedia('(prefers-reduced-motion:reduce)');let calm=motion.matches;motion.addEventListener('change',e=>calm=e.matches);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ease=x=>x*x*(3-2*x),hold=(x,a,b)=>Math.min(b,Math.max(a,x));
// A case opens out of the place that was pressed.
let from=null,homeY=0;addEventListener('pointerdown',e=>{from={x:e.clientX,y:e.clientY}},true);
// The first screen is prepared in the dark: the picture, the real fonts and the demo must all be in place first,
// so nothing moves once it is visible. Then one light brings everything up together.
let lit=false;const opened=(async()=>{
  const ready=Promise.all([...document.querySelectorAll('.room img')].map(i=>i.decode()).concat(['800 40px "Bricolage Grotesque"','400 17px "Hanken Grotesk"','600 17px "Hanken Grotesk"'].map(f=>document.fonts.load(f)))).catch(()=>{});
  await Promise.race([ready,new Promise(r=>setTimeout(r,1800))]);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  $('board').classList.add('on');await new Promise(r=>setTimeout(r,calm?0:2500));lit=true})();
function sunrise(){if('scrollRestoration'in history)history.scrollRestoration='manual';scrollTo(0,0)}
