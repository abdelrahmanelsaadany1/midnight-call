const $=i=>document.getElementById(i),board=$('board');
const motion=matchMedia('(prefers-reduced-motion:reduce)');let calm=motion.matches;motion.addEventListener('change',e=>calm=e.matches);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// The desk lamp. The page opens dark with the lamp off, then the lamp turns on and its light grows.
let lampOn=false,power=0,scene=null,raf=0,mx=0,my=0;
const ease=x=>x*x*(3-2*x),hold=(x,a,b)=>Math.min(b,Math.max(a,x));
function lamp(on){lampOn=on;board.classList.toggle('lit',on);if(on)board.classList.add('seen');wake()}
function wake(){if(scene&&!raf&&!$('home').hidden)raf=requestAnimationFrame(scene.frame)}
async function build(){
  const T=await import('three'),{RoomEnvironment}=await import('three/addons/environments/RoomEnvironment.js');
  const R=new T.WebGLRenderer({canvas:$('stage'),antialias:true});R.setPixelRatio(Math.min(devicePixelRatio,1.75));R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;R.toneMapping=T.ACESFilmicToneMapping;R.toneMappingExposure=1.05;
  const S=new T.Scene();S.background=new T.Color('#020308');S.environment=new T.PMREMGenerator(R).fromScene(new RoomEnvironment(),.04).texture;const cam=new T.PerspectiveCamera(30,1,.1,60);
  const M=(c,o={})=>new T.MeshPhysicalMaterial({color:c,roughness:.45,...o}),brass=M('#c9963f',{metalness:1,roughness:.24}),black=M('#141416',{metalness:.6,roughness:.42}),red=M('#e2452b',{clearcoat:1,clearcoatRoughness:.15,roughness:.35});
  const g=new T.Group();S.add(g);const mesh=(geo,m,p,x=0,y=0,z=0,cast=true)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=cast;o.receiveShadow=true;p.add(o);return o};
  const lathe=pts=>new T.LatheGeometry(new T.SplineCurve(pts.map(p=>new T.Vector2(...p))).getPoints(60),96),rod=(a,b,r,m)=>{const A=new T.Vector3(...a),B=new T.Vector3(...b),o=mesh(new T.CylinderGeometry(r,r,A.distanceTo(B),24),m,g);o.position.copy(A).lerp(B,.5);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),B.sub(A).normalize())};
  const FLOOR=-2.75,A=[.9,FLOOR+.3,0],B=[1.75,-.5,0],C=[-.1,1.55,0];
  mesh(lathe([[1.1,0],[1.1,.1],[1,.2],[.3,.28],[0,.3]]),red,g,.9,FLOOR);for(const z of[-.1,.1]){rod([A[0],A[1],z],[B[0],B[1],z],.045,brass);rod([B[0],B[1],z],[C[0],C[1],z],.045,brass)}
  for(const p of[A,B,C])mesh(new T.CylinderGeometry(.17,.17,.36,40),black,g,...p).rotation.x=Math.PI/2;
  const h=new T.Group();h.position.set(...C);h.rotation.z=-.62;g.add(h);const pts=[[1.14,-1.15],[1.1,-1.05],[.62,-.35],[.42,.05],[.34,.34],[.2,.42]];mesh(lathe(pts),red,h);mesh(lathe(pts.map(([x,y])=>[x-.03,y-.01])),M('#fff6e6',{side:T.BackSide}),h);mesh(new T.CylinderGeometry(.2,.2,.06,40),red,h,0,.42);
  const glass=M('#fff1d6',{emissive:'#ffb866',emissiveIntensity:0,roughness:.3});mesh(new T.SphereGeometry(.34,40,28),glass,h,0,-.68,0,false);const L=new T.Object3D();L.position.set(0,-.85,0);h.add(L);
  // A cup of coffee on the desk. It steams for a short while, then the picture rests.
  const cup=new T.Group();cup.position.set(-1.3,FLOOR,-.75);g.add(cup);const clay=M('#fbf3e4',{emissive:'#fbe9cc',emissiveIntensity:0,roughness:.32,clearcoat:.6,clearcoatRoughness:.25});
  mesh(lathe([[.44,0],[.46,.03],[.56,.05],[.7,.11],[.71,.13],[.55,.09],[.01,.07]]),clay,cup);mesh(lathe([[.24,.08],[.34,.16],[.41,.4],[.43,.78],[.415,.8],[.39,.77],[.37,.42],[.3,.2]]),clay,cup).material.side=T.DoubleSide;
  const ear=mesh(new T.TorusGeometry(.19,.045,16,40),clay,cup,-.47,.46,0);ear.scale.set(.9,1.1,1);mesh(new T.CircleGeometry(.392,48),M('#3a1d0e',{roughness:.12,clearcoat:1}),cup,0,.68,0,false).rotation.x=-Math.PI/2;
  const steam=new T.Mesh(new T.PlaneGeometry(.9,1.7),new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{t:{value:0},k:{value:0}},vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 v;uniform float t,k;float s(float o,float w){float x=v.x-.5-o-(sin(v.y*6.-t*1.1+o*20.)*.09+sin(v.y*11.-t*1.7+o*9.)*.035)*v.y*1.6;return exp(-x*x/(w*(.25+v.y)));}void main(){float a=(s(-.07,.006)+.8*s(.09,.005))*smoothstep(0.,.18,v.y)*pow(1.-v.y,1.5);gl_FragColor=vec4(1.,.94,.84,a*k*.34);}'}));steam.position.set(0,1.5,0);cup.add(steam);let warm=0;
  const wall=mesh(new T.PlaneGeometry(60,40),new T.MeshStandardMaterial({color:'#22559a',roughness:.94}),S,0,0,-2.5,false);mesh(new T.BoxGeometry(60,.6,7.5),new T.MeshStandardMaterial({color:'#1b4682',roughness:.6,envMapIntensity:.5}),S,0,FLOOR-.3,.6,false);
  const light=new T.PointLight('#ffe0b4',0,0,1.7);light.castShadow=true;light.shadow.mapSize.set(1024,1024);light.shadow.bias=-.0015;light.shadow.normalBias=.04;light.shadow.camera.near=.12;light.shadow.radius=5;S.add(light);
  let phone=false,cx=0,sx=0,sy=0,last=0,moon=0;
  const size=()=>{const w=board.clientWidth,H=board.clientHeight;if(!w)return;phone=w<=760;R.setSize(w,H,false);cam.aspect=w/H;cam.fov=phone?46:30;phone?cam.setViewOffset(w,H,0,H*.15,w,H):cam.clearViewOffset();cam.updateProjectionMatrix();cx=phone?.35:-Math.min(3.1,cam.aspect*1.75);wake()};
  const frame=now=>{
    raf=0;if($('home').hidden||scrollY>innerHeight*1.05)return;const dt=Math.min(.1,(now-(last||now))/1000)||.016;last=now;
    moon=Math.min(1,moon+dt/(calm?.01:.9));power=hold(power+(lampOn?dt/(calm?.01:2.8):-dt/.5),0,1);const k=ease(power)*power;
    glass.emissiveIntensity=7*Math.min(1,power*2.2)*(power>0);light.intensity=78*k;clay.emissiveIntensity=.1*k;S.environmentIntensity=.05*moon+.19*k;L.getWorldPosition(light.position);
    const tx=calm?0:mx*.7,ty=calm?0:-my*.35;sx+=(tx-sx)*.06;sy+=(ty-sy)*.06;const y=phone?-1.5:-.1;cam.position.set(cx+sx,y+sy,14);cam.lookAt(cx,y,0);if(power>.6&&!calm)warm+=dt;const puff=ease(hold(warm/2,0,1))*(1-ease(hold((warm-14)/4,0,1)));steam.material.uniforms.t.value=warm;steam.material.uniforms.k.value=puff;steam.visible=puff>0;R.render(S,cam);
    if(moon<1||(!calm&&lampOn&&warm<18)||power!==(lampOn?1:0)||Math.abs(tx-sx)+Math.abs(ty-sy)>.002)wake();else last=0;
  };
  scene={size,frame};size();
}
board.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse')return;mx=e.clientX/innerWidth-.5;my=e.clientY/innerHeight-.5;wake()});
addEventListener('scroll',wake,{passive:true});addEventListener('resize',()=>scene?.size());
// A case opens out of the place that was pressed.
let from=null,homeY=0;addEventListener('pointerdown',e=>{from={x:e.clientX,y:e.clientY}},true);
function measure(){if(scene&&!$('home').hidden)scene.size()}
function sunrise(){
  if('scrollRestoration'in history)history.scrollRestoration='manual';scrollTo(0,0);
  // No 3D on this device: the page still opens, with a painted light.
  const ready=build().catch(()=>board.classList.add('flat'));
  Promise.race([ready,new Promise(r=>setTimeout(r,3000))]).then(()=>setTimeout(()=>lamp(true),calm?0:1300));
}
