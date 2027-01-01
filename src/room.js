const $=i=>document.getElementById(i);
const motion=matchMedia('(prefers-reduced-motion:reduce)');let calm=motion.matches;motion.addEventListener('change',e=>calm=e.matches);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ease=x=>x*x*(3-2*x),hold=(x,a,b)=>Math.min(b,Math.max(a,x));
// A case opens out of the place that was pressed.
let from=null,homeY=0;addEventListener('pointerdown',e=>{from={x:e.clientX,y:e.clientY}},true);
// The lamp on the first screen is two finished pictures, made in ../studio. page.html turns it on as soon as they are ready.
function sunrise(){if('scrollRestoration'in history)history.scrollRestoration='manual';scrollTo(0,0)}
