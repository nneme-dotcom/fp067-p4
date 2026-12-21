(function(){
"use strict";
/* ===== kit.js ===== */
/* ---------- Kit común de los drills: utilidades, formato de grabación y cómo se juntan los grupos ----------

   Formato común de TODOS los drills del stage (cada uno en su fichero sim-*.js):

     function SimAlgo(b, ctx) → {
       simulate()   → {tracks, channels, events, total, fx?}   un rally (o una tanda) ya jugado, con las ids del equipo
       roles?       {id: 'S' | 'L'}       camisetas de armadora y líbero que el drill necesita
       variants?    [[clave, texto], …]   botones de variante (variantKey?: campo del bloque que cambian)
       frame?(t, fx)                      efectos por fotograma (silbato, música); fx: lo que devolvió ese rally
       sound?       true si tiene música
       skins?       aspecto de los balones de cada canal ('med' | 'tennis')
       cleanup?()   lo que haya que parar al cambiar de drill (la escena ya se limpia sola)
     }

   b: el bloque de la sesión (nombre, variante, minutos…) · ctx.prop(obj): añade un objeto a la escena que es del drill
   (conos, aros, rótulos en el suelo) y se quita solo al cambiar de drill.
   Las ids del equipo son p1…p12 (las jugadoras) y C (el entrenador). Todo se graba con Rec(). */

/* ---------- Utilidades (una sola vez para todo el simulador) ---------- */
const GRAV=9.81,BR=0.11;                       // gravedad y radio del balón
const PARK0={x:0,y:-3,z:80};                   // balón guardado fuera de la escena
const d2=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const ang=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z); // hacia dónde mira quien está en a para ver b
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const mix=(a,b,u)=>({x:a.x+(b.x-a.x)*u,z:a.z+(b.z-a.z)*u});
const ease=u=>u<.5?2*u*u:1-Math.pow(-2*u+2,2)/2;
const wrapA=a=>Math.atan2(Math.sin(a),Math.cos(a));
const rnd=(a,b)=>a+Math.random()*(b-a);
const gss=()=>{let u=0,v=0;while(!u)u=Math.random();while(!v)v=Math.random();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v);};
const pick=a=>a[Math.floor(Math.random()*a.length)];

// gestos alrededor del contacto: [tiempo respecto al toque, postura]
const CORE={hit:[[-.22,'load'],[0,'hit'],[.2,'follow']],dig:[[-.12,'dig'],[.06,'dig'],[.26,'digFollow']],
  set:[[-.22,'setLoad'],[.04,'setPush'],[.2,'setPush']],throw:[[-.3,'cload'],[0,'chit'],[.3,'cfollow']],
  tip:[[-.2,'tipLoad'],[0,'tip'],[.22,'tip']],throw2:[[-.3,'throwLoad'],[0,'throwOut'],[.3,'throwOut']],
  throw1:[[-.35,'t1Load'],[0,'t1Release'],[.3,'t1Release']],
  // remate de pie, sin salto (peppers)
  shit:[[-.45,'sHitLoad'],[0,'sHit'],[.25,'sFollow'],[.6,'ready']]};
CORE.bump=CORE.dig;CORE.free=CORE.set;
const WHIFF=[[-.2,'digPre'],[.05,'digFollow']];   // se lanza a por el balón pero no llega

// un solo nivel en el stage: muy poco error, el ejercicio no pierde el ritmo
const LEVEL='ideal';
// modo limpio (vídeos del P3): «?clean» en la dirección quita los errores de ejecución (habilidad 1, error 0,
// todos los saques dentro). Sin «?clean» todo sigue exactamente igual que antes
const CLEAN=/[?&]clean\b/.test(location.search);
const LVL={ideal:CLEAN?{skill:1,err:0,inP:1,netP:0,react:[.12,.18],slow:1.0,passErr:0}:{skill:.985,err:.22,inP:.97,netP:.02,react:[.12,.18],slow:1.0,passErr:.28}};
const NAME=id=>(PEOPLE.find(p=>p.id===id)||{name:'Coach'}).name;
const ROLEIDS=r=>PEOPLE.filter(p=>p.role===r).map(p=>p.id);
// tiempo que tarda una persona en recorrer d metros (motor común), con margen para curvas y giros
// en modo limpio con más margen (1,45): así el motor nunca ve un desplazamiento más rápido de lo humano
const moveTime=(d,lv)=>Math.max(VBM.moveTime(d,d<2.6?'adjust':'run')*(CLEAN?1.45:1.15),d<1.5?VBM.moveTime(d,'walk'):0)*lv.slow;

/* ---------- Rec: una tanda grabada (claves de cada jugadora, canales de balón y rótulos) ---------- */
function Rec(){
  const R={tracks:{},chs:[],events:[],P:{},busy:[]};
  // una clave: dónde está, con qué postura y opciones del motor (walk, face, y, j salto, sv saque, timed, hop, lift, fp pies)
  R.key=(id,t,pose,p,o={})=>{const k={t,x:p.x,z:p.z,y:o.y||0,pose,walk:!!o.walk,face:o.face};if(o.sh)k.sh=true;   // sh: pasos laterales sin girarse
    if(o.hop)k.hop=o.hop;   // hop: salto en el sitio que acaba en esta clave y dura «hop» s (sin el clip de carrera de ataque)
    for(const f of ['sv','j','timed','hop','lift','fp','sh'])if(o[f])k[f]=o[f];
    (R.tracks[id]||(R.tracks[id]=[])).push(k);return k;};
  R.at=(id)=>R.P[id];
  // va a un sitio lo más rápido que puede una persona (o en un tiempo fijo si se pide); devuelve cuándo llega.
  // Si tiene que cambiar de campo, pasa por fuera del poste (nunca por debajo de la red)
  R.go=(id,t0,to,lv,o={})=>{const a=R.P[id];if(!a)return t0;
    if(a&&a.x*to.x<0){const u=a.x/(a.x-to.x),zc=a.z+(to.z-a.z)*u;
      // por fuera del poste: dos puntos a 1,5 m a cada lado de la línea de la red, para que al redondear la esquina
      // no pase por debajo de la red
      if(Math.abs(zc)<5.6){const zs=zc>=0?6.0:-6.0,sa=Math.sign(a.x),w1={x:sa*1.5,z:zs},w2={x:-sa*1.5,z:zs};
        const d1=d2(a,w1),dm=d2(w1,w2),d3=d2(w2,to),D=d1+dm+d3,tt=o.T;
        const t1=R.go1(id,t0,w1,lv,{...o,T:tt?tt*d1/D:undefined,pose:'ready'});
        const t2=R.go1(id,t1,w2,lv,{...o,T:tt?tt*dm/D:undefined,pose:'ready'});
        return R.go1(id,t2,to,lv,{...o,T:tt?tt*d3/D:undefined});}}
    return R.go1(id,t0,to,lv,o);};
  R.go1=(id,t0,to,lv,o={})=>{const a=R.P[id];t0=Math.max(t0,a.t);const d=d2(a,to);
    if(d<0.05){R.P[id]={...a,t:t0};return t0;}
    R.key(id,t0,'ready',a,{face:a.face});
    const T=o.T||Math.max(0.25,moveTime(d,lv));const f=o.face!==undefined?o.face:a.face;
    R.key(id,t0+T,o.pose||'ready',to,{walk:true,face:f});R.P[id]={x:to.x,z:to.z,face:f,t:t0+T};return t0+T;};
  // recorre una lista de puntos a velocidad v (m/s); cada tramo que cruza x=0 se parte allí para el motor
  R.walk=(id,t0,pts,v,o={})=>{let t=t0,prev=pts[0];R.key(id,t,'ready',prev,{face:o.face0!==undefined?o.face0:(R.P[id]||{}).face});
    const legs=[];for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i];
      if(a.x*b.x<0){const u=a.x/(a.x-b.x);legs.push({x:0,z:a.z+(b.z-a.z)*u});}legs.push(b);}
    for(const p of legs){const d=d2(prev,p);if(d<0.02)continue;t+=d/v;R.key(id,t,'jog',p,{walk:true,face:o.face});prev=p;}
    R.P[id]={x:prev.x,z:prev.z,face:o.face!==undefined?o.face:(R.P[id]||{}).face,t};return t;};
  R.hold=(id,t,pose='ready',face)=>{const a=R.P[id];const f=face!==undefined?face:a.face;R.key(id,t,pose,a,{face:f});R.P[id]={...a,face:f,t:Math.max(a.t,t)};};
  R.gest=(id,T,kind,face)=>{const a=R.P[id];const f=face!==undefined?face:a.face;
    for(const [dt,pose] of (CORE[kind]||CORE.dig))R.key(id,T+dt,pose,a,{face:f});R.P[id]={...a,face:f,t:T+0.3};};
  // canales de balón: cada balón vivo usa uno libre
  R.ball=(t0)=>{for(let i=0;i<=NEXTRA;i++){if(!R.chs[i])R.chs[i]=[];if((R.busy[i]||0)<=t0){R.busy[i]=1e9;return i;}}return 0;};
  R.free=(c,t)=>{R.busy[c]=t+0.05;};
  R.fly=(c,t0,p0,t1,p1)=>{const T=t1-t0;(R.chs[c]||(R.chs[c]=[])).push({t0,t1,p0,p1,h:GRAV*T*T/8});};
  R.appear=(c,t,p)=>{R.chs[c].push({t0:t-0.002,t1:t-0.001,p0:PARK0,p1:p,h:0});};
  R.vanish=(c,t,p,keep)=>{R.chs[c].push({t0:t,t1:t+0.001,p0:p,p1:PARK0,h:0,keep:!!keep});R.free(c,t+0.01);};
  R.carry=(c,t0,t1,p0,p1,id)=>{R.chs[c].push({t0,t1,p0,p1,h:0,held:{id,type:'two'}});};
  R.roll=(c,t,p)=>{const q={x:p.x+rnd(-.6,.6),y:BR,z:p.z+rnd(-.6,.6)};R.rollTo(c,t,p,t+0.5,q);return q;};
  R.rollTo=(c,t0,p0,t1,p1)=>{(R.chs[c]||(R.chs[c]=[])).push({t0,t1,p0:{...p0,y:BR},p1:{...p1,y:BR},h:0});};
  R.ev=(t,kind,actor,main,sub,board)=>R.events.push({t,kind,actor,main,sub,board});
  // resultado en el formato común
  R.result=(total,fx)=>({tracks:R.tracks,channels:R.chs,events:R.events.sort((a,b)=>a.t-b.t),total,fx});
  return R;
}

/* ---------- Saque (compartido por los drills que sacan) ---------- */
// altura del balón al pasar por la red (x=0) en un vuelo parabólico
const SVT=()=>VBM.serveTimes('float');
// saque flotante de pie desde «sp» hacia «to» (punto de contacto o de caída) en un vuelo de T segundos
function serveBall(R,id,T,sp,to,tf){
  const S=SVT();if(R.P[id]&&d2(R.P[id],sp)>0.1)R.go(id,R.P[id].t,sp,LVL[LEVEL]);
  const dx=sp.x<0?1:-1,face=Math.atan2(to.x-sp.x,to.z-sp.z);
  R.key(id,T-S.start-0.3,'ready',sp,{face});R.key(id,T,'ready',sp,{face,sv:'float'});R.P[id]={x:sp.x,z:sp.z,face,t:T+S.after};
  const c=R.ball(T-S.start);const hand={x:sp.x+dx*.25,y:1.3,z:sp.z},cp={x:sp.x+dx*.6,y:2.0,z:sp.z};
  R.appear(c,T-S.start,hand);R.chs[c].push({t0:T-S.start,t1:T-S.toss,p0:hand,p1:hand,h:0});R.fly(c,T-S.toss,hand,T,cp);R.fly(c,T,cp,T+tf,to);
  return {c,cp};
}
// resultado de un saque según el nivel: dentro (con error alrededor del objetivo), red o fuera
function serveOutcome(lv,aim,toSide){
  const r=Math.random(),s=toSide==='A'?-1:1;
  if(r<lv.inP){const p={x:aim.x+gss()*lv.err*0.7,z:aim.z+gss()*lv.err};p.x=s<0?clamp(p.x,-8.8,-0.6):clamp(p.x,0.6,8.8);p.z=clamp(p.z,-4.4,4.4);return {kind:'in',p};}
  if(r<lv.inP+lv.netP)return {kind:'net',p:{x:-s*0.15,z:aim.z*0.7}};
  return {kind:'out',p:{x:s*rnd(9.4,10.4),z:aim.z+gss()*1.5}};
}
const ZONEPT={A:{1:{x:-7.2,z:3.0},6:{x:-7.2,z:0},5:{x:-7.2,z:-3.0}},B:{1:{x:7.2,z:-3.0},6:{x:7.2,z:0},5:{x:7.2,z:3.0}}};
const T23={A:{x:-1.8,z:1.0},B:{x:1.8,z:-1.0}};

/* ---------- Varios grupos en un mismo drill ----------
   Los simuladores de un grupo pequeño (pepper de dos, Ball control, Defense and attack) juegan con sus propias ids
   (A, B, x1…, r1…, S0…). Cada grupo se coloca en la pista (desplazado y/o en espejo al otro campo) y sus ids pasan a
   las del equipo. Las armadoras del grupo (S, S0…) van a armadoras del equipo y las líberos (L1…) a líberos. */
const XF=(p,xf)=>{const s=xf.m?-1:1;return {...p,x:s*(p.x+(xf.dx||0)),z:s*p.z};};
const XFACE=(f,xf)=>f===undefined||f===null?f:(xf.m?f+Math.PI:f);
const roleOfLocal=id=>id==='C'?'C':/^S\d?$/.test(id)?'S':/^L\d$/.test(id)?'L':'O';
function assignIds(ids,pool){
  const used=new Set(),map={};
  const take=list=>{for(const p of list)if(pool.includes(p)&&!used.has(p)){used.add(p);return p;}return null;};
  const S=ROLEIDS('S'),L=ROLEIDS('L');
  const rest=[...pool.filter(p=>!S.includes(p)&&!L.includes(p)),...pool.filter(p=>L.includes(p)),...pool.filter(p=>S.includes(p))];
  const w={S:0,L:1,O:2,C:3};
  for(const id of ids.slice().sort((a,b)=>w[roleOfLocal(a)]-w[roleOfLocal(b)])){const r=roleOfLocal(id);
    if(r==='C'){map[id]='C';continue;}
    map[id]=(r==='S'&&take(S))||(r==='L'&&take(L))||take(rest);}
  return map;
}
// runs: [{res, map, xf, silent}] → un solo resultado con las ids del equipo (los grupos «silent» no ponen rótulos)
function mergeRuns(runs){
  const tracks={},channels=[],events=[];let total=0;
  for(const r of runs){
    for(const id in r.res.tracks){const g=r.map[id];if(!g)continue;
      for(const k of r.res.tracks[id]){const q={...XF(k,r.xf),face:XFACE(k.face,r.xf)};if(k.j)q.j={...k.j};(tracks[g]||(tracks[g]=[])).push(q);}}
    for(const segs of (r.res.channels||[])){
      channels.push(segs.map(s=>{const q={...s,p0:XF(s.p0,r.xf),p1:XF(s.p1,r.xf)};if(s.held)q.held={...s.held,id:r.map[s.held.id]||s.held.id};return q;}));}
    for(const e of r.res.events)events.push({...e,actor:e.actor?r.map[e.actor]||null:null,silent:r.silent||undefined});
    total=Math.max(total,r.res.total);}
  return {tracks,channels,events:events.sort((a,b)=>a.t-b.t),total};
}
// los roles (camiseta) que salen de la asignación: armadoras y líberos de los grupos
function rolesOfMaps(maps){const r={};for(const m of maps)for(const id in m){const g=m[id],ro=roleOfLocal(id);if(g&&g!=='C'&&(ro==='S'||ro==='L'))r[g]=ro;}return r;}
// un objeto de la escena en el otro campo (espejo): posición y giro
function mirrorProp(o){o.position.x=-o.position.x;o.position.z=-o.position.z;if(Math.abs(o.rotation.x+Math.PI/2)<0.01)o.rotation.z+=Math.PI;else o.rotation.y+=Math.PI;return o;}
// lanzar el balón a mano en vez de sacar (Side-out, ReceWheel): «two» a dos manos por encima de la cabeza, como un saque de
// banda de fútbol; «one» a una mano. Mismo resultado que serveBall: {c, cp}
function throwBall(R,id,T,sp,to,tf,how){
  if(R.P[id]&&d2(R.P[id],sp)>0.1)R.go(id,R.P[id].t,sp,LVL[LEVEL]);
  const face=Math.atan2(to.x-sp.x,to.z-sp.z),fx=Math.sin(face),fz=Math.cos(face);
  R.key(id,T-1.0,'ready',sp,{face});R.gest(id,T,how==='one'?'throw1':'throw2',face);R.P[id]={x:sp.x,z:sp.z,face,t:T+0.5};
  const c=R.ball(T-1.0),hold={x:sp.x+fx*.2,y:1.2,z:sp.z+fz*.2},cp=how==='one'?{x:sp.x+fx*.35-fz*.25,y:2.1,z:sp.z+fz*.35+fx*.25}:{x:sp.x+fx*.3,y:2.3,z:sp.z+fz*.3};
  R.appear(c,T-1.0,hold);R.chs[c].push({t0:T-1.0,t1:T-0.35,p0:hold,p1:hold,h:0});R.fly(c,T-0.35,hold,T,cp);R.fly(c,T,cp,T+tf,to);
  return {c,cp};
}
// remate de pie (sin salto): autolanzamiento y golpe por encima de la cabeza. {c, cp}
function standingSpike(R,id,T,sp,to,tf){
  if(R.P[id]&&d2(R.P[id],sp)>0.1)R.go(id,R.P[id].t,sp,LVL[LEVEL]);
  const face=Math.atan2(to.x-sp.x,to.z-sp.z),fx=Math.sin(face),fz=Math.cos(face);
  R.key(id,T-1.4,'ready',sp,{face});R.key(id,T-0.9,'toss',sp,{face});R.gest(id,T,'hit',face);R.P[id]={x:sp.x,z:sp.z,face,t:T+0.5};
  const c=R.ball(T-1.4),hand={x:sp.x+fx*.3,y:1.3,z:sp.z+fz*.3},cp={x:sp.x+fx*.4,y:2.45,z:sp.z+fz*.4};
  R.appear(c,T-1.4,hand);R.chs[c].push({t0:T-1.4,t1:T-0.9,p0:hand,p1:hand,h:0});R.fly(c,T-0.9,hand,T,cp);R.fly(c,T,cp,T+tf,to);
  return {c,cp};
}
// camino de a a b sin pasar por debajo de la red: si la cruza entre los postes, da la vuelta por fuera del poste
function netPath(a,b){
  if(a.x*b.x>=0)return [a,b];
  const u=a.x/(a.x-b.x),zc=a.z+(b.z-a.z)*u;if(Math.abs(zc)>=5.6)return [a,b];
  const zs=zc>=0?6.0:-6.0,sa=Math.sign(a.x);
  return [a,{x:sa*1.5,z:zs},{x:-sa*1.5,z:zs},b];
}


/* ===== scene.js ===== */
/* ---------- Escena del stage: pista, red, figuras, balones, cámaras y bucle de dibujo ----------
   Viene de la plantilla de los drills (html/side-out.html) pero es propia del stage: aquí no hay ningún drill.
   Lo que se ve en cada momento es un «episodio» (EPI): un rally, el agua o el cambio de sitio entre drills.
     EPI = {tracks, chans, events, caps, total, kind, label, rate, fx}
     chans[0] es el balón principal y chans[i] el balón extra i (ThrowRunBounceCatch usa uno por jugadora).
   El visor (viewer.js) decide qué episodio toca y llama a showEpisode(); aquí solo se dibuja. */
const $=id=>document.getElementById(id);
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- Colores de escena ---------- */
const C={court:'#EE7A35',sky:'#49A7DD',skySide:'#2D7DB2',line:'#FFFFFF',
  pale:'#9FD6F3',red:'#E4473B',gold:'#F2B630',coach:'#2A3542',net:'#1E2732'};

/* ---------- Render ---------- */
const stage=$('stage');
// sin Three.js o sin WebGL no se puede dibujar: se avisa dentro del cuadro en vez de dejarlo en blanco
function failStage(msg){const d=document.createElement('div');d.className='fail';d.setAttribute('role','alert');d.textContent=msg;stage.appendChild(d);}
if(!window.THREE||!THREE.OrbitControls||!window.VBM){failStage('The animation could not load. Check the connection and reload the page.');throw new Error('sin Three.js');}
let renderer;
try{renderer=new THREE.WebGLRenderer({antialias:true});}catch(err){failStage('This animation needs WebGL. Try another browser or device.');throw err;}
/* Nitidez: se dibuja con todos los píxeles reales de la pantalla (hasta 3 por punto, como el iPhone),
   sin pasar de unos 6 millones de píxeles por fotograma. Si un aparato no llega a 60 fps, viewer.js baja un poco,
   pero nunca por debajo de 2 píxeles por punto en las pantallas que los tienen. */
const DPR_MAX=()=>Math.min(3,window.devicePixelRatio||1);
const dprFor=(w,h)=>{let r=DPR_MAX();if(typeof PERF!=='undefined'&&PERF.cap!=null)r=Math.min(r,PERF.cap);return Math.max(1,Math.min(r,Math.sqrt(6e6/Math.max(1,w*h))));};
renderer.setPixelRatio(DPR_MAX());
stage.prepend(renderer.domElement);
// si el navegador pierde el contexto gráfico (pasa en móvil), se avisa y se recarga al recuperarlo
renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();failStage('Graphics paused by the device. Tap to reload.');stage.addEventListener('click',()=>location.reload(),{once:true});});
renderer.domElement.addEventListener('webglcontextrestored',()=>location.reload());
const scene=new THREE.Scene();
const cam=new THREE.OrthographicCamera(-10,10,10,-10,0.1,300);
const controls=new THREE.OrbitControls(cam,renderer.domElement);
controls.enableDamping=true;controls.maxPolarAngle=Math.PI*0.495;controls.minZoom=0.6;controls.maxZoom=5;
controls.target.set(0,0.6,0);
function setBg(){scene.background=new THREE.Color(css('--stage')||'#E2EBF2');}
setBg();
scene.add(new THREE.HemisphereLight(0xffffff,0x9fb3c4,0.9));
const sun=new THREE.DirectionalLight(0xffffff,0.65);sun.position.set(-6,14,9);scene.add(sun);

const matCache={};
const mat=c=>matCache[c]||(matCache[c]=new THREE.MeshStandardMaterial({color:c,roughness:.85,metalness:0}));
const basic=(c,o=1)=>new THREE.MeshBasicMaterial({color:c,transparent:o<1,opacity:o,depthWrite:o>=1});
const cyl=(r1,r2,h,m,seg=14)=>new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,seg),m);
const box=(w,h,d,m)=>new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);

/* ---------- Pista ---------- */
{const slab=new THREE.Mesh(new THREE.BoxGeometry(27,0.4,15),[mat(C.skySide),mat(C.skySide),mat(C.sky),mat(C.skySide),mat(C.skySide),mat(C.skySide)]);
 slab.position.y=-0.2;scene.add(slab);
 const court=new THREE.Mesh(new THREE.PlaneGeometry(18,9),mat(C.court));court.rotation.x=-Math.PI/2;court.position.y=0.002;scene.add(court);
 const lineM=basic(C.line);
 const addLine=(x,z,w,d)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,0.004,d),lineM);m.position.set(x,0.005,z);scene.add(m);};
 addLine(0,4.475,18,0.05);addLine(0,-4.475,18,0.05);addLine(8.975,0,0.05,9);addLine(-8.975,0,0.05,9);
 addLine(0,0,0.05,9);addLine(3,0,0.05,9);addLine(-3,0,0.05,9);
 for(const x of [3,-3])for(const s of [1,-1])for(let i=0;i<5;i++)addLine(x,s*(4.5+0.25+i*0.35),0.05,0.15);}
// los textos pintados en la escena (zonas, rótulos del suelo) se dibujan al doble de resolución: nítidos en alta densidad
const ANISO=renderer.capabilities.getMaxAnisotropy();
function textTex(txt,size,color,w=256,h=256,weight=700){
  const c=document.createElement('canvas');c.width=w*2;c.height=h*2;const g=c.getContext('2d');g.scale(2,2);
  g.fillStyle=color;g.font=`${weight} ${size}px "Barlow Condensed","Arial Narrow",sans-serif`;
  g.textAlign='center';g.textBaseline='middle';g.fillText(txt,w/2,h/2+size*0.05);
  const t=new THREE.CanvasTexture(c);t.anisotropy=ANISO;return t;
}
// rótulo pintado en el suelo (no se añade a la escena: lo añade quien lo pide)
function floorText(txt,x,z,w,h,size,opacity,cw=256,ch=256){
  const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:textTex(txt,size,'#ffffff',cw,ch),transparent:true,opacity,depthWrite:false}));
  m.rotation.x=-Math.PI/2;m.position.set(x,0.008,z);return m;
}

/* ---------- Red ---------- */
{const net=new THREE.Group();scene.add(net);
 for(const z of [-5.1,5.1]){const p=cyl(0.055,0.055,2.6,mat(C.net));p.position.set(0,1.3,z);net.add(p);}
 const band=box(0.03,0.07,9.9,basic('#ffffff'));band.position.set(0,2.2,0);net.add(band);
 const band2=box(0.02,0.05,9.9,basic('#ffffff'));band2.position.set(0,1.27,0);net.add(band2);
 const pts=[];for(let z=-4.95;z<=4.95;z+=0.22)pts.push(0,1.27,z,0,2.2,z);for(let y=1.27;y<=2.2;y+=0.155)pts.push(0,y,-4.95,0,y,4.95);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
 net.add(new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:C.net,transparent:true,opacity:.55})));
 for(const z of [-4.5,4.5])for(let i=0;i<8;i++){const a=cyl(0.012,0.012,0.1,basic(i%2?'#ffffff':'#E4473B'),6);a.position.set(0,2.29+i*0.1,z);net.add(a);}}

/* ---------- Números de zona y nombre de cada campo ---------- */
for(const [n,x,z] of [[1,-7.5,3],[6,-7.5,0],[5,-7.5,-3],[4,-1.5,-3],[3,-1.5,0],[2,-1.5,3]]){
  scene.add(floorText(String(n),x,z,1.3,1.3,200,.42));scene.add(floorText(String(n),-x,-z,1.3,1.3,200,.42));}
scene.add(floorText('COURT A',-5,6.3,3.2,0.8,90,.85,512,128));
scene.add(floorText('COURT B',5,-6.3,3.2,0.8,90,.85,512,128));

/* ---------- Figuras (la figura, sus posturas y los pasos están en lib/vb-motion.js) ---------- */
const actors={};
function addActor(id,jersey,opts){const f=VBM.figure(jersey,opts);scene.add(f.root);scene.add(f.shadow);actors[id]=f;}

/* ---------- Balones ---------- */
const ballTex=(function(){const c=document.createElement('canvas');c.width=256;c.height=128;const g=c.getContext('2d');
  ['#F5C33B','#2F6FD6','#ffffff','#F5C33B','#2F6FD6','#ffffff'].forEach((col,i)=>{g.fillStyle=col;g.fillRect(0,i*128/6,256,128/6+1);});
  return new THREE.CanvasTexture(c);})();
function newBallMesh(){const m=new THREE.Mesh(new THREE.SphereGeometry(BR,24,16),new THREE.MeshStandardMaterial({map:ballTex,roughness:.6}));scene.add(m);
  const sh=new THREE.Mesh(new THREE.CircleGeometry(0.13,20),basic('#0b1a2a',0.25));sh.rotation.x=-Math.PI/2;sh.position.y=0.007;scene.add(sh);return {mesh:m,shadow:sh};}
const balls=[];   // balls[0] es el principal (con estela); los demás, extras
const TRAIL_N=40;
const trailGeo=new THREE.BufferGeometry();trailGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(TRAIL_N*3),3));
const trail=new THREE.Line(trailGeo,new THREE.LineBasicMaterial({color:'#ffffff',transparent:true,opacity:.95}));scene.add(trail);
const aheadGeo=new THREE.BufferGeometry();aheadGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(TRAIL_N*3),3));
const ahead=new THREE.Line(aheadGeo,new THREE.LineDashedMaterial({color:'#ffffff',dashSize:.18,gapSize:.14,transparent:true,opacity:.6}));scene.add(ahead);
const ring=new THREE.Mesh(new THREE.RingGeometry(0.42,0.56,40),basic('#ffffff',0.9));
ring.rotation.x=-Math.PI/2;ring.position.y=0.012;scene.add(ring);

/* ---------- El episodio que se ve ---------- */
const EMPTY={tracks:{},chans:[],events:[],caps:[],total:1,kind:'idle',label:''};
let EPI=EMPTY;
function arc(g,u){return{x:g.p0.x+(g.p1.x-g.p0.x)*u,y:g.p0.y+(g.p1.y-g.p0.y)*u+4*g.h*u*(1-u),z:g.p0.z+(g.p1.z-g.p0.z)*u};}
// dónde está un balón en t: dentro de un vuelo, en las manos de alguien o donde acabó el último vuelo
function ballAt(segs,t){
  if(!segs||!segs.length||t<segs[0].t0)return null;
  for(const g of segs)if(t>=g.t0&&t<=g.t1){const u=(t-g.t0)/Math.max(1e-6,g.t1-g.t0);
    if(g.held){const p=VBM.heldPoint(actors,g);return {p:p||g.p0,seg:null};}return {p:arc(g,u),seg:g,u};}
  let last=null;for(const g of segs)if(g.t1<=t&&(!last||g.t1>last.t1))last=g;
  return {p:last?last.p1:segs[0].p0,seg:null};
}

/* ---------- Actualizar escena ---------- */
const spinAx=new THREE.Vector3();
function update(t,dt,snap){
  const c0=EPI.chans[0],b=ballAt(c0,t)||(c0&&c0.length?{p:c0[0].p0,seg:null}:{p:PARK0,seg:null});   // antes de su primer vuelo, donde empieza
  VBM.update(actors,t,dt,snap,b.p.z<50?b.p:null);
  balls.forEach((x,i)=>{const q=i===0?b:ballAt(EPI.chans[i],t),on=!!q&&q.p.z<50;x.mesh.visible=x.shadow.visible=on;if(!on)return;
    x.mesh.position.set(q.p.x,q.p.y,q.p.z);x.shadow.position.set(q.p.x,0.007,q.p.z);
    const hs=Math.max(0.35,1-q.p.y*0.18);x.shadow.scale.setScalar(hs);x.shadow.material.opacity=0.25*hs;});
  // efecto en el balón principal: liftado en los golpes fuertes, un poco de retroceso en pases y colocaciones
  if(b.seg&&!reduceMotion&&dt>0){const g=b.seg,sx=g.p1.x-g.p0.x,sz=g.p1.z-g.p0.z,sl=Math.hypot(sx,sz);
    if(sl>0.05){const v=sl/(g.t1-g.t0);spinAx.set(sz/sl,0,-sx/sl);balls[0].mesh.rotateOnWorldAxis(spinAx,dt*(v>8?16:-4));}}
  // estela del vuelo actual (hecho) y lo que le falta (discontinuo)
  if(b.seg){const tp=trailGeo.attributes.position.array,ap=aheadGeo.attributes.position.array;
    for(let i=0;i<TRAIL_N;i++){const p=arc(b.seg,b.u*i/(TRAIL_N-1));tp[i*3]=p.x;tp[i*3+1]=p.y;tp[i*3+2]=p.z;
      const q=arc(b.seg,b.u+(1-b.u)*i/(TRAIL_N-1));ap[i*3]=q.x;ap[i*3+1]=q.y;ap[i*3+2]=q.z;}
    trailGeo.attributes.position.needsUpdate=true;aheadGeo.attributes.position.needsUpdate=true;
    trailGeo.computeBoundingSphere();aheadGeo.computeBoundingSphere();ahead.computeLineDistances();
    trail.visible=ahead.visible=true;}
  else trail.visible=ahead.visible=false;
  // anillo bajo la jugadora que actúa
  let ev=null;for(const e of EPI.events){if(e.t<=t+0.2&&t-e.t<1.0&&e.actor&&!e.silent)ev=e;}
  const a=ev&&VBM.pos(actors,ev.actor,t);
  if(a){ring.visible=true;ring.position.set(a.x,0.012,a.z);ring.material.color.set(ev.kind==='set'?'#FFE0D6':'#ffffff');
    ring.material.opacity=0.9*Math.max(0,1-Math.max(0,t-ev.t)/1.0);}
  else ring.visible=false;
  afterUpdate(t);   // visor: nombres, marcador, efectos del drill y fundido entre episodios
}

/* ---------- Cámaras ---------- */
const CAMS={iso:{p:[-18,21,26]},lat:{p:[0,10,40]},top:{p:[0,45,0.02]},back:{p:[-40,11,0]}};
// pantalla en vertical (iPhone): la pista se gira para que el lado largo vaya de arriba abajo y se ve más grande
const CAMS_V={iso:{p:[-28,26,-6]},lat:{p:[-40,10,0.02]},top:{p:[-0.02,45,0]},back:{p:[-40,11,0]}};
let camTween=null,camName='iso',vertical=false;
const VFIT=9.5;   // medio ancho (m) que tiene que caber en vertical
const camPos=name=>new THREE.Vector3(...(vertical?CAMS_V:CAMS)[name].p);
function setCam(name,instant){
  camName=name;const to=camPos(name);
  document.querySelectorAll('[data-cam]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.cam===name));
  if(instant||reduceMotion){cam.position.copy(to);cam.zoom=1;controls.target.set(0,0.6,0);cam.updateProjectionMatrix();return;}
  camTween={from:cam.position.clone(),to,z0:cam.zoom,t0:controls.target.clone(),k:0};
}
function resize(){
  const w=stage.clientWidth,h=stage.clientHeight;if(w<1||h<1)return;   // cuadro oculto: se recalcula cuando se vea
  renderer.setPixelRatio(dprFor(w,h));renderer.setSize(w,h,false);
  const a=w/h,v=a<0.8;
  // en vertical basta con que quepa el ancho de la pista girada (unos 19 m), no el largo (unos 30 m)
  const halfH=v?Math.max(8,VFIT/a):Math.max(8,15/a);
  cam.left=-halfH*a;cam.right=halfH*a;cam.top=halfH;cam.bottom=-halfH;cam.updateProjectionMatrix();
  if(v!==vertical){vertical=v;setCam(camName,true);}   // al girar el móvil, la misma cámara en la otra orientación
}
new ResizeObserver(resize).observe(stage);
document.querySelectorAll('[data-cam]').forEach(b=>b.onclick=()=>setCam(b.dataset.cam));

/* ---------- Reproducción ---------- */
let t=0,playing=!reduceMotion,speed=1,lastNow=performance.now(),lastCap=-2;
function setPlaying(p){playing=p;$('play').setAttribute('aria-label',p?'Pause':'Play');
  $('playIcon').innerHTML=p?'<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>':'<path d="M7 4v16l13-8z"/>';wake();}
function seek(nt){t=Math.max(0,Math.min(EPI.total,nt));update(t,0,true);wake();}
$('play').onclick=()=>setPlaying(!playing);
document.addEventListener('keydown',e=>{if(e.target.tagName==='INPUT')return;
  if(e.code==='Space'){e.preventDefault();$('play').click();}else if(e.code==='KeyN'){e.preventDefault();$('next').click();}});
// rótulo: el último momento del episodio que ya ha pasado
function updateCaption(){
  let idx=-1;EPI.caps.forEach((e,i)=>{if(e.t<=t+0.001)idx=i;});
  if(idx===lastCap)return;lastCap=idx;
  const e=idx<0?null:EPI.caps[idx];
  $('capMain').textContent=e?e.main:'Starting positions';$('capSub').textContent=e?(e.sub||''):INIT_SUB;
}

/* El bucle solo trabaja cuando hace falta: se para mientras la animación no se ve o la pestaña está oculta,
   y en pausa solo dibuja si se está tocando algo (cámara, botones, tamaño de la ventana). */
let running=false,onScreen=true,wakeUntil=0,ready=false;
const wake=()=>{wakeUntil=performance.now()+1200;resume();};
function resume(){if(!ready||running||!onScreen||document.hidden)return;running=true;requestAnimationFrame(n=>{lastNow=n;loop(n);});}
['pointerdown','pointermove','wheel','keydown','input','click','touchstart','resize'].forEach(e=>addEventListener(e,()=>{wakeUntil=performance.now()+1200;resume();},{passive:true}));
document.addEventListener('visibilitychange',resume);
if('IntersectionObserver' in window)new IntersectionObserver(en=>{onScreen=en[en.length-1].isIntersecting;resume();}).observe(document.documentElement);
function loop(now){
  if(!onScreen||document.hidden){running=false;return;}
  const dt=Math.min(0.05,(now-lastNow)/1000);lastNow=now;
  if(!playing&&!camTween&&!BLEND&&now>wakeUntil){requestAnimationFrame(loop);return;}
  // el agua se ve a cámara rápida (EPI.rate); al acabar un episodio empieza el siguiente
  if(playing){t+=dt*speed*(EPI.rate||1);if(t>EPI.total)nextEpisode();}
  if(camTween){camTween.k=Math.min(1,camTween.k+dt/0.75);const u=ease(camTween.k);
    cam.position.lerpVectors(camTween.from,camTween.to,u);cam.zoom=camTween.z0+(1-camTween.z0)*u;
    controls.target.lerpVectors(camTween.t0,new THREE.Vector3(0,0.6,0),u);cam.updateProjectionMatrix();if(camTween.k>=1)camTween=null;}
  update(t,dt,false);
  controls.update();
  updateCaption();
  renderer.render(scene,cam);
  requestAnimationFrame(loop);
}
// acceso desde la consola y las pruebas automáticas
VBM.hooks={seek:x=>seek(x),setCam:(n,i)=>setCam(n,i),pause:()=>setPlaying(false),render:()=>{controls.update();renderer.render(scene,cam);},
  get t(){return t;},get tracks(){return EPI.tracks;},get ballSegs(){return EPI.chans[0]||[];},get events(){return EPI.events;},get total(){return EPI.total;},actors,cam,controls};

/* ===== poses-extra.js ===== */
/* ---------- Posturas que el motor común aún no tiene (solo para este simulador) ----------
   Se añaden a VBM.POSES con el mismo formato que las de vb-motion.js: cuerpo (c flexión, lean inclinación, st apertura,
   stag pie adelantado, heel talones, lk mirada) y brazos (f flexión de hombro, a apertura, t rotación, e codo, forma de la mano).
   Bloqueo, movilidad del calentamiento, silbato, lanzamientos y recepciones de ThrowRunBounceCatch y saltos con las manos
   en la cintura de JumpSync. */
(function(){
  const HP=VBM.lab.HP,base=VBM.POSES.stand;
  const arm=(f,a,e,h='relax',o={})=>Object.assign({f,a,e,c:HP[h][0],sp:HP[h][1],th:HP[h][2],w:0,t:0,wf:.12,pr:0},o);
  // P(cuerpo, brazos) o P(cuerpo, brazo izquierdo, brazo derecho)
  const P=(body,A,B)=>{const o=Object.assign({},base,{c:.1,lean:0,tw:0,hip:0,sb:0,st:.08,stag:0,heel:0,fw:0,lk:0},body);
    for(const [s,X] of [['l',A],['r',B||A]])for(const k in X)o[s+k]=X[k];return o;};
  const REL=arm(.12,.1,.3),HIPS=arm(0,.75,1.9,'relax',{t:-1.5});
  Object.assign(VBM.POSES,{
    // bloqueo
    blockLoad:P({c:.5,lean:.08,st:.24,heel:.15,lk:.35},arm(1.75,.18,1.35,'open',{wf:.25})),
    // posición de bloqueo junto a la red: rodillas flexionadas, manos a la altura de los hombros, palmas a la red
    blockReady:P({c:.3,lean:.04,st:.24,heel:.1,lk:.3},arm(1.5,.25,1.8,'open',{wf:.2})),
    block:    P({c:.06,lean:-.04,st:.2,heel:.35,lk:.4},arm(2.72,.14,.08,'open',{wf:.35})),
    // movilidad
    reach:    P({c:.06,lean:-.05,st:.16,heel:.2,lk:.5},arm(3.05,.3,.1,'open')),
    // silbato: la mano derecha a la boca
    whistle:  P({c:.08,lk:.05},REL,arm(1.3,.35,2.7,'relax')),
    // balón medicinal: empuje desde el pecho (push-press) y saque de banda a dos manos
    mpLoad:   P({c:.45,lean:.06,st:.22,heel:.05},arm(.35,.25,2.0,'open')),
    mpRelease:P({c:.02,lean:-.04,st:.2,heel:.45,lk:.45},arm(2.85,.15,.1,'open')),
    tiLoad:   P({c:.15,lean:-.18,st:.16,stag:.5,lk:.35},arm(3.0,.35,2.1,'open')),
    tiRelease:P({c:.12,lean:.28,st:.16,stag:.5,lk:.25},arm(2.1,.2,.3,'open')),
    // pelota de tenis a una mano
    // remate de pie (peppers): brazo armado con el codo alto, contacto con el brazo estirado delante del hombro y seguimiento
    sHitLoad: P({c:.22,lean:.02,tw:-.55,hip:-.25,st:.2,stag:-.3,lk:.3},arm(2.4,.2,.3,'open'),arm(3.0,.7,1.9,'open',{t:-.8,wf:-.4,pr:-1.0})),
    sHit:     P({c:.16,lean:.15,tw:.15,hip:.1,st:.2,stag:-.3,lk:.25},arm(1.2,.3,1.2,'open'),arm(3.0,.12,.05,'open',{t:0,wf:.1,pr:-1.35})),
    sFollow:  P({c:.2,lean:.32,tw:.45,hip:.25,st:.2,stag:-.3,lk:.2},arm(.5,.28,.9),arm(.8,-.3,.5,'open',{t:.3,wf:.3,pr:-.6})),
    t1Load:   P({c:.2,lean:-.06,st:.16,stag:.5,lk:.3},arm(1.2,.2,.4,'open'),arm(2.5,.9,1.9,'open',{t:-.6})),
    t1Release:P({c:.18,lean:.25,st:.16,stag:.5,lk:.2},arm(.5,.2,.6),arm(1.6,.2,.15,'open')),
    // bote contra el suelo a dos manos
    bnLoad:   P({c:.2,lean:-.05,st:.22,lk:.2},arm(2.9,.25,.6,'open')),
    bnRelease:P({c:.42,lean:.45,st:.22,lk:-.2},arm(.75,.2,.1,'open')),
    // atrapar: a media altura, bajo (balón que rueda) y a una mano
    catch:    P({c:.32,lean:.16,st:.24,lk:.1},arm(1.35,.25,.5,'open')),
    catchLow: P({c:.6,lean:.38,st:.28,lk:-.1},arm(.95,.25,.35,'open')),
    catch1:   P({c:.3,lean:.14,st:.22,lk:.1},arm(.4,.2,.5),arm(1.4,.25,.4,'open')),
    // llevar el balón: a dos manos en el pecho o la pelota en la mano derecha
    carry:    P({c:.1},arm(.45,.2,1.8,'open')),
    carry1:   P({c:.1},REL,arm(.35,.15,1.25,'relax')),
    // manos en la cintura: de pie, cayendo (amortigua) y en el aire
    hips:     P({c:.14,st:.14},HIPS),
    hipsLoad: P({c:.42,lean:.08,st:.14,heel:.08},HIPS),
    hipsAir:  P({c:.06,st:.14,heel:.45,lk:.05},HIPS),
    // movilidad en ronda (del suelo a de pie): sentada 90/90, cuadrupedia (gato-camello, rotación torácica), de rodillas,
    // sentadilla profunda, world's greatest stretch, balanceos de pierna, círculos de brazos, zancada con giro y skipping
    sit:      P({c:1.9,lean:-.15,st:.2},arm(-.35,.35,.15,'open')),
    quad:     P({c:.96,lean:1.45,st:.18,lk:.2},arm(1.5,.12,.05,'open')),
    cat:      P({c:.96,lean:1.3,st:.18,lk:-.5},arm(1.5,.12,.05,'open')),
    cow:      P({c:.96,lean:1.6,st:.18,lk:.6},arm(1.5,.12,.05,'open')),
    quadRotL: P({c:.96,lean:1.45,st:.18,tw:-.8,lk:.4},arm(1.5,1.5,.1,'open'),arm(1.5,.12,.05,'open')),
    quadRotR: P({c:.96,lean:1.45,st:.18,tw:.8,lk:.4},arm(1.5,.12,.05,'open'),arm(1.5,1.5,.1,'open')),
    deepSquat:P({c:1.1,lean:.38,st:.34,lk:.15},arm(1.15,.05,2.0,'open',{t:-.3})),
    swing:    P({c:.08,st:.1},arm(.25,.85,.2,'open')),
    armsFwd:  P({c:.1},arm(1.57,.2,.05,'open')),
    armsBack: P({c:.1},arm(-.55,.25,.05,'open')),
    lungeTwR: P({c:.75,lean:.05,st:.12,tw:.65,lk:.1},arm(1.4,.1,1.6,'open')),
    lungeTwL: P({c:.75,lean:.05,st:.12,tw:-.65,lk:.1},arm(1.4,.1,1.6,'open')),
    skipL:    P({c:.18,lean:.05,st:.12,heel:.3},arm(-.3,.15,1.4),arm(.7,.15,1.6)),
    skipR:    P({c:.18,lean:.05,st:.12,heel:.3},arm(.7,.15,1.6),arm(-.3,.15,1.4))
  });
})();

/* ===== sim-warmups.js ===== */
/* ---------- Calentamientos: Whistle chase jog, ThrowRunBounceCatch y JumpSync ----------
   Simuladores con el mismo formato que los demás (claves de cada jugadora, canales de balón y rótulos).
   Usan tres campos nuevos de las claves del motor: timed (el tramo respeta los tiempos de sus claves),
   hop (segundos en el aire de un salto que cae en esa clave) y lift ('L' o 'R': ese pie recogido, trabajo a un pie).
   Aquí están también Mobility (movilidad en ronda, del suelo a de pie) y el Cool-down. */

/* ondas del silbato junto a la cabeza del entrenador: tres arcos que se abren y se apagan en 0,75 s */
function WhistleFx(ctx){
  const arcs=[],V=new THREE.Vector3(),F=new THREE.Vector3();
  for(let i=0;i<3;i++){const m=new THREE.Mesh(new THREE.RingGeometry(0.1+i*0.08,0.125+i*0.08,18,1,-0.75,1.5),
    new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide}));m.renderOrder=6;ctx.prop(m);arcs.push(m);}
  return {
    frame(t,times){let k=null;for(const w of times)if(t>=w&&t<w+0.75)k=t-w;const f=actors.C;
      if(k==null||!f){for(const m of arcs)m.visible=false;return;}
      f.headG.getWorldPosition(V);F.set(0,0,1).applyQuaternion(f.headG.getWorldQuaternion(new THREE.Quaternion()));
      V.addScaledVector(F,0.16);V.y+=0.02;const u=k/0.75;
      arcs.forEach((m,i)=>{m.visible=true;m.position.copy(V);m.quaternion.copy(cam.quaternion);m.scale.setScalar(1+u*1.4);
        m.material.opacity=Math.max(0,0.9*(1-u))*(1-i*0.2);});}
  };
}

/* ================= 1. Whistle chase jog ================= */
// fila de 12 trotando por el suelo azul; con cada silbato la primera acelera por fuera hasta la cola y se coloca la última
function SimWhistleJog(b,ctx){
  const C4=[{x:-10.4,z:-6.2},{x:10.4,z:-6.2},{x:10.4,z:5.95},{x:-10.4,z:5.95}];
  const SEG=C4.map((a,i)=>[a,C4[(i+1)%4]]),LEN=SEG.map(([a,c])=>d2(a,c)),PER=LEN.reduce((a,c)=>a+c,0);
  // punto de la vuelta a la distancia s; off: metros hacia fuera de la pista (carril de adelantamiento)
  // normal hacia fuera de cada lado; cerca de una esquina se mezcla con la del lado vecino (el carril exterior dobla redondeado)
  const NRM=SEG.map(([a,c],i)=>({x:(c.z-a.z)/LEN[i],z:-(c.x-a.x)/LEN[i]}));
  const at=(s,off=0)=>{s=((s%PER)+PER)%PER;for(let i=0;i<4;i++){if(s<=LEN[i]+1e-6||i===3){const [a,c]=SEG[i],L=LEN[i],u=Math.min(1,s/L),dx=(c.x-a.x)/L,dz=(c.z-a.z)/L;
    let nx=NRM[i].x,nz=NRM[i].z;const e=L-s,R0=1.2;
    if(e<R0){const w=0.5*(1-e/R0),q=NRM[(i+1)%4];nx+=(q.x-nx)*w;nz+=(q.z-nz)*w;}
    else if(s<R0){const w=0.5*(1-s/R0),q=NRM[(i+3)%4];nx+=(q.x-nx)*w;nz+=(q.z-nz)*w;}
    const nl=Math.hypot(nx,nz)||1;
    return {x:a.x+(c.x-a.x)*u+nx/nl*off,z:a.z+(c.z-a.z)*u+nz/nl*off,f:Math.atan2(dx,dz)};}s-=LEN[i];}};
  // fila más junta (3,7 m entre jugadoras) a trote suave (1,6 m/s): la que sprinta llega a la cola en unos 6 s
  const VJ=1.6,VS=6.8,GAP=3.7,ACC=3.8,DEC=4.0,OFF=0.8,COACH={x:-1.6,z:0};
  const fx=WhistleFx(ctx);let WT=[];
  let order=IDS.slice(),base=4,first=true;
  function simulate(){
    const R=Rec(),n=order.length,epochs=[{t0:-1,order:order.slice(),base}],sprints=[];WT=[];
    let t=first?1.6:0.6;first=false;
    for(let w=0;w<3;w++){
      const ep=epochs[epochs.length-1],id=ep.order[0];WT.push(t);
      R.ev(t,'coach','C',`Whistle: ${NAME(id)} sprints`,'Outside lane, all the way to the back of the line');
      // la que sale: acelera, corre por fuera y frena al llegar detrás de la última
      let s=ep.base+VJ*t,v=VJ,tt=t+0.25,off=0;const smp=[[t,s,0]];s+=VJ*0.25;smp.push([tt,s,0]);
      const goal=x=>ep.base+VJ*x-(n-1)*GAP+PER-GAP;
      for(let i=0;i<4000;i++){
        const rem=goal(tt)-s,brake=(v-VJ)*(v-VJ)/(2*DEC);
        if(rem<=0.35&&v<=VJ+0.1){tt+=0.3;s=goal(tt);break;}   // ya está detrás de la última: se pone a su ritmo
        // en las esquinas afloja un poco (curva cerrada)
        const sl=((s%PER)+PER)%PER;let acc=0,near=99;for(let i=0;i<4;i++){acc+=LEN[i];near=Math.min(near,Math.abs(sl-acc),Math.abs(sl-acc+PER));}
        const vmax=near<1.6?5.4:VS;
        v=rem<=brake+0.05?Math.max(VJ,v-DEC*0.05):v>vmax?Math.max(vmax,v-DEC*0.05):Math.min(vmax,v+ACC*0.05);
        // por el carril exterior la esquina es más larga: la distancia de la vuelta avanza menos para la misma velocidad
        const str=near<1.2?1+off*(Math.PI/2)/2.4:1;s+=v*0.05/str;tt+=0.05;off=Math.min(OFF,off+0.05*0.9);if(rem<3)off=Math.min(off,OFF*Math.max(0,rem-0.4)/2.6);
        if(i%5===4)smp.push([tt,s,off]);
      }
      smp.push([tt,s,0]);sprints.push({id,t0:t,t1:tt,smp});
      R.ev(tt,'coach',id,`${NAME(id)} reaches the back`,'Back to jogging pace');
      // la fila sube un puesto
      epochs.push({t0:tt,order:[...ep.order.slice(1),id],base:ep.base-GAP});
      t=tt+0.4;
    }
    const T=t+1.6;
    const sAt=(id,x)=>{for(const sp of sprints)if(sp.id===id&&x>=sp.t0&&x<=sp.t1){const m=sp.smp;let i=0;while(i<m.length-2&&m[i+1][0]<x)i++;
        const a=m[i],c=m[i+1],u=c[0]>a[0]?clamp((x-a[0])/(c[0]-a[0])):0;return [a[1]+(c[1]-a[1])*u,a[2]+(c[2]-a[2])*u];}
      let ep=epochs[0];for(const e of epochs)if(e.t0<=x)ep=e;return [ep.base+VJ*x-ep.order.indexOf(id)*GAP,0];};
    for(const id of IDS){
      const ts=new Set();for(let x=0;x<=T+1e-6;x+=0.25)ts.add(+x.toFixed(3));for(const sp of sprints)if(sp.id===id)sp.smp.forEach(q=>ts.add(+q[0].toFixed(3)));
      // en las rectas a ritmo constante sobran claves: se quita cada punto que está (a 1 cm) en la línea entre sus vecinos
      const pts=[...ts].sort((a,c)=>a-c).map(x=>{const [s,o]=sAt(id,x),p=at(s,o);return {t:x,...p};}),keep=[pts[0]];
      for(let i=1;i<pts.length-1;i++){const a=keep[keep.length-1],c=pts[i+1];
        let ok=true;for(let j=pts.indexOf(a)+1;j<=i&&ok;j++){const q=pts[j],u=(q.t-a.t)/(c.t-a.t);ok=Math.hypot(a.x+(c.x-a.x)*u-q.x,a.z+(c.z-a.z)*u-q.z)<0.01;}
        if(!ok||c.t-a.t>1.0)keep.push(pts[i]);}   // y al menos una clave por segundo
      keep.push(pts[pts.length-1]);
      keep.forEach((p,i)=>R.key(id,p.t,'jog',p,{walk:i>0,face:p.f,timed:true}));
    }
    // el entrenador junto a la red, mirando a la que sale y silbando
    let cf=Math.PI/2;R.key('C',0,'stand',COACH,{face:cf});
    for(const w of WT){const sp=sprints.find(q=>q.t0===w),p=at(sp.smp[0][1]);cf=Math.atan2(p.x-COACH.x,p.z-COACH.z);
      R.key('C',w-0.35,'stand',COACH,{face:cf});R.key('C',w-0.08,'whistle',COACH,{face:cf});R.key('C',w+0.5,'whistle',COACH,{face:cf});R.key('C',w+0.85,'stand',COACH,{face:cf});}
    R.key('C',T,'stand',COACH,{face:cf});
    // la siguiente tanda sigue donde acaba esta
    const last=epochs[epochs.length-1];order=last.order;base=last.base+VJ*T;
    return R.result(T,{WT});
  }
  // c: los silbatos del rally que se está viendo (el siguiente puede estar ya calculado)
  // c: los silbatos del rally que se está viendo (el siguiente puede estar ya calculado)
  return {simulate,roles:{},frame:(t,c)=>fx.frame(t,c?c.WT:[])};
}

/* ================= 2. ThrowRunBounceCatch ================= */
// lanza por encima de la red, corre por debajo y atrapa al otro lado después de un bote
function SimThrowCatch(b){
  const V=b.variant||'mpp',lv=LVL.ideal;
  const CFG={
    mpp:   {ball:'med',   n:4, load:'mpLoad', rel:'mpRelease',loadT:.55,ry:2.35,T1:1.25,lx:2.6,T2:.38,bx:.6, roll:.45,catch:'catch', name:'push-press throw'},
    mti:   {ball:'med',   n:4, load:'tiLoad', rel:'tiRelease',loadT:.6, ry:2.3, T1:1.3, lx:2.8,T2:.38,bx:.6, roll:.45,catch:'catch', name:'throw-in'},
    tennis:{ball:'tennis',n:6, load:'t1Load', rel:'t1Release',loadT:.45,ry:2.1, T1:2.4, lx:2.0,T2:1.05,bx:1.5,roll:1.4,catch:'catch1',name:'one-hand throw',one:true,ok:.75},
    bounce:{ball:'vb',    n:12,load:'bnLoad', rel:'bnRelease',loadT:.45,ry:1.5, T1:1.3, lx:3.2,T2:.75,bx:1.6,roll:1.0,catch:'catch', name:'bounce throw',floor:true},
    vbti:  {ball:'vb',    n:12,load:'tiLoad', rel:'tiRelease',loadT:.6, ry:2.3, T1:1.9, lx:5.2,T2:.95,bx:2.2,roll:1.0,catch:'catch', name:'throw-in'}
  }[V];
  const EAST=Math.PI/2,WEST=-Math.PI/2,HT=CFG.one?'palmR':'two';
  // filas: puestos de cada una (k = 0 es la que lanza)
  const lane=(spot,face)=>({ids:[],spot,face});
  let lanes,waitL=null;
  if(V==='mpp'||V==='mti'){lanes=[lane(k=>({x:-3-1.1*k,z:-3}),EAST),lane(k=>({x:-3-1.1*k,z:3}),EAST)];}
  else if(V==='tennis'){lanes=[lane(k=>({x:-2.6-1.0*k,z:-3}),EAST),lane(k=>({x:-2.6-1.0*k,z:3}),EAST)];
    // parejas que esperan detrás de las filas, fuera de la pista
    waitL=[lane(k=>({x:-6.2-0.8*k,z:-5.4}),EAST),lane(k=>({x:-6.2-0.8*k,z:5.4}),EAST)];}
  else if(V==='bounce'){lanes=[lane(k=>({x:-6-0.9*k,z:3}),EAST),lane(k=>({x:6+0.9*k,z:-3}),WEST)];}
  else{lanes=[lane(k=>({x:-9.4-0.45*k,z:3+0.75*k}),EAST),lane(k=>({x:9.4+0.45*k,z:-3-0.75*k}),WEST)];}
  const pair={},own={};        // pareja (tenis) y balón de cada jugadora
  const hold={};               // balón → {id, desde}
  let ready=false,first=true;
  function setup(){
    if(V==='tennis'){lanes[0].ids=IDS.slice(0,3);waitL[0].ids=IDS.slice(3,6);lanes[1].ids=IDS.slice(6,9);waitL[1].ids=IDS.slice(9,12);
      for(let i=0;i<3;i++){pair[IDS[i]]=IDS[i+3];pair[IDS[i+3]]=IDS[i];pair[IDS[i+6]]=IDS[i+9];pair[IDS[i+9]]=IDS[i+6];}
      [...lanes[0].ids,...lanes[1].ids].forEach((id,c)=>own[id]=c);}
    else{lanes[0].ids=IDS.slice(0,6);lanes[1].ids=IDS.slice(6,12);
      if(CFG.ball==='med'){own[lanes[0].ids[0]]=0;own[lanes[0].ids[1]]=1;own[lanes[1].ids[0]]=2;own[lanes[1].ids[1]]=3;}
      else IDS.forEach((id,c)=>own[id]=c);}
    ready=true;
  }
  function simulate(){
    if(!ready)setup();
    const R=Rec();
    for(let c=0;c<CFG.n;c++)R.chs[c]=[];
    // todas en su puesto al empezar (la primera vez llegan desde el banco)
    const put=(L,face)=>L.ids.forEach((id,k)=>{const p=L.spot(k);R.P[id]={x:p.x,z:p.z,face,t:0};R.key(id,0,'ready',p,{face});});
    lanes.forEach(L=>put(L,L.face));if(waitL)waitL.forEach(L=>put(L,L.face));
    R.P.C={x:-1.2,z:-6.6,face:0,t:0};R.key('C',0,'stand',R.P.C,{face:0});
    for(const id in own){const c=own[id];hold[c]={id,t0:0};}
    // recv: cuándo tiene de verdad el balón en las manos cada una (no puede lanzarlo antes)
    const recv={};
    const take=(c,id,t)=>{const h=hold[c];if(h){R.chs[c].push({t0:h.t0,t1:t,p0:PARK0,p1:PARK0,h:0,held:{id:h.id,type:HT}});delete own[h.id];}hold[c]={id,t0:t};own[id]=c;recv[id]=t;};
    const free=(c,t)=>{const h=hold[c];if(h){R.chs[c].push({t0:h.t0,t1:t,p0:PARK0,p1:PARK0,h:0,held:{id:h.id,type:HT}});delete own[h.id];delete hold[c];}};
    // la fila avanza un puesto: un par de pasos rápidos (no una carrera con arranque y frenada)
    const step=(L,t)=>L.ids.forEach((id,k)=>{const d=d2(R.P[id],L.spot(k));R.go(id,Math.max(t,R.P[id].t),L.spot(k),lv,{face:L.face,T:d<1.6?Math.max(0.4,d/2.2):undefined});});
    const join=(L,id,t)=>{L.ids.push(id);return R.go(id,t,L.spot(L.ids.length-1),lv,{face:L.face});};
    // tiempo de carrera que da el motor (con margen) y lo que cuesta pasar agachada por debajo de la red
    const runT=(a,c)=>{const d=d2(a,c);return VBM.moveTime(d,'run')*1.15+(a.x*c.x<0?0.9:0)+0.1;};
    // un lanzamiento completo; devuelve cuándo ha atrapado
    function throwOne(id,t,dir){
      const F={x:R.P[id].x,z:R.P[id].z},z=F.z,c=own[id],face=dir>0?EAST:WEST;
      R.key(id,Math.max(t-0.3,R.P[id].t),'carry',F,{face});R.key(id,t,CFG.load,F,{face});const tr=t+CFG.loadT;R.key(id,tr,CFG.rel,F,{face});
      R.ev(t,'hit',id,`${NAME(id)}: ${CFG.name}`,'Runs under the net to catch it after a bounce');
      free(c,tr);
      // ejecución perfecta (el 75 % de las veces con la pelota de tenis): bastante alto para llegar y atraparla tras el bote;
      // si no, sale bajo y largo y la coge rodando
      let T1=CFG.T1,lx=CFG.lx,T2=CFG.T2,bx=CFG.bx;
      if(CFG.ok){
        if(Math.random()<CFG.ok){
          // la pelota de tenis bota hasta algo más de la mitad de la altura: el bote dura ~0,7 del vuelo y avanza con
          // ~3/4 de la velocidad horizontal; el vuelo justo para llegar a atraparla tras el bote
          for(let it=0;it<3;it++){const Cg={x:dir*(lx+bx)-dir*0.1,z};T1=Math.max(CFG.T1*0.7,(0.2+runT(F,Cg)+0.15+0.1)/1.7);
            T2=0.7*T1;bx=Math.abs(lx-F.x-0.4)/T1*0.75*T2;}
        }else{T1=T1-0.45;lx=lx+rnd(1.4,2.2);}
      }
      const P0={x:F.x+dir*0.4,y:CFG.ry,z};let tL=tr+T1,L={x:dir*lx,y:BR,z};
      if(CFG.floor){const FA={x:F.x+dir*3.8,y:BR,z};R.fly(c,tr,P0,tr+0.3,FA);R.chs[c][R.chs[c].length-1].h=0.02;R.fly(c,tr+0.3,FA,tr+0.3+T1,L);tL+=0.3;}
      else R.fly(c,tr,P0,tL,L);
      const L2={x:L.x+dir*bx,y:BR,z},tL2=tL+T2,tdep=tr+0.2;
      // ¿llega antes de que el balón vuelva a caer? si no, lo coge rodando
      let C,tc,pose=CFG.catch;
      const Cair={x:L2.x-dir*0.1,z},Ta=tdep+runT(F,Cair);
      if(Ta<=tL2-0.15){tc=tL2-0.15;
        // el bote se corta donde lo atrapa: mismo arco (misma gravedad) hasta ese punto
        const tau=tc-tL,u=tau/T2,y=BR+GRAV*T2/2*tau-GRAV*tau*tau/2,P={x:L.x+(L2.x-L.x)*u,y,z};
        R.chs[c].push({t0:tL,t1:tc,p0:L,p1:P,h:GRAV*tau*tau/8});C={x:P.x+dir*0.35,z};}
      else{R.fly(c,tL,L,tL2,L2);
        let tt=Ta,Pr=L2;for(let it=0;it<3;it++){const dt=Math.max(0,tt-tL2),v0=CFG.roll,dd=Math.min(v0*v0/1.6,v0*dt-0.4*dt*dt);
          Pr={x:L2.x+dir*Math.max(0,dd),y:BR,z};tt=tdep+runT(F,{x:Pr.x+dir*0.4,z})+0.05;}
        tc=Math.max(tt,tL2+0.1);R.rollTo(c,tL2,L2,tc,Pr);C={x:Pr.x+dir*0.4,z};pose='catchLow';}
      // corre recto por debajo de la red y se gira hacia el balón
      R.key(id,tdep,'ready',F,{face});const tArr=Math.min(tc-0.05,tdep+runT(F,C)-0.1);
      R.key(id,tArr,'ready',C,{walk:true,face:-face});R.key(id,tc,pose,C,{face:-face});R.key(id,tc+0.35,CFG.one?'carry1':'carry',C,{face:-face});
      R.P[id]={x:C.x,z:C.z,face:-face,t:tc+0.35};take(c,id,tc);
      R.ev(tc,'dig',id,`${NAME(id)} catches after the bounce`,
        CFG.ball==='med'?'Back to her line outside the court; hands the ball to the next one':V==='tennis'?'Throws it outside the court to her partner':'Joins the line on this side');
      return tc;
    }
    // flujo continuo: cada fila lanza en cuanto la primera tiene balón y la anterior ya ha pasado por debajo de la red
    const TEP=34,GAP=V==='tennis'?2.8:CFG.ball==='med'?3.5:1.9;let nextT=[first?2.4:0.6,first?3.4:1.5];first=false;
    for(let guard=0;guard<300;guard++){
      const li=nextT[0]<=nextT[1]?0:1,L=lanes[li],t0=nextT[li];if(t0>TEP)break;
      const id=L.ids[0];if(id==null)break;
      // sin balón no puede lanzar: espera a que se lo den
      if(own[id]==null){nextT[li]+=0.25;continue;}
      const t=Math.max(t0,R.P[id].t+0.25,(recv[id]||0)+0.35);L.ids.shift();step(L,t+0.5);
      const dir=L.face===EAST?1:-1,tc=throwOne(id,t,dir);
      nextT[li]=t+GAP;
      if(V==='bounce'||V==='vbti'){join(lanes[1-li],id,tc+0.4);}
      else if(CFG.ball==='med'){
        // vuelve a su fila por fuera de la pista (el camino más corto, por fuera del poste), da el balón a la primera de su
        // fila que no tenga y se pone la última: así cada fila tiene siempre sus 2 balones medicinales
        const zs=L.spot(0).z>0?1:-1,C=R.P[id],out={x:C.x,z:zs*5.9},past={x:-0.9,z:zs*5.9};
        const tr=R.walk(id,tc+0.3,[{x:C.x,z:C.z},out,past],3.6,{face:WEST});
        // a quién se lo da: la primera de la fila sin balón cuando llega
        let rc=null;for(const q of L.ids)if(own[q]==null){rc=q;break;}
        if(rc){const k=L.ids.indexOf(rc),hp={x:L.spot(k).x,z:zs*3.75};const th=R.walk(id,tr,[past,hp],3.4,{face:WEST});
          R.key(id,th+0.1,'carry',hp,{face:Math.atan2(L.spot(k).x-hp.x,L.spot(k).z-hp.z)});take(own[id],rc,th+0.3);R.P[id]={...hp,face:WEST,t:th+0.4};
          // la que lo recibe, si ya es la primera, puede lanzar en cuanto lo tiene
          if(k===0)nextT[li]=Math.max(nextT[li],th+0.6);}
        else R.P[id]={...past,face:WEST,t:tr};
        join(L,id,R.P[id].t+0.05);}
      else{ // tenis: se la lanza por fuera de la pista a su pareja, que entra en la fila; ella vuelve a esperar detrás
        const W=waitL[li],mate=pair[id],S={x:dir*3.2,z:(L.spot(0).z>0?1:-1)*6.4},ts=R.go(id,tc+0.35,S,lv,{face:Math.atan2(R.P[mate].x-S.x,R.P[mate].z-S.z)});
        const mp=R.P[mate],fc=Math.atan2(mp.x-S.x,mp.z-S.z);R.key(id,ts+0.1,'t1Load',S,{face:fc});R.key(id,ts+0.45,'t1Release',S,{face:fc});
        const c=own[id];free(c,ts+0.45);const tm=ts+0.45+1.55;
        R.fly(c,ts+0.45,{x:S.x,y:2.1,z:S.z},tm,{x:mp.x+0.3,y:1.4,z:mp.z});
        R.key(mate,Math.max(R.P[mate].t,tm-0.5),'ready',mp,{face:Math.atan2(S.x-mp.x,S.z-mp.z)});R.key(mate,tm,'catch1',mp,{face:Math.atan2(S.x-mp.x,S.z-mp.z)});
        take(c,mate,tm);R.P[mate].t=tm+0.2;W.ids.splice(W.ids.indexOf(mate),1);join(L,mate,tm+0.3);
        W.ids.push(id);R.go(id,ts+0.8,W.spot(W.ids.length-1),lv,{face:EAST});step(W,tm+0.4);}
    }
    let T=6;for(const id in R.P)T=Math.max(T,R.P[id].t+0.6);
    for(const c in hold){const h=hold[c];R.chs[c].push({t0:h.t0,t1:T,p0:PARK0,p1:PARK0,h:0,held:{id:h.id,type:HT}});hold[c]={id:h.id,t0:0};}
    // quien tiene un balón lo lleva en las manos mientras espera o camina
    const held={};for(let c=0;c<CFG.n;c++)for(const s of R.chs[c])if(s.held)(held[s.held.id]||(held[s.held.id]=[])).push([s.t0,s.t1]);
    for(const id in R.tracks){const iv=held[id]||[];for(const k of R.tracks[id])if((k.pose==='ready'||k.pose==='stand')&&iv.some(([a,c])=>k.t>=a-1e-3&&k.t<=c+1e-3))k.pose=CFG.one?'carry1':'carry';}
    for(const id of IDS)if(!R.tracks[id])R.key(id,0,'ready',R.P[id]||{x:-10,z:0},{face:EAST});
    R.key('C',T,'stand',R.P.C,{face:0});
    return R.result(T);
  }
  const variants=[['mpp','Med ball · push-press'],['mti','Med ball · throw-in'],['tennis','Tennis ball'],['bounce','Floor bounce'],['vbti','Volleyball · throw-in']];
  return {simulate,roles:{},variants,skins:Array.from({length:CFG.n},()=>CFG.ball==='vb'?null:CFG.ball)};
}

/* ================= 3. JumpSync ================= */
// multisaltos coordinados sobre la línea de 3 m, al ritmo (120 BPM): 8 tiempos de entrada y 16 por variación
function SimJumpSync(b,ctx){
  const fx=WhistleFx(ctx),BEAT=0.5,AIR=0.26,COACH={x:0,z:6.2},T0=0.8,INTRO=8,NB=16;
  const VARS=[
    {name:'Lateral jumps over the line',sub:'Two feet, hands on hips',dir:'coach',pat:'lat'},
    {name:'Forward and back',sub:'Quarter turn: facing the net',dir:'net',pat:'fb'},
    {name:'Lateral jumps on one foot',sub:'8 on the right foot, then 8 on the left',dir:'coach',pat:'lat',one:true},
    {name:'Forward and back on one foot',sub:'8 on the right foot, then 8 on the left',dir:'net',pat:'fb',one:true},
    {name:'Right · middle · left · middle',sub:'Right foot, two feet, left foot, two feet',dir:'coach',pat:'rml'}];
  const spots=IDS.map((id,i)=>({id,x0:i<6?-3:3,z:-3.75+1.5*(i%6)}));
  let WT=[],BEATS=[];
  function simulate(){
    const R=Rec();WT=[];BEATS=[];
    const nb=INTRO+VARS.length*NB;for(let i=0;i<nb;i++)BEATS.push({t:T0+i*BEAT,i,intro:i<INTRO});
    R.ev(0.2,'coach','C','JumpSync · count-in','Hands on hips, feel the beat');
    VARS.forEach((v,j)=>{const tv=T0+(INTRO+j*NB)*BEAT;WT.push(tv-0.45);R.ev(tv-0.45,'coach','C',v.name,v.sub);});
    for(const s of spots){
      const fwd=s.x0<0?1:-1,netF=s.x0<0?Math.PI/2:-Math.PI/2;
      // dónde cae en el tiempo j de la variación v (pie recogido si es a un pie)
      const land=(v,j)=>{const V=VARS[v];let x=s.x0,lift=null;
        if(V.pat==='lat')x=s.x0+(j%2===0?0.3:-0.3);
        else if(V.pat==='fb')x=s.x0+fwd*(j%2===0?0.3:-0.3);
        else{const q=j%4;x=s.x0+(q===0?-0.32:q===2?0.32:0);lift=q===0?'L':q===2?'R':null;}
        if(V.one)lift=j<8?'L':'R';
        return {p:{x,z:s.z},face:V.dir==='net'?netF:0,lift};};
      // cuenta de entrada: de pie con las manos en la cintura, marcando el ritmo con las rodillas
      R.key(s.id,0,'hips',{x:s.x0,z:s.z},{face:0});
      for(let i=0;i<INTRO;i++){const tb=T0+i*BEAT;R.key(s.id,tb,'hipsLoad',{x:s.x0,z:s.z},{face:0});R.key(s.id,tb+0.22,'hips',{x:s.x0,z:s.z},{face:0});}
      let prev={p:{x:s.x0,z:s.z},face:0,lift:null};
      for(let v=0;v<VARS.length;v++)for(let j=0;j<NB;j++){
        const tb=T0+(INTRO+v*NB+j)*BEAT,L=land(v,j);
        // despega en la posición anterior, pasa por encima de la línea y cae en la nueva
        R.key(s.id,tb-AIR,'hipsLoad',prev.p,{face:prev.face,lift:prev.lift,timed:true});
        R.key(s.id,tb-AIR/2,'hipsAir',{x:(prev.p.x+L.p.x)/2,z:s.z},{face:L.face,lift:L.lift,timed:true});
        R.key(s.id,tb,'hipsLoad',L.p,{face:L.face,lift:L.lift,hop:AIR,timed:true});
        R.key(s.id,tb+0.12,'hips',L.p,{face:L.face,lift:L.lift,timed:true});
        prev=L;}
      const te=T0+nb*BEAT;R.key(s.id,te+0.4,'hips',prev.p,{face:prev.face});
    }
    // el entrenador en la banda, a la altura de la red, de cara a las jugadoras; silba cada cambio
    const cf=Math.PI;R.key('C',0,'stand',COACH,{face:cf});
    for(const w of WT){R.key('C',w-0.3,'stand',COACH,{face:cf});R.key('C',w-0.05,'whistle',COACH,{face:cf});R.key('C',w+0.5,'whistle',COACH,{face:cf});R.key('C',w+0.8,'stand',COACH,{face:cf});}
    const T=T0+nb*BEAT+0.8;R.key('C',T,'stand',COACH,{face:cf});
    return R.result(T,{WT,BEATS});
  }
  return {simulate,roles:{},sound:true,frame:(t,c)=>{fx.frame(t,c?c.WT:[]);MUSIC.frame(t,c?c.BEATS:[]);},cleanup:()=>MUSIC.stop()};
}

/* ---------- Música de JumpSync: ritmo original generado aquí (sin canciones con derechos) ----------
   8 tiempos de bombo y después la base: bombo en cada tiempo, charles a contratiempo, palmada en 2 y 4,
   bajo en la menor y un acorde corto cada 8 tiempos. Solo suena si se activa con el botón (lo exige el navegador). */
/* ================= 4. Mobility (5′) ================= */
// en ronda en el campo A con el entrenador en el centro: del suelo a de pie, estiramientos dinámicos para el voleibol
function SimMobility(b){
  const CEN={x:-4.5,z:0},RAD=3.3,FORM=i=>({x:CEN.x+RAD*Math.cos(i*Math.PI/6),z:CEN.z+RAD*Math.sin(i*Math.PI/6)});
  // pies colocados respecto a la cadera (f adelante, r derecha, y altura, p planta)
  const F={
    sitA:{L:{f:.42,r:-.05,y:.06},R:{f:-.05,r:.55,y:.06}},sitB:{L:{f:-.05,r:-.55,y:.06},R:{f:.42,r:.05,y:.06}},sitM:{L:{f:.4,r:-.3,y:0},R:{f:.4,r:.3,y:0}},
    quad:{L:{f:-.45,r:-.13,y:.07,p:1.45},R:{f:-.45,r:.13,y:.07,p:1.45}},
    swFL:{L:{f:.5,r:-.12,y:.42,p:-.3}},swBL:{L:{f:-.4,r:-.12,y:.28,p:.6}},swFR:{R:{f:.5,r:.12,y:.42,p:-.3}},swBR:{R:{f:-.4,r:.12,y:.28,p:.6}},
    swIL:{L:{f:.1,r:.25,y:.22}},swOL:{L:{f:.05,r:-.55,y:.35}},swIR:{R:{f:.1,r:-.25,y:.22}},swOR:{R:{f:.05,r:.55,y:.35}},
    lgR:{R:{f:.55,r:.12,y:0},L:{f:-.55,r:-.12,y:.03,p:.9}},lgL:{L:{f:.55,r:-.12,y:0},R:{f:-.55,r:.12,y:.03,p:.9}},
    skL:{L:{f:.22,r:-.1,y:.42,p:.3}},skR:{R:{f:.22,r:.1,y:.42,p:.3}}};
  // [tiempo, postura, pies]
  const S=[[0,'stand'],[1.2,'sit','sitA'],[2.6,'sit','sitA'],[3.4,'sit','sitM'],[4.2,'sit','sitB'],[5.6,'sit','sitB'],[6.4,'sit','sitM'],[7.2,'sit','sitA'],
    [8.6,'sit','sitA'],[9.4,'sit','sitM'],[10.2,'sit','sitB'],[11.4,'sit','sitB'],[12.6,'quad','quad'],
    [13.6,'cat','quad'],[14.8,'cow','quad'],[16.0,'cat','quad'],[17.2,'cow','quad'],[18.4,'cat','quad'],[19.4,'quad','quad'],
    [20.6,'quadRotL','quad'],[21.8,'quad','quad'],[23.0,'quadRotR','quad'],[24.2,'quad','quad'],[25.4,'quadRotL','quad'],[26.6,'quad','quad'],[27.8,'quadRotR','quad'],[29.0,'quad','quad'],
    // sin hip flexor ni world's greatest stretch (revisión de Nadir, 8-dic): de la cuadrupedia se pone de pie y a la sentadilla
    [30.4,'stand'],[31.4,'deepSquat'],[34.4,'deepSquat'],[35.6,'stand']];
  let tt=36.2;const add=(dt,pose,fp)=>{S.push([tt,pose,fp]);tt+=dt;};
  const tSw=tt;for(const [a,c] of [['swFL','swBL'],['swFR','swBR'],['swIL','swOL'],['swIR','swOR']]){for(let r=0;r<3;r++){add(0.6,'swing',a);add(0.6,'swing',c);}add(0.6,'stand');}
  const tAr=tt;for(const p of ['reach','armsFwd','stand','armsBack','reach','armsFwd','stand','armsBack','reach','armsBack','stand','armsFwd','reach','armsBack','stand','armsFwd'])add(0.7,p);
  const tLg=tt;for(let r=0;r<2;r++){add(1.2,'lungeTwR','lgR');add(1.2,'stand');add(1.2,'lungeTwL','lgL');add(1.2,'stand');}
  const skip=[];for(let r=0;r<16;r++){skip.push([tt,r%2?'skipR':'skipL',r%2?'skR':'skL']);tt+=0.36;}
  const total=tt+1.0;
  const EV=[[0.2,'Floor: 90/90 hip switches','Sit tall, knees to the floor on each side'],[12.6,'Hands and knees: happy cat, angry cat','Round the back, then open the chest'],
    [20.6,'Thoracic rotations','Reach the free hand to the ceiling'],[31.4,'Deep squat','Elbows push the knees out'],
    [tSw,'Leg swings','Front-back, then side to side'],[tAr,'Arm circles','Forward, then backward'],[tLg,'Lunges with a twist','Rotate over the front leg'],[skip[0][0],'Light skipping','Knee up, quick feet']];
  function simulate(){
    const R=Rec();
    const keys=(id,p,face)=>{for(const [t,pose,fp] of S)R.key(id,t,pose,p,{face,fp:fp?F[fp]:null});
      for(const [t,pose,fp] of skip)R.key(id,t,pose,p,{face,fp:F[fp],hop:0.18});
      R.key(id,total-0.4,'ready',p,{face});};
    IDS.forEach((id,i)=>{const g=FORM(i);keys(id,g,ang(g,CEN));});
    keys('C',CEN,Math.PI/2);
    for(const [t,m,sub] of EV)R.ev(t,'coach','C',m,sub);
    return R.result(total);
  }
  return {simulate,roles:{}};
}

/* ================= 5. Cool-down ================= */
// en círculo en el campo A, estirando, con el entrenador en el centro hablando con el equipo
function SimCooldown(b){
  function simulate(){
    const R=Rec(),CEN={x:-4.6,z:0};
    IDS.forEach((id,i)=>{const a=i/IDS.length*Math.PI*2,q={x:CEN.x+2.7*Math.cos(a),z:2.7*Math.sin(a)},f=ang(q,CEN);
      R.key(id,0,'ready',q,{face:f});R.key(id,8,'stand',q,{face:f});});
    R.key('C',0,'stand',CEN,{face:Math.PI/2});R.key('C',8,'stand',CEN,{face:Math.PI/2});
    R.ev(0.2,'coach','C','Cool-down: stretching and team talk',b.cues.join(' · '));
    return R.result(8);
  }
  return {simulate,roles:{}};
}

const MUSIC={ctx:null,on:false,last:-1,noise:null,
  toggle(){try{if(!this.ctx)this.ctx=new (window.AudioContext||window.webkitAudioContext)();}catch(e){return false;}
    this.on=!this.on;if(this.on&&this.ctx.state==='suspended')this.ctx.resume();this.last=-1;return this.on;},
  stop(){this.last=-1;},
  frame(t,beats){
    if(!this.on||!this.ctx||!playing)return;
    if(t<this.last-0.5)this.last=t-0.01;           // nueva tanda: vuelve a empezar
    const now=this.ctx.currentTime,hi=t+0.2;
    for(const b of beats){if(b.t<=this.last||b.t>hi)continue;this.play(b,now+Math.max(0,(b.t-t)/speed));}
    this.last=Math.max(this.last,hi);
  },
  env(g,at,a,d,v){g.gain.setValueAtTime(0.0001,at);g.gain.exponentialRampToValueAtTime(v,at+a);g.gain.exponentialRampToValueAtTime(0.0001,at+a+d);},
  kick(at){const c=this.ctx,o=c.createOscillator(),g=c.createGain();o.frequency.setValueAtTime(140,at);o.frequency.exponentialRampToValueAtTime(42,at+0.14);
    this.env(g,at,0.004,0.28,0.9);o.connect(g).connect(c.destination);o.start(at);o.stop(at+0.32);},
  hiss(at,dur,f,q,v,type='highpass'){const c=this.ctx;if(!this.noise){const n=c.createBuffer(1,c.sampleRate*0.5,c.sampleRate),d=n.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;this.noise=n;}
    const s=c.createBufferSource(),fl=c.createBiquadFilter(),g=c.createGain();s.buffer=this.noise;fl.type=type;fl.frequency.value=f;fl.Q.value=q;
    this.env(g,at,0.002,dur,v);s.connect(fl).connect(g).connect(c.destination);s.start(at);s.stop(at+dur+0.05);},
  tone(at,f,dur,type,v){const c=this.ctx,o=c.createOscillator(),fl=c.createBiquadFilter(),g=c.createGain();o.type=type;o.frequency.value=f;fl.type='lowpass';fl.frequency.value=900;
    this.env(g,at,0.01,dur,v);o.connect(fl).connect(g).connect(c.destination);o.start(at);o.stop(at+dur+0.05);},
  play(b,at){const half=0.25/speed;this.kick(at);if(b.intro)return;
    this.hiss(at+half,0.05,7000,0.7,0.18);
    if(b.i%2===1)this.hiss(at,0.14,1600,0.9,0.35,'bandpass');
    const BASS=[55,55,65.41,49];this.tone(at,BASS[Math.floor(b.i/2)%4],0.22,'sawtooth',0.22);
    if(b.i%8===0)for(const f of [220,261.63,329.63])this.tone(at,f,0.18,'triangle',0.08);}
};

/* ===== sim-pepper.js ===== */
/* ---------- Simulación de peppers (balón paralelo a la red) ----------
   Parejas: 3 por campo, a lo ancho. Tríos: 2 por campo, A y C en un extremo y B en el otro.
   3 consecutive: cada una defiende para sí, se coloca y manda el balón a la compañera (ataque, finta o de dedos), sin fallos.
   Short: A ataca, B defiende para sí y coloca a A; cada 10 ataques cambian los papeles.
   De 3 consecutive: quien manda el balón al otro extremo lo sigue y se pone detrás de la de allí.
   De 3 tradicional: como el de parejas, pero solo rota quien coloca (sigue su colocación).
   Si el balón cae, lo recoge la más cercana y se lo autolanza. */
function SimPepper(b){
  const kind=b.anim==='pepper-3-consecutive'?'3c':b.anim==='pepper-short'?'short':b.anim==='pepper-3p-consecutive'?'t3c':'t3';
  const trio=kind[0]==='t',roles={};
  const groups=[];
  if(!trio){[-2.5,-5.0,-7.5,2.5,5.0,7.5].forEach((x,i)=>groups.push({ids:[IDS[2*i],IDS[2*i+1]],x,pos:[{x,z:-2.4},{x,z:2.4}],role:0,att:0}));}
  else{[-3.2,-6.8,3.2,6.8].forEach((x,i)=>{const s=x<0?-1:1;groups.push({ids:IDS.slice(3*i,3*i+3),x,ends:[[0,2],[1]],q:[[IDS[3*i],IDS[3*i+2]],[IDS[3*i+1]]],P:e=>({x,z:e===0?-2.6:2.6}),back:e=>kind==='t3'?(CLEAN?{x:x+(x<0?-0.6:0.6),z:e===0?-3.6:3.6}:{x:x+(x<0?-0.9:0.9),z:e===0?-4.4:4.4}):{x,z:e===0?-3.7:3.7}});});}
  let started=false;const POSX={};
  const faceAlong=(x,z)=>z<0?0:Math.PI;   // mirando a lo largo de la red, hacia la compañera
  function simulate(){
    const lv=LVL[LEVEL],R=Rec(),DUR=70;
    for(const g of groups)for(const id of g.ids){
      let p;if(started)p=POSX[id];else if(!trio)p={...g.pos[g.ids.indexOf(id)]};else{const e=g.q[0].includes(id)?0:1,k=g.q[e].indexOf(id);p=k===0?g.P(e):g.back(e);}
      const f=faceAlong(p.x,p.z);R.P[id]={x:p.x,z:p.z,face:f,t:0};R.key(id,0,'ready',p,{face:f});}
    started=true;
    R.P.C={x:-0.6,z:5.9,face:Math.PI,t:0};R.key('C',0,'stand',R.P.C,{face:Math.PI});
    groups.forEach((g,gi)=>kind==='t3'?runTrad3(R,lv,g,gi,DUR):trio?runTrio(R,lv,g,gi,DUR):runPair(R,lv,g,gi,DUR));
    let end=DUR+2;for(const id in R.P)end=Math.max(end,R.P[id].t+0.2);
    for(const id in R.P){R.hold(id,end);POSX[id]={x:R.P[id].x,z:R.P[id].z};}
    return R.result(end);
  }
  // un toque: la jugadora llega cerca del balón (ajuste), hace el gesto y lo manda a «to» en un vuelo de T segundos
  function touch(R,lv,id,c,t,kind,at,to,T,cpY){
    const P=R.P[id];
    // pequeño ajuste hacia el balón solo si llega a tiempo (nunca después del toque)
    if(P.t<t-0.5&&d2(P,at)>0.15)R.go(id,Math.max(P.t,t-0.9),{x:at.x,z:P.z+(at.z-P.z)*0.9},lv,{face:faceAlong(P.x,P.z),T:Math.min(0.6,Math.max(0.25,t-0.3-Math.max(P.t,t-0.9)))});
    // el ataque en los peppers es siempre de pie, sin salto (revisión de Nadir, 8-dic)
    const pose=kind==='tip'?CORE.tip:kind==='hit'?CORE.shit:CORE[kind==='bump'||kind==='free'?'dig':kind];
    for(const [dt,ps] of pose)R.key(id,t+dt,ps,R.P[id],{face:Math.atan2(to.x-R.P[id].x,to.z-R.P[id].z)});R.P[id].t=t+0.3;
    R.fly(c,t,{x:at.x,y:cpY,z:at.z},t+T,to);
  }
  const Y={dig:0.72,set:2.1,hit:2.25,bump:0.8,free:2.1,toss:1.6};
  const err=(lv,q)=>!CLEAN&&Math.random()>(lv.skill-0.04*q);   // probabilidad de fallo del toque (nunca en modo limpio)
  function restart(R,lv,g,id,t,c,gi){
    const p=R.P[id],hand={x:p.x,y:1.25,z:p.z+(p.z<0?0.3:-0.3)};R.appear(c,t,hand);R.chs[c].push({t0:t,t1:t+0.6,p0:hand,p1:hand,h:0});
    R.key(id,t,'ready',p,{face:faceAlong(p.x,p.z)});R.key(id,t+0.35,'toss',p,{face:faceAlong(p.x,p.z)});R.key(id,t+0.9,'toss',p,{face:faceAlong(p.x,p.z)});R.P[id].t=t+0.9;
    const top={x:hand.x,y:3.1,z:hand.z};R.fly(c,t+0.6,hand,t+1.3,{...hand,y:2.3});return t+1.3;
  }
  // 3 consecutive (revisión de Nadir, 8-dic): cada una hace sus tres toques y manda el balón a la compañera, siempre de cara
  // a ella, con toques altos y sin perder nunca el control. Tercer toque: si la colocación es buena ataca (de pie); si no,
  // finta; y si tampoco, lo pasa de dedos. Quien recibe un ataque o una finta defiende; un balón de dedos lo toma de dedos.
  function runPair3c(R,lv,g,gi,DUR){
    const c=R.ball(0),FT={hit:0.95,tip:1.2,set:1.4};
    let who=g.ids[g.role],t=restart(R,lv,g,who,0.8+gi*0.35,c,gi);
    const fOf=id=>faceAlong(R.P[id].x,R.P[id].z),dirOf=id=>R.P[id].z<0?1:-1;   // de cara a la compañera
    // un toque en el sitio, de cara a la compañera
    const tk=(id,t0,kind)=>{const P=R.P[id],f=fOf(id),pose=kind==='hit'?CORE.shit:kind==='tip'?CORE.tip:CORE[kind];
      for(const [dt,ps] of pose)R.key(id,t0+dt,ps,P,{face:f});R.key(id,t0+0.55,'ready',P,{face:f});R.P[id]={...P,face:f,t:t0+0.55};};
    const at=(id,y)=>({x:R.P[id].x,y,z:R.P[id].z+dirOf(id)*0.3});   // el balón, delante de ella
    // primer envío tras el autolanzamiento: ataque o finta
    let prev=at(who,2.3),k3=Math.random()<0.7?'hit':'tip';
    while(t<DUR){
      const o=g.ids[g.ids.indexOf(who)^1];
      // 3.er toque de «who»: a la compañera
      tk(who,t,k3);
      R.ev(t,k3==='hit'?'hit':k3==='set'?'set':'dig',who,`${NAME(who)}: ${k3==='hit'?'attacks':k3==='tip'?'tips':'controls with the fingers'} to ${NAME(o)}`,
        k3==='hit'?'Good set: standing attack':k3==='tip'?'Set not good enough to attack: tip':'Cannot tip: finger pass',null);
      // la compañera: 1.er toque (defensa alta, o de dedos si le llega de dedos) y 2.º (colocación para sí), los dos altos
      const k1=k3==='set'?'set':'dig',t1=t+FT[k3],p1=at(o,k1==='set'?2.1:0.85);R.fly(c,t,prev,t1,p1);tk(o,t1,k1);
      R.ev(t1,k1==='set'?'set':'dig',o,`${NAME(o)}: ${k1==='set'?'takes it with the fingers':'digs it high'}`,'Three own touches',null);
      const t2=t1+1.2,p2=at(o,2.1);R.fly(c,t1,p1,t2,p2);tk(o,t2,'set');
      // el tercer toque depende de la colocación: buena → ataque; regular → finta; mala → de dedos
      const r=Math.random();k3=r<0.7?'hit':r<0.9?'tip':'set';
      const t3=t2+1.05,p3=at(o,k3==='hit'?2.3:k3==='tip'?2.2:2.1);R.fly(c,t2,p2,t3,p3);
      prev=p3;who=o;t=t3;
    }
    {const ls=R.chs[c][R.chs[c].length-1];R.vanish(c,t+0.2,ls?ls.p1:{x:g.x,y:BR,z:0},true);}
  }
  // parejas
  function runPair(R,lv,g,gi,DUR){
    if(kind==='3c')return runPair3c(R,lv,g,gi,DUR);
    const c=R.ball(0);let t=0.8+gi*0.35,who=g.ids[g.role],q=0;
    t=restart(R,lv,g,who,t,c,gi);let n=0;
    while(t<DUR){
      const o=g.ids[g.ids.indexOf(who)^1],me=R.P[who],op=R.P[o];
      // en modo limpio el balón va justo a la compañera (si no, se van desplazando poco a poco)
      const near=(p,s)=>CLEAN?{x:p.x,z:p.z}:({x:p.x+gss()*0.35*s,z:p.z+gss()*0.35*s});
      let seq;
      if(kind==='3c')seq=[['hit',o,0.95]];                           // ataca a la compañera
      else seq=[['hit',o,0.95]];
      // ataque a la otra
      const tgt=near(op,1+q),fails=err(lv,q);
      const tA=t;touch(R,lv,who,c,tA,'hit',{x:me.x,z:me.z},{...tgt,y:Y.dig},0.95,Y.hit);g.att++;
      if(fails||d2(tgt,op)>1.6){const fl={...tgt,y:BR};R.chs[c].pop();R.fly(c,tA,{x:me.x,y:Y.hit,z:me.z},tA+0.95,fl);const q2=R.roll(c,tA+0.95,fl);
        R.ev(tA+0.95,'dig',o,`${NAME(o)} cannot keep it up`,'Nearest player picks it up',null);
        const pk=d2(R.P[o],q2)<d2(R.P[who],q2)?o:who;R.go(pk,tA+1.2,{x:q2.x,z:q2.z+(q2.z<0?-0.3:0.3)},lv);R.hold(pk,R.P[pk].t+0.2,'dig');
        R.vanish(c,R.P[pk].t+0.1,q2,true);const c2=c;t=restart(R,lv,g,pk,R.P[pk].t+0.4,c2,gi);who=pk;q=0;n++;continue;}
      // la compañera defiende
      let t2=tA+0.95;
      if(kind==='3c'){ // defensa para sí, colocación para sí, ataque
        const up1={x:tgt.x,y:Y.set,z:tgt.z};touch(R,lv,o,c,t2,'dig',tgt,up1,1.0,Y.dig);
        const t3=t2+1.0,setFail=err(lv,1);
        if(setFail){touch(R,lv,o,c,t3,'bump',tgt,{x:me.x,y:Y.dig,z:me.z},1.3,Y.set);R.ev(t3,'set',o,`${NAME(o)} cannot set it: free ball with the forearms`,'',null);who=g.ids[g.ids.indexOf(o)^1];t=t3+1.3;
          // la otra recibe el free ball y vuelve a empezar su secuencia
          const up={x:me.x,y:Y.set,z:me.z};touch(R,lv,who,c,t,'dig',{x:me.x,z:me.z},up,1.0,Y.dig);touch(R,lv,who,c,t+1.0,'set',{x:me.x,z:me.z},{x:me.x,y:Y.hit,z:me.z},0.9,Y.set);t=t+1.9;q=1;n++;continue;}
        const up2={x:tgt.x,y:Y.hit,z:tgt.z};touch(R,lv,o,c,t3,'set',tgt,up2,0.95,Y.set);
        R.ev(t2,'dig',o,`${NAME(o)}: dig, set and attack`,'Three own touches',null);who=o;t=t3+0.95;q=0;n++;continue;}
      // short: B defiende para sí y coloca a A, que vuelve a atacar
      const up1={x:tgt.x,y:Y.set,z:tgt.z};touch(R,lv,o,c,t2,'dig',tgt,up1,0.95,Y.dig);
      const t3=t2+0.95,back={x:me.x,y:Y.hit,z:me.z};touch(R,lv,o,c,t3,'set',tgt,back,1.15,Y.set);
      R.ev(t2,'dig',o,`${NAME(o)}: dig and set`,`${NAME(who)} attacks again · ${g.att%10}/10`,null);
      t=t3+1.15;q=err(lv,0)?1:0;n++;
      if(g.att%10===0){who=o;g.role^=1;R.ev(t,'coach',null,'10 attacks: roles switch','',null);
        // la que atacaba recibe la colocación como free ball y la que defendía pasa a atacar
        const up={x:R.P[who].x,y:Y.hit,z:R.P[who].z};touch(R,lv,g.ids[g.ids.indexOf(who)^1],c,t,'set',{x:R.P[g.ids[g.ids.indexOf(who)^1]].x,z:R.P[g.ids[g.ids.indexOf(who)^1]].z},up,1.1,Y.hit);t+=1.1;}
    }
    {const ls=R.chs[c][R.chs[c].length-1];R.vanish(c,t+0.2,ls?ls.p1:{x:g.x,y:BR,z:0},true);}
  }

  /* Trío tradicional: ataque, defensa y colocación, cada toque al otro extremo; quien toca sigue al balón corriendo por
     el lateral y llega a tiempo de girarse para su siguiente toque. El ataque es de verdad: dos pasos, salto y brazo.
     Vuelos con gravedad real: ataque tenso y hacia abajo (0,6 s), defensa alta (1,25 s), colocación (1,15 s). */
  // tríos tradicionales: como el pepper de parejas (ataque → defensa → colocación, cada toque al otro extremo),
  // pero solo rota quien coloca: sigue su colocación y se pone detrás de la del otro extremo; en su sitio entra la que esperaba
  function runTrad3(R,lv,g,gi,DUR){
    const c=R.ball(0),NEXT={hit:'dig',dig:'set',set:'hit'},FT={hit:0.6,dig:1.25,set:1.15};
    const zs=e=>e===0?-1:1,side=g.x<0?-0.95:0.95;
    // dónde se toca en cada extremo: defensa y colocación en el sitio; el ataque, tras dos pasos y un salto hacia el centro
    // todos los toques en el sitio; el ataque, de pie y sin salto, con el balón delante del hombro
    const spot=e=>g.P(e);
    const cp=(e,k)=>k==='hit'?{...spot(e),z:spot(e).z-zs(e)*0.35,y:2.3}:k==='set'?{...spot(e),y:2.1}:{...spot(e),y:0.72};
    // mirando siempre al otro extremo (a quien recibe el balón)
    const faceTo=e=>e===0?0:Math.PI;
    let e=g.q[0].length>=2?0:1,who=g.q[e][0],t=0.8+gi*0.4;
    t=restart(R,lv,g,who,t,c,gi);
    // primer toque tras el autolanzamiento: ataque de pie
    let k='hit',from={...spot(e),y:2.3};
    while(t<DUR){
      const o=1-e,k2=NEXT[k],T=FT[k],to=cp(o,k2),recv=g.q[o][0];
      // gesto del toque, de cara al otro extremo
      {const P=R.P[who];for(const [dt,ps] of (k==='hit'?CORE.shit:CORE[k]))R.key(who,t+dt,ps,P,{face:faceTo(e)});R.P[who]={...P,face:faceTo(e),t:t+0.3};}
      const fails=err(lv,0.4);
      R.fly(c,t,from,t+T,fails?{x:to.x+gss()*0.8,y:BR,z:to.z+zs(o)*0.9}:to);
      if(k==='set'){
        R.ev(t,k,who,`${NAME(who)}: set to the other end`,'Follows her set and joins that end',null);
        // la que coloca sigue al balón por el lateral y se pone detrás de la del otro extremo; entra la que esperaba
        g.q[e].shift();const nx=g.q[e][0];
        if(nx)R.go(nx,Math.max(R.P[nx].t,t+0.15),spot(e),lv,{face:faceTo(e)});
        const back=g.back(o),path=[{x:R.P[who].x,z:R.P[who].z},{x:g.x+side,z:zs(e)*1.2},{x:g.x+side,z:zs(o)*1.2},back];
        R.walk(who,R.P[who].t+0.05,path,3.6,{face:faceTo(o)});
        g.q[o].push(who);
      }else{
        R.ev(t,k,who,`${NAME(who)}: ${k==='hit'?'attack':'dig'} to the other end`,k==='hit'?'Standing, no jump':'Stays to set the next ball',null);
      }
      t+=T;
      // balón al suelo: lo recoge la primera del extremo donde hay dos (quien ataca después coloca y se va: no puede dejar
      // un extremo vacío) y vuelve a empezar desde allí
      if(fails){const fl=R.chs[c][R.chs[c].length-1].p1,q2=R.roll(c,t,fl),eR=g.q[o].length>=2?o:1-o,pk=g.q[eR][0];
        R.ev(t,'dig',pk,'Ball down',`${NAME(pk)} picks it up and starts again`,null);
        R.go(pk,t+0.3,{x:q2.x,z:q2.z-zs(o)*0.3},lv);R.vanish(c,R.P[pk].t+0.2,q2,true);R.go(pk,R.P[pk].t+0.3,spot(eR),lv,{face:faceTo(eR)});
        t=Math.max(restart(R,lv,g,pk,R.P[pk].t+0.3,c,gi),R.P[who].t+0.3);e=eR;who=pk;k='hit';from={...spot(e),y:2.3};continue;}
      e=o;who=recv;k=k2;from=to;
    }
    {const ls=R.chs[c][R.chs[c].length-1];R.vanish(c,t+0.2,ls?ls.p1:{x:g.x,y:BR,z:0},true);}
  }
  // tríos (3 consecutive): cada toque va al otro extremo y quien lo manda lo sigue
  function runTrio(R,lv,g,gi,DUR){
    // empieza el extremo que tiene dos jugadoras (tras una tanda anterior puede ser el otro): así nunca queda un extremo vacío
    const c=R.ball(0);let t=0.8+gi*0.4,e=g.q[0].length>=g.q[1].length?0:1,who=g.q[e][0];
    t=restart(R,lv,g,who,t,c,gi);let step=0;
    while(t<DUR){
      const other=1-e,recv=g.q[other][0],to=g.P(other),from=g.P(e);
      let kinds=kind==='t3c'?['dig','set','hit']:['hit'];
      // en el tradicional los toques se van alternando: ataque, defensa, colocación…
      const k=kind==='t3c'?'hit':['hit','dig','set'][step%3];
      // defensa y colocación para sí, siempre de cara al otro extremo (de donde viene el balón); toques altos
      if(kind==='t3c'&&step>0){const f=faceAlong(from.x,from.z),P=R.P[who],up1={x:from.x,y:Y.set+0.3,z:from.z};
        for(const [dt,ps] of CORE.dig)R.key(who,t+dt,ps,P,{face:f});R.fly(c,t,{x:from.x,y:Y.dig,z:from.z},t+1.05,up1);
        for(const [dt,ps] of CORE.set)R.key(who,t+1.05+dt,ps,P,{face:f});R.fly(c,t+1.05,up1,t+1.95,{x:from.x,y:Y.hit,z:from.z});
        R.P[who]={...P,face:f,t:t+1.4};t+=1.95;}
      const H={hit:[1.15,Y.hit,Y.dig],dig:[1.65,Y.dig,Y.set],set:[1.45,Y.set,Y.hit]}[k];
      if(R.P[who].t>t-0.25)t=R.P[who].t+0.25;   // si aún está llegando, el toque espera
      const land={x:to.x+gss()*0.3,z:to.z+gss()*0.35};const fails=err(lv,0.5);
      touch(R,lv,who,c,t,k,from,{...land,y:fails?BR:H[2]},H[0],H[1]);
      R.ev(t,k==='hit'?'hit':k,who,`${NAME(who)}: ${k==='hit'?'attack':k==='dig'?'dig':'set'} to the other end`,'And follows the ball to the back of that line',null);
      // sigue al balón por el lateral y se pone detrás
      const side={x:g.x+(g.x<0?-0.9:0.9),z:0},bk=g.back(other);
      g.q[e].shift();g.q[other].push(who);
      R.go(who,t+0.35,side,lv);R.go(who,R.P[who].t,bk,lv,{face:faceAlong(bk.x,bk.z)});
      // la que estaba detrás en este extremo da un paso al frente
      const nx=g.q[e][0];if(nx)R.go(nx,t+0.3,g.P(e),lv,{face:faceAlong(from.x,from.z)});
      t+=H[0];
      if(fails){const q2=R.roll(c,t,{...land,y:BR});R.ev(t,'dig',recv,'Ball down','Nearest player picks it up',null);
        R.go(recv,t+0.3,{x:q2.x,z:q2.z+(q2.z<0?-0.3:0.3)},lv);R.vanish(c,R.P[recv].t+0.2,q2,true);R.go(recv,R.P[recv].t+0.3,to,lv,{face:faceAlong(to.x,to.z)});
        t=restart(R,lv,g,recv,R.P[recv].t+0.3,c,gi);step=0;}
      else step++;
      e=other;who=g.q[e][0];
    }
    {const ls=R.chs[c][R.chs[c].length-1];R.vanish(c,t+0.2,ls?ls.p1:{x:g.x,y:BR,z:0},true);}
  }
  return {simulate,roles};
}

/* ===== sim-pepper-pairs.js ===== */
/* ---------- Pepper traditional: parejas que deciden solas ----------
   Cada pareja (A y B) juega su propio pepper: el balón va de una a otra (ataque controlado → defensa → colocación → ataque).
   Son 6 parejas: 3 en cada campo, a lo ancho. Cada pareja es un PepperPair con su propio estado.
   (Viene del simulador del curso sim/pepper-sim.html, pasado al formato común del stage.) */
function PepperPair(){
/* ---------- Simulación: dos jugadoras que deciden solas ----------
   Cada rally se juega primero "en la cabeza" del ordenador (sin dibujar nada) y se graba con el mismo formato
   que los drills (claves de cada jugadora + vuelos del balón). Después lo reproduce el motor común
   (lib/vb-motion.js): figura, pasos y gestos del laboratorio, y el balón tocando la mano, los antebrazos o los dedos.
   Al terminar un rally se simula el siguiente: en pantalla se ve en directo y nunca se repite.

   Cómo juega cada jugadora:
   1) espera un tiempo de reacción, 2) calcula dónde pasará el balón a su altura de contacto,
   3) elige el gesto que le da tiempo a hacer, 4) corre hasta allí y 5) toca con un error al azar. */
const HOME={A:{x:-4.5,z:-2.75},B:{x:-4.5,z:2.75}};
const OTHER={A:'B',B:'A'};
const MAX_RALLY=90;      // segundos: en el nivel Ideal el rally podría no acabar nunca
// Cada gesto: altura del balón al tocarlo, distancia delante del cuerpo, alcance, duración del vuelo que manda
// y cuánto se desvía (el golpe del pepper es controlado: apunta a la compañera)
const GEST={
  hit: {h:2.25,front:.35,reach:.5, flight:[.72,.9],  err:.45,label:'attacks to'},
  dig: {h:.72, front:.55,reach:.6, flight:[1.35,1.6],err:1,  label:'digs to'},
  set: {h:2.1, front:.25,reach:.45,flight:[1.05,1.25],err:1, label:'sets to'},
  bump:{h:.8,  front:.5, reach:.6, flight:[1.15,1.35],err:1, label:'bump-sets to'},
  free:{h:2.1, front:.25,reach:.5, flight:[1.35,1.55],err:.6,label:'sends a free ball to'}
};
// Qué puede hacer la jugadora según lo que le llega (en orden de preferencia)
const OPTIONS={toss:['hit'],hit:['dig'],free:['dig'],dig:['set','bump'],set:['hit','free'],bump:['hit','free']};
// Altura a la que se manda el balón: la del gesto que probablemente hará la compañera
const SEND_H={hit:GEST.dig.h,free:GEST.dig.h,dig:GEST.set.h,set:GEST.hit.h,bump:GEST.hit.h};
// Niveles: habilidad (0-1), error en metros, velocidad de carrera (m/s), tiempo de reacción (s)
// slow: cuánto más tarda que el tiempo humano del motor común (VBM.moveTime) en llegar a su sitio
// modo limpio (CLEAN, ver kit.js): sin errores de contacto y con el balón siempre a la compañera
const LV=CLEAN?{skill:1,err:0,speed:4.3,slow:1.0,react:[.1,.16]}:{skill:.98,err:.12,speed:4.3,slow:1.0,react:[.1,.16]};

// Tiempo que tarda una persona en recorrer d metros (motor común): pasos de ajuste si es corto, carrera si es largo
const gaitOf=d=>d<2.6?'adjust':'run';
const moveT=d=>VBM.moveTime(d,gaitOf(d));

/* =================== 1. Simular un rally (sin dibujar) =================== */
let S,R;   // estado de la simulación del rally en curso · su grabación
function simulateRally(){
  R=Rec();R.chs[0]=[];R.tracks.A=[];R.tracks.B=[];
  S={t:0,bs:null,recv:null,downAt:null,touches:0,P:{}};
  for(const id of ['A','B'])S.P[id]={id,x:HOME[id].x,z:HOME[id].z,vx:0,vz:0,plan:null,face:ang(HOME[id],HOME[OTHER[id]])};
  // empieza una de las dos al azar: se lanza el balón a sí misma y ataca
  const server=Math.random()<.5?'A':'B',p=S.P[server],f={x:Math.sin(p.face),z:Math.cos(p.face)};
  const tToss=1.0;
  key(server,0,'ready');key(server,0.35,'toss');key(server,tToss,'toss');key(OTHER[server],0,'ready');
  R.events.push({t:0,kind:'start',actor:null,main:`${server} starts`,sub:'Self toss and controlled hit, no jump'});
  S.t=tToss;S.bs={t0:tToss,p0:{x:p.x+f.x*.3,y:1.25,z:p.z+f.z*.3},v:{x:0,y:5.6,z:0},q:1,kind:'toss'};
  S.recv=server;plan(server,'toss');
  const h=1/120;
  while(S.downAt==null&&S.t<MAX_RALLY)step(h);
  // cierre: el balón en el suelo (o se acaba el tiempo) y las dos se quedan quietas
  const end=S.downAt!=null?S.downAt+2.0:S.t+1.0;
  if(S.downAt==null)R.events.push({t:S.t,kind:'end',actor:null,main:'Time',sub:'Long rally: a new one starts'});
  for(const id of ['A','B'])key(id,end,'ready',{x:S.P[id].x,z:S.P[id].z});
  return R.result(end);
}
// Graba una clave de la jugadora (por defecto en su posición actual de la simulación)
function key(id,t,pose,at,o={}){
  const p=at||S.P[id];
  R.key(id,t,pose,p,{walk:o.walk,face:o.face!=null?o.face:ang(p,HOME[OTHER[id]])});
}
// Al decidir algo nuevo se borra lo que la jugadora "pensaba" hacer después (p. ej. volver a su sitio)
function cutAfter(id,t){R.tracks[id]=R.tracks[id].filter(k=>k.t<=t+1e-3);}
// Posición de la jugadora en su pista grabada en el instante t (interpolación entre claves)
function trackPos(id,t){
  const ks=R.tracks[id].slice().sort((a,b)=>a.t-b.t);
  if(!ks.length||t<=ks[0].t)return ks[0]||S.P[id];
  for(let i=1;i<ks.length;i++)if(ks[i].t>=t){const a=ks[i-1],b=ks[i],u=(t-a.t)/Math.max(1e-6,b.t-a.t);return{x:a.x+(b.x-a.x)*u,z:a.z+(b.z-a.z)*u};}
  return ks[ks.length-1];
}

/* Balón: tiro parabólico desde el último toque */
function ballAt(t){const b=S.bs,s=t-b.t0;return{x:b.p0.x+b.v.x*s,y:b.p0.y+b.v.y*s-0.5*GRAV*s*s,z:b.p0.z+b.v.z*s};}
// Primer instante (bajando) en que el balón pasa por la altura h; null si no llega
function timeAtHeight(h){
  const b=S.bs,dy=b.p0.y-h,vy=b.v.y,disc=vy*vy+2*GRAV*dy;
  if(disc<0)return null;
  return b.t0+(vy+Math.sqrt(disc))/GRAV;
}
// Guarda el vuelo del balón entre t0 y t1 con el formato de los drills (altura del arco = gravedad real)
function flight(t0,t1){
  if(t1-t0<0.02)return;
  const b0=ballAt(t0),b1=ballAt(t1),T=t1-t0;
  R.chs[0].push({t0,t1,p0:b0,p1:{...b1,y:Math.max(BR,b1.y)},h:GRAV*T*T/8});
}

/* ---------- Decidir: qué gesto y dónde ---------- */
function optionsFor(incoming){
  // con un set flojo es mejor no atacar: free ball primero
  if((incoming==='set'||incoming==='bump')&&S.bs.q<0.55)return['free','hit'];
  return OPTIONS[incoming];
}
function plan(id,incoming){
  const p=S.P[id],mate=HOME[OTHER[id]],react=incoming==='toss'?0:rnd(...LV.react);
  let pick=null;
  for(const kind of optionsFor(incoming)){
    const g=GEST[kind],tc=timeAtHeight(g.h);if(tc==null)continue;
    const b=ballAt(tc);
    // se coloca de forma que el balón quede delante, mirando a la compañera
    const dir=Math.atan2(mate.x-b.x,mate.z-b.z);
    const stand={x:b.x-Math.sin(dir)*g.front,z:b.z-Math.cos(dir)*g.front};
    const avail=tc-S.t-react-0.12,need=moveT(d2(p,stand))*LV.slow;
    const opt={kind,tc,stand,dir,go:S.t+react,incoming};
    if(need<=avail){opt.mode='ok';pick=opt;break;}
    if(need-Math.max(0,avail)<=(g.reach+0.5)/LV.speed&&(!pick||pick.mode==='late')){opt.mode='stretch';pick=opt;}
    if(!pick)pick={...opt,mode:'late'};
  }
  if(!pick)return;
  pick.reason=explain(id,incoming,pick);
  p.plan=pick;
  if(incoming!=='toss'){
    // donde está según lo grabado (es lo que se verá): la simulación se ajusta a ese punto
    const tp=trackPos(id,S.t);p.x=tp.x;p.z=tp.z;
    cutAfter(id,S.t);key(id,S.t,'ready');key(id,pick.go,'ready');
  }
}
function explain(id,incoming,o){
  const first=OPTIONS[incoming][0];
  if(o.mode==='late')return`${id} is too far: she will not get there in time`;
  if(o.mode==='stretch')return`Hard ball: ${id} has to stretch to reach it`;
  if(o.kind==='bump')return'Too low or too late for the hands: bump set';
  if(o.kind==='free'&&first==='hit')return'The set is not good enough to attack: free ball';
  if(o.kind==='free')return'Safe option: free ball';
  if(incoming==='toss')return'Self toss and controlled hit, no jump';
  return({dig:'Platform contact, ball high to the partner',set:'Good pass: hands set',hit:'Good set: controlled hit'})[o.kind];
}

/* ---------- Tocar el balón ---------- */
function contact(id){
  const p=S.P[id],o=p.plan,g=GEST[o.kind],b=ballAt(o.tc);
  // hasta dónde llega de verdad una persona en el tiempo que tuvo (si no le daba tiempo, se queda corta)
  {const from=trackPos(id,o.go),D=d2(from,o.stand),T=o.tc-0.12-o.go;
   let lo=0,hi=D;if(moveT(D)*LV.slow>T){for(let i=0;i<20;i++){const m=(lo+hi)/2;if(moveT(m)*LV.slow<=T)lo=m;else hi=m;}}else lo=D;
   const u=D>1e-6?lo/D:1;p.x=from.x+(o.stand.x-from.x)*u;p.z=from.z+(o.stand.z-from.z)*u;}
  // ¿llega? distancia entre el balón y el punto de contacto delante del cuerpo
  const reachDist=Math.hypot(b.x-(p.x+Math.sin(o.dir)*g.front),b.z-(p.z+Math.cos(o.dir)*g.front));
  p.plan=null;
  // claves de la carrera: llega a su sitio un poco antes del gesto (si le da tiempo)
  const from=trackPos(id,o.go),dRun=d2(from,p),tArr=Math.max(o.go+moveT(dRun),o.tc-0.5),run=dRun>=2.6;
  if(tArr<o.tc-0.25)key(id,tArr,'ready',p,{walk:run,face:o.dir});
  if(reachDist>g.reach+0.5){
    for(const [dt,pose] of WHIFF)key(id,o.tc+dt,pose,p,{walk:dt<0&&run,face:o.dir});
    key(id,o.tc+0.7,'ready',p,{face:o.dir});
    S.recv=null;R.events.push({t:o.tc,kind:'miss',actor:id,main:'Ball down',sub:`${id} could not reach the ball`});
    return;
  }
  // el ataque, de pie y sin salto (revisión de Nadir, 8-dic)
  for(const [dt,pose] of CORE[o.kind==='hit'?'shit':o.kind])key(id,o.tc+dt,pose,p,{walk:dt<0&&run&&tArr>=o.tc-0.25,face:o.dir});
  const back=o.tc+0.65;key(id,back,'ready',p,{face:o.dir});
  // y luego vuelve a su sitio sin prisa (si no tiene que hacer otra cosa antes: cutAfter lo borra)
  const dh=d2(p,HOME[id]);if(dh>0.3)key(id,back+0.3+VBM.moveTime(dh,dh<2.6?'adjust':'walk')*1.3,'ready',HOME[id],{walk:dh>=2.6});

  // calidad del toque: peor si se estira o si el balón que le llegó era malo; a veces, error de contacto
  let q=LV.skill*(1-0.35*Math.min(1,reachDist/g.reach))*(0.65+0.35*S.bs.q);
  if(reachDist>g.reach)q*=0.5;
  const pErr=(1-LV.skill)*(1.4-S.bs.q)*(reachDist>g.reach?2:1);
  let shank=false;if(Math.random()<pErr){q=0.12;shank=true;}
  // destino: la compañera, con un error que crece cuanto peor es el toque
  const mate=HOME[OTHER[id]],sig=LV.err*g.err*(0.3+1.7*(1-q));
  const tgt={x:mate.x+gss()*sig*0.8,y:SEND_H[o.kind]+gss()*0.15*(1-q),z:mate.z+gss()*sig};
  if(shank){tgt.x+=rnd(-3,3);tgt.z+=rnd(-2.5,2.5);}
  const T=rnd(...g.flight)*(1+gss()*0.08*(1-q));
  flight(S.bs.t0,o.tc);   // el vuelo que acaba en este toque
  S.bs={t0:o.tc,p0:b,q,kind:o.kind,v:{x:(tgt.x-b.x)/T,y:(tgt.y-b.y+0.5*GRAV*T*T)/T,z:(tgt.z-b.z)/T}};
  S.touches++;
  R.events.push({t:o.tc,kind:o.kind==='hit'||o.kind==='free'?'hit':o.kind==='set'?'set':'dig',actor:id,
    main:`${id} ${g.label} ${OTHER[id]}`,sub:shank?'Contact error: the ball goes off':o.reason,n:S.touches});
  S.recv=OTHER[id];S.P[S.recv].plan=null;
  plan(S.recv,o.kind);
}

/* ---------- Un paso de simulación ---------- */
function step(dt){
  const t1=S.t+dt,r=S.recv&&S.P[S.recv].plan;
  if(r&&r.tc<=t1){moveAll(r.tc-S.t);S.t=r.tc;contact(S.recv);return;}
  // el balón llega al suelo: fin del rally (se graba el vuelo y un bote)
  const tf=timeAtHeight(BR);
  if(tf!=null&&tf<=t1&&!(S.recv&&S.P[S.recv].plan&&S.P[S.recv].plan.tc<tf)){
    flight(S.bs.t0,tf);
    const b=ballAt(tf),vy=-(S.bs.v.y-GRAV*(tf-S.bs.t0));
    if(vy>1.2){const T=2*vy*.45/GRAV;R.chs[0].push({t0:tf,t1:tf+T,p0:{...b,y:BR},p1:{x:b.x+S.bs.v.x*.55*T,y:BR,z:b.z+S.bs.v.z*.55*T},h:GRAV*T*T/8});}
    if(S.recv&&!R.events.some(e=>e.kind==='miss'))R.events.push({t:tf,kind:'miss',actor:null,main:'Ball down',sub:`${S.recv} could not reach the ball`});
    S.downAt=tf;S.recv=null;
  }
  moveAll(t1-S.t);S.t=t1;
}
/* Movimiento (solo para saber dónde está cada una al decidir): acelera hacia su objetivo con una velocidad máxima */
function moveAll(dt){
  if(dt<=0)return;
  for(const id in S.P){
    const p=S.P[id],o=p.plan;
    let goal=HOME[id],sp=LV.speed*0.55;            // sin balón vuelve a su sitio sin prisa
    if(o&&S.t>=o.go){goal=o.stand;sp=LV.speed;}
    else if(o)goal=p;                                // aún reaccionando: quieta
    const dx=goal.x-p.x,dz=goal.z-p.z,dist=Math.hypot(dx,dz);
    const want=dist>0.02?Math.min(sp,dist*5):0;
    const tvx=dist>0.02?dx/dist*want:0,tvz=dist>0.02?dz/dist*want:0;
    const k=Math.min(1,dt*9);
    p.vx+=(tvx-p.vx)*k;p.vz+=(tvz-p.vz)*k;
    p.x+=p.vx*dt;p.z+=p.vz*dt;
  }
}
  return {simulate:simulateRally};
}
function SimPepperPairs(b){
  const LANES=[[-2.5,false],[0,false],[2.5,false],[-2.5,true],[0,true],[2.5,true]];
  const PAIRS=[[0,3],[1,4],[2,5],[6,7],[8,9],[10,11]];
  const groups=LANES.map(([dx,m],i)=>({core:PepperPair(),xf:{dx,m},map:{A:IDS[PAIRS[i][0]],B:IDS[PAIRS[i][1]]},silent:i>0}));
  // las 6 parejas a la vez; solo la primera pone rótulos
  const simulate=()=>mergeRuns(groups.map(g=>({res:g.core.simulate(),map:g.map,xf:g.xf,silent:g.silent})));
  return {simulate,roles:{}};
}

/* ===== sim-control.js ===== */
/* ---------- Ball control X / Y: atacar, defender y colocar en grupo ----------
   Un grupo de 6 (X: 4 en pista y 2 esperando; Y: 3 en pista y 3 esperando) en un campo; hay dos grupos a la vez,
   el segundo en espejo en el otro campo. Cada grupo es un ControlGroup con su propio estado (W) entre rallies.
   (Viene de los simuladores del curso sim/control-x-sim.html y control-y-sim.html, que solo se diferenciaban
   en la configuración CFG: aquí es un solo fichero con las dos configuraciones.) */
// variantes, en orden: regresión, base y progresión (revisión de Nadir, 8-dic)
const CONTROL_VARS=[['reg','Regression · self set'],['base','Base'],['prog','Progression · self set + tip']];
const CONTROL_CFG={
  'control-x':qn=>({name:'X',ids:['x1','x2','x3','x4','x5','x6','x7'].slice(0,4+qn),
    spots:{'1':{x:-7.2,z:3.0},'5':{x:-7.2,z:-3.0},'2':{x:-1.9,z:3.0},'4':{x:-1.9,z:-3.0}},
    init:{'4':'x1','2':'x2','1':'x3','5':'x4'},queue:['x5','x6','x7'].slice(0,qn),
    target:s=>s==='4'?'1':'5',          // la de 4 ataca a 1 y la de 2 ataca a 5
    setter:b=>b==='1'?'5':'1',          // coloca la otra zaguera, desde el centro
    selfDig:false,CEN:{x:-4.5,z:0},W:sg=>({x:-3.5,z:sg*1.3})}),
  'control-y':qn=>({name:'Y',ids:['n1','n2','n3','n4','n5','n6'],
    spots:{'6':{x:-7.3,z:0},'2':{x:-1.9,z:3.0},'4':{x:-1.9,z:-3.0}},
    init:{'4':'n1','2':'n2','6':'n3'},queue:['n4','n5','n6'],
    target:s=>'6',                      // las dos delanteras atacan a la de 6
    setter:b=>b,                        // la de 6 defiende para sí misma y coloca
    selfDig:true,CEN:{x:-4.5,z:0},W:sg=>({x:-3.9,z:sg*1.2})})
};
function ControlGroup(CFG,VAR){
/* ---------- Simulación de Ball control (X / Y) ----------
   Mismo método que los otros simuladores: cada rally se juega primero sin dibujar, se graba con el formato
   de los drills y lo reproduce el motor común (lib/vb-motion.js). La configuración CFG (arriba) dice si es X o Y.
   Lo que decide cada una:
   - Defensora: llega al balón (o no) y lo manda alto al centro (X) o a sí misma (Y).
   - Armadora: llega, coloca de dedos o, si no le da tiempo, de antebrazos, y se va a esperar junto a la atacante.
     A veces finta a la armadora, que está cerca y la defiende (respuesta de Nadir a P2-2). */
const Q0=i=>({x:-10.2-0.85*i,z:0});
// cada gesto: altura del balón al tocarlo, distancia delante del cuerpo y alcance de los brazos
const GEST={hit:{h:2.25,front:.35,reach:.45},tip:{h:2.3,front:.3,reach:.45},dig:{h:.72,front:.55,reach:.55},set:{h:2.1,front:.25,reach:.4},bump:{h:.8,front:.5,reach:.55}};
// niveles: habilidad, error (m), lentitud sobre el tiempo humano y reacción (s)
// la X sin errores: el balón nunca cae (revisión de Nadir, 8-dic)
// modo limpio (CLEAN, ver kit.js): habilidad 1 y error 0 en los dos
const LV=CLEAN?(CFG.name==='X'?{skill:1,err:0,slow:1.2,react:[.08,.1]}:{skill:1,err:0,slow:1.0,react:[.1,.16]}):CFG.name==='X'?{skill:1,err:.04,slow:.9,react:[.08,.1]}:{skill:.97,err:.15,slow:1.0,react:[.1,.16]};
const MAX_ATT=16;

const inFront=(p,f,k,y)=>({x:p.x+Math.sin(f)*k,y,z:p.z+Math.cos(f)*k});
// tiempo humano del motor común con margen (curvas y giros)
const moveT=d=>VBM.moveTime(d,d<2.6?'adjust':'run')*1.2;
const SPOT=z=>CFG.spots[z];

/* =================== Estado que pasa de un rally al siguiente =================== */
let W;   // {occ:{zona:id}, queue:[ids], pos:{id:{x,z}}}
function resetWorld(){
  W={occ:{...CFG.init},queue:CFG.queue.slice(),pos:{}};
  for(const z in W.occ)W.pos[W.occ[z]]=SPOT(z);
  W.queue.forEach((id,i)=>W.pos[id]=Q0(i));
}

/* =================== 1. Simular un rally =================== */
let Rr,bs;
function key(id,t,pose,p,o={}){Rr.key(id,t,pose,p,{walk:o.walk,face:o.face});}
function cutAfter(id,t){Rr.tracks[id]=(Rr.tracks[id]||[]).filter(k=>k.t<=t+1e-3);}
function trackPos(id,t){
  const ks=(Rr.tracks[id]||[]).slice().sort((a,b)=>a.t-b.t);
  if(!ks.length)return W.pos[id];if(t<=ks[0].t)return ks[0];
  for(let i=1;i<ks.length;i++)if(ks[i].t>=t){const a=ks[i-1],b=ks[i],u=clamp((t-a.t)/Math.max(1e-6,b.t-a.t),0,1);return mix(a,b,u*u*(3-2*u));}
  return ks[ks.length-1];
}
const lastT=id=>Math.max(0,...(Rr.tracks[id]||[]).map(k=>k.t));
function reach(a,b,T){const D=d2(a,b);if(moveT(D)*LV.slow<=T)return{p:b,full:true};
  let lo=0,hi=D;for(let i=0;i<18;i++){const m=(lo+hi)/2;if(moveT(m)*LV.slow<=T)lo=m;else hi=m;}return{p:mix(a,b,lo/D),full:false};}
function goTo(id,t0,p,pose='ready',o={}){t0=Math.max(t0,lastT(id));const a=trackPos(id,t0),d=d2(a,p);key(id,t0,pose==='stand'?'stand':'ready',a);
  const t1=t0+Math.max(0.25,moveT(d)*1.05);key(id,t1,pose,p,{walk:d>=2.6,face:o.face});return t1;}
function launch(t0,p0,p1,T){bs={t0,p0,v:{x:(p1.x-p0.x)/T,y:(p1.y-p0.y+0.5*GRAV*T*T)/T,z:(p1.z-p0.z)/T}};}
function ballAt(t){const s=t-bs.t0;return{x:bs.p0.x+bs.v.x*s,y:bs.p0.y+bs.v.y*s-0.5*GRAV*s*s,z:bs.p0.z+bs.v.z*s};}
function timeAtHeight(h){const dy=bs.p0.y-h,vy=bs.v.y,disc=vy*vy+2*GRAV*dy;if(disc<0)return null;return bs.t0+(vy+Math.sqrt(disc))/GRAV;}
function flight(t1){const t0=bs.t0,T=t1-t0;if(T<0.02)return;const a=ballAt(t0),b=ballAt(t1);
  Rr.chs[0].push({t0,t1,p0:a,p1:{...b,y:Math.max(BR,b.y)},h:GRAV*T*T/8});}
function ev(t,kind,actor,main,sub,count){if(count)Rr.contacts++;Rr.events.push({t,kind,actor,main,sub,n:count?Rr.contacts:null});}
function ballDown(main,sub){const tl=timeAtHeight(BR);flight(tl);ev(tl,'down',null,main,sub);Rr.end=tl;}
const busy={};

/* ---------- Tocar el balón: llegar a tiempo y hacer el gesto ---------- */
// options: gestos posibles en orden de preferencia · faceFn: hacia dónde mira según dónde esté el balón
function touch(id,options,tNow,faceFn,incQ){
  const p=trackPos(id,tNow),react=rnd(...LV.react);let best=null;
  for(const kind of options){
    const g=GEST[kind],tc=timeAtHeight(g.h);if(tc==null||tc<tNow+0.2)continue;
    const b=ballAt(tc),f=faceFn(b),stand={x:b.x-Math.sin(f)*g.front,z:b.z-Math.cos(f)*g.front};
    const margin=moveT(Math.max(0,d2(p,stand)-g.reach))*LV.slow-(tc-0.14-tNow-react);
    const o={kind,tc,b,f,stand,margin};
    if(margin<=0){best=o;break;}
    if(!best||margin<best.margin)best=o;
  }
  const go=tNow+react;
  if(!best){return null;}
  cutAfter(id,tNow);key(id,tNow,'ready',p);key(id,go,'ready',p);
  const g=GEST[best.kind],dd=d2(p,best.stand),aim=dd>g.reach*0.5?mix(p,best.stand,(dd-g.reach*0.5)/dd):p;
  // tiempo para llegar: hasta la clave de llegada (o hasta la primera pose del gesto si va justa)
  const first=(miss0=>miss0?WHIFF:CORE[best.kind])(CFG.name!=='X'&&best.margin>0.35)[0][0],early=best.tc-0.45>go+0.25;
  // en la X el balón nunca cae: siempre llega (revisión de Nadir, 8-dic)
  const r=CFG.name==='X'?{p:aim,full:true}:reach(p,aim,(early?best.tc-0.45:best.tc+first)-go),pos=r.p,walk=d2(p,pos)>=2.6;
  const miss=CFG.name!=='X'&&best.margin>0.35;
  if(early)key(id,best.tc-0.45,'ready',pos,{walk,face:best.f});
  for(const [dt,pose] of (miss?WHIFF:CORE[best.kind]))key(id,best.tc+dt,pose,pos,{walk:dt<0&&walk&&!early,face:best.f});
  key(id,best.tc+0.6,'ready',pos,{face:best.f});
  if(miss)return{miss:true,...best,pos};
  const stretch=best.margin>0;
  let q=LV.skill*(stretch?0.55:1)*(best.kind==='bump'?0.7:1)*(0.65+0.35*(incQ==null?1:incQ));
  const shank=Math.random()<(1-LV.skill)*(stretch?2:1)*(1.4-(incQ==null?1:incQ));if(shank)q=0.12;
  flight(best.tc);
  return{...best,pos,q,shank,stretch};
}
// mandar el balón desde el contacto t a un punto, con un error que crece cuanto peor es el toque
function send(t,tc,to,T,errScale=1){
  const sig=LV.err*errScale*(0.3+1.7*(1-t.q));
  const p={x:to.x+gss()*sig*0.8,y:to.y+gss()*0.15*(1-t.q),z:to.z+gss()*sig};
  if(t.shank){p.x+=rnd(-2.5,2.5);p.z+=rnd(-2.5,2.5);}
  launch(tc,t.b,p,T*(1+gss()*0.05*(1-t.q)));
}

/* ---------- Un rally ---------- */
function simulateRally(){
  Rr=Object.assign(Rec(),{contacts:0,attacks:0,end:null,floating:null});Rr.chs[0]=[];
  for(const k in busy)delete busy[k];
  for(const id of CFG.ids)key(id,0,W.queue.includes(id)?'stand':'ready',W.pos[id]);
  // empieza la de 4: se lanza el balón y ataca, sin salto
  const H=W.occ['4'],pH=SPOT('4'),f=ang(pH,SPOT(CFG.target('4')));
  key(H,0.35,'toss',pH,{face:f});key(H,0.9,'toss',pH,{face:f});
  ev(0.2,'start',null,'New rally',`The player at 4 starts with the ball · ${CONTROL_VARS.find(v=>v[0]===VAR)[1]}`);
  launch(0.9,inFront(pH,f,0.3,1.25),inFront(pH,f,0.3,1.25),1);bs.v={x:0,y:5.6,z:0};
  const tc=timeAtHeight(GEST.hit.h);
  const t={kind:'hit',tc,b:ballAt(tc),f,q:1,shank:false};
  for(const [dt,pose] of CORE.hit)key(H,tc+dt,pose,pH,{face:f});flight(tc);
  attack(H,'4',t,null);
  // fin: cada una a su sitio y la fila en orden; el siguiente rally empieza desde ahí
  if(Rr.floating){W.queue.push(Rr.floating);Rr.floating=null;}
  const t0=Rr.end+1.4;let tEnd=t0;
  for(const z in W.occ)tEnd=Math.max(tEnd,goTo(W.occ[z],t0,SPOT(z)));
  W.queue.forEach((id,i)=>{tEnd=Math.max(tEnd,goTo(id,Math.max(t0,busy[id]||0),Q0(i),'stand'));});
  const total=Math.max(tEnd+0.6,Rr.end+2.4);
  for(const id of CFG.ids){const p=trackPos(id,total);W.pos[id]={x:p.x,z:p.z};}
  for(const id in Rr.tracks){const tr=Rr.tracks[id];tr.sort((a,b)=>a.t-b.t);for(let i=1;i<tr.length;i++)if(tr[i].t<=tr[i-1].t+1e-3)tr[i].t=tr[i-1].t+2e-3;}
  return Rr.result(total);
}

/* ---------- Ataque controlado, sin salto ---------- */
// t: el toque ya hecho (golpe o finta) · setter: quien la colocó (si atacó tras una colocación)
function attack(H,s,t,setter,tipTo){
  const b=CFG.target(s),D=W.occ[b],tip=t.kind==='tip';
  Rr.attacks++;
  if(tip){
    // finta a la armadora que espera cerca; la defiende ella (P2-2)
    const S=tipTo,pS=trackPos(S,t.tc);
    send(t,t.tc,{x:pS.x+Math.sin(ang(pS,SPOT(s)))*0.5,y:GEST.dig.h,z:pS.z+Math.cos(ang(pS,SPOT(s)))*0.5},rnd(.9,1.0),0.6);
    ev(t.tc,'tip',H,`Tip at ${s}`,t.shank?'Tip error':'A soft tip to the setter, who waits close by',true);
    const d=touch(S,['dig'],t.tc,bb=>ang(bb,SPOT(s)),t.q);
    if(!d||d.miss){ballDown('Ball down',`The setter can't reach the tip`);return;}
    send(d,d.tc,{...inFront(SPOT(s),ang(SPOT(s),SPOT(b)),GEST.hit.front,GEST.hit.h)},rnd(1.4,1.6));
    ev(d.tc,'dig',S,'The setter digs the tip',d.shank?'Contact error':'Up to the attacker, who then attacks',true);
    const h=touch(H,['hit'],d.tc,bb=>ang(bb,SPOT(b)),d.q);
    if(!h||h.miss){ballDown('Ball down',`The dig of the tip goes off: the attacker can't reach it`);return;}
    attack(H,s,h,setter,null);return;
  }
  const f=ang(SPOT(b),SPOT(s));
  send(t,t.tc,inFront(SPOT(b),f,GEST.dig.front,GEST.dig.h),CLEAN&&CFG.name==='X'?1.55:rnd(1.15,1.35),0.7);   // modo limpio (X): más tiempo para entrar desde la fila
  ev(t.tc,'hit',H,`Attack from ${s} to ${b}`,t.shank?'Attack error':setter?'Controlled hit, no jump · to the player who just came in':'Controlled hit, no jump · the ball starts at 4',true);
  // tras atacar desde una colocación: a la fila; la armadora ocupa su sitio
  if(setter){
    const sg=Math.sign(SPOT(s).z)||1,qn=W.queue.length;let tt=t.tc+0.6;
    tt=goTo(H,tt,{x:-5.0,z:sg*4.9},'jog');tt=goTo(H,tt,{x:-9.4,z:sg*2.0},'jog');tt=goTo(H,tt,Q0(qn),'stand');busy[H]=tt;
    W.queue.push(H);W.occ[s]=setter;Rr.floating=null;goTo(setter,t.tc+0.5,SPOT(s));
  }
  if(Rr.attacks>=MAX_ATT){ // rally largo: la defensora coge el balón
    const tc=timeAtHeight(1.0)||t.tc+1.2;flight(tc);const p=ballAt(tc);Rr.chs[0].push({t0:tc,t1:tc+1.2,p0:p,p1:p,h:0});
    ev(tc,'end',null,'Long rally','She catches it and a new rally starts');Rr.end=tc;return;}
  if(!CFG.selfDig){const S=W.occ[CFG.setter(b)],s2=s==='4'?'2':'4',f2=ang(CFG.CEN,SPOT(s2));
    if(S&&!(busy[S]>t.tc+0.3))goTo(S,t.tc+rnd(...LV.react),{x:CFG.CEN.x-Math.sin(f2)*GEST.set.front,z:CFG.CEN.z-Math.cos(f2)*GEST.set.front},'ready',{face:f2});}
  dig(D,b,s,t);
}

/* ---------- Defensa alta al centro (X) o a sí misma (Y) ---------- */
function dig(D,b,s,ta){
  const toCen=!CFG.selfDig;
  const d=touch(D,['dig'],ta.tc,bb=>toCen?ang(bb,CFG.CEN):ang(bb,{x:bb.x+3,z:bb.z}),ta.q);
  if(!d){ballDown('Ball down','Nobody gets there');return;}
  if(d.miss){ballDown('Ball down',`${tagOf(D)} can't reach the attack`);return;}
  const s2=s==='4'?'2':'4';
  if(toCen){
    send(d,d.tc,{x:CFG.CEN.x,y:GEST.set.h,z:CFG.CEN.z},rnd(1.5,1.7));
    ev(d.tc,'dig',D,`Dig at ${b}`,d.shank?'Contact error: the dig goes off':d.stretch?`Hard ball: she has to stretch · high to the center`:'High to the center of the court',true);
    // coloca la otra zaguera; en su sitio entra la primera de la fila
    const sb=CFG.setter(b),S=W.occ[sb];
    const Q=W.queue.shift();if(Q){W.occ[sb]=Q;W.queue.forEach((m,i)=>goTo(m,Math.max(d.tc,busy[m]||0),Q0(i),'stand'));busy[Q]=goTo(Q,Math.max(d.tc,busy[Q]||0),SPOT(sb));}
    Rr.floating=S;
    setPhase(S,s2,d);
  }else{
    // se la manda a sí misma, un poco hacia delante
    const me=d.pos;send(d,d.tc,{x:me.x+0.7,y:GEST.set.h,z:me.z+(SPOT(s2).z>0?0.25:-0.25)},rnd(1.15,1.3));
    ev(d.tc,'dig',D,`Self dig at ${b}`,d.shank?'Contact error: the dig goes off':'The ball goes up for herself',true);
    setPhase(D,s2,d,b);
  }
}

/* ---------- Colocación a la otra delantera y espera junto a ella ---------- */
function setPhase(S,s2,d,leaveZone){
  const A2=W.occ[s2],pA=SPOT(s2),b2=CFG.target(s2),hitPt=inFront(pA,ang(pA,SPOT(b2)),GEST.hit.front,GEST.hit.h);
  const t=touch(S,['set','bump'],d.tc,bb=>ang(bb,pA),d.q);
  if(!t||t.miss){ballDown('Ball down',`The dig is too far: the setter can't get there`);return;}
  send(t,t.tc,hitPt,rnd(1.3,1.45),0.8);
  const sg=Math.sign(pA.z)||1,tipWait=VAR==='prog';
  ev(t.tc,'set',S,`Sets to ${s2}${CFG.selfDig?'':' from the center'}`,t.shank?'Contact error: the set goes off':
    `${t.kind==='bump'?'Too low for the hands: bump set':'Hands set'} · then she waits ${tipWait?'close to the attacker, in case of a tip':'behind the attacker'}`,true);
  // Y: en su sitio (6) entra la primera de la fila
  if(leaveZone){const Q=W.queue.shift();if(Q){W.occ[leaveZone]=Q;W.queue.forEach((m,i)=>goTo(m,Math.max(t.tc,busy[m]||0),Q0(i),'stand'));busy[Q]=goTo(Q,Math.max(t.tc,busy[Q]||0),SPOT(leaveZone));}Rr.floating=S;}
  // espera: cerca de la atacante si puede haber finta; si no, detrás de ella (del lado contrario a donde ataca)
  const away=d2(pA,SPOT(b2)),back=tipWait?CFG.W(sg):{x:pA.x+(pA.x-SPOT(b2).x)/away*0.9,z:pA.z+(pA.z-SPOT(b2).z)/away*0.9};
  goTo(S,t.tc+0.35,back,'ready',{face:ang(back,pA)});
  receive(A2,s2,t,S);
}

/* ---------- La atacante recibe: ataca, se la coloca ella o finta ---------- */
function receive(A,s,t,S){
  const b=CFG.target(s),fa=bb=>ang(bb,SPOT(b));
  const self=VAR==='reg'||VAR==='prog';
  if(!self){
    const h=touch(A,['hit'],t.tc,fa,t.q);
    if(!h||h.miss){ballDown('Ball down',`The set is too far: the attacker can't reach it`);return;}
    attack(A,s,h,S,null);return;
  }
  // se coloca a sí misma (arriba, delante) y después ataca o finta
  const st=touch(A,['set','bump'],t.tc,fa,t.q);
  if(!st||st.miss){ballDown('Ball down',`The set is too far: the attacker can't reach it`);return;}
  send(st,st.tc,inFront(st.pos,ang(st.pos,SPOT(b)),GEST.hit.front,GEST.hit.h),rnd(.95,1.05),0.6);
  ev(st.tc,'set',A,`Self set at ${s}`,'She sets to herself before attacking',true);
  const tip=VAR==='prog';
  const h=touch(A,[tip?'tip':'hit'],st.tc,fa,st.q);
  if(!h||h.miss){ballDown('Ball down',`The self set goes off: she can't reach it`);return;}
  attack(A,s,h,S,tip?S:null);
}
const tagOf=id=>'#'+id.slice(1);
  resetWorld();
  return {simulate:simulateRally};
}
function SimControl(b,ctx){
  const CFG=CONTROL_CFG[b.anim](b.qn||3),VAR=b.variant||'base';
  // grupo 1 con una armadora y la líbero; el grupo 2, las demás (en espejo en el otro campo, sin rótulos)
  const OT=IDS.filter(id=>!ROLEIDS('S').includes(id)&&!ROLEIDS('L').includes(id));
  const G1=[ROLEIDS('S')[0],ROLEIDS('L')[0],...OT.slice(0,4)].filter(Boolean),G2=IDS.filter(id=>!G1.includes(id));
  const groups=[{core:ControlGroup(CFG,VAR),xf:{m:false},map:assignIds(CFG.ids,G1),silent:false},
                {core:ControlGroup(CFG,VAR),xf:{m:true},map:assignIds(CFG.ids,G2),silent:true}];
  // rótulo de la fila de espera en cada campo
  ctx.prop(floorText('WAITING',-11.4,1.8,2.2,0.55,90,.75,512,128));ctx.prop(mirrorProp(floorText('WAITING',-11.4,1.8,2.2,0.55,90,.75,512,128)));
  const simulate=()=>mergeRuns(groups.map(g=>({res:g.core.simulate(),map:g.map,xf:g.xf,silent:g.silent})));
  return {simulate,roles:rolesOfMaps(groups.map(g=>g.map)),
    variants:CONTROL_VARS,variantDefault:'base'};
}

/* ===== sim-serving.js ===== */
/* ---------- Simulación de los drills de saque ----------
   Dos fondos con su fila de sacadoras y una líbero de diana en cada campo. Cada fondo saca al campo contrario, una tras otra.
   La líbero recibe y manda el balón a 2-3, donde lo recoge una jugadora cerca de la red que después vuelve a su fila.
   Al empezar ya hay una recogedora en la red de cada campo; después recoge siempre la última que sacó desde ese fondo.
   Test (revisión de Nadir, 8-dic): en el campo B una líbero recibe en 5 y en el A otra en 1; desde A se saca de 5 a 5 y
   desde B de 1 a 1. La pista se divide a lo largo en dos mitades: en la mitad de la líbero 2 puntos, dentro pero en la otra
   mitad 1, fallo 0. Cada jugadora saca 5 veces y todas cambian de lado (10 saques en total) ·
   Pressure: dos equipos; 2 saques seguidos del equipo en la diana = punto; 1→1, 5→5 y cortos (sacan las líberos y reciben las centrales). */
function SimServing(b){
  const kind=b.anim==='serving-test'?'test':'pressure';
  const variant=kind==='test'?'halves':b.variant||'1to1';
  const S=ROLEIDS('S'),L=ROLEIDS('L'),M=ROLEIDS('M'),O=ROLEIDS('O');
  const short=variant==='short';
  // equipos / filas de cada fondo (A = fondo del campo A, saca al campo B)
  const lineA=short?[S[0],O[0],O[1],O[2],L[0]]:[S[0],M[0],O[0],O[1],O[2]];
  const lineB=short?[S[1],O[3],O[4],O[5],L[1]]:[S[1],M[1],O[3],O[4],O[5]];
  const tgt={A:short?M[0]:L[0],B:short?M[1]:L[1]};     // diana del campo A (recibe saques del fondo B) y del B
  const roles={};L.forEach(id=>roles[id]='L');if(kind==='pressure')M.forEach(id=>roles[id]='M');
  const other=s=>s==='A'?'B':'A',sg=s=>s==='A'?-1:1,face=s=>s==='A'?Math.PI/2:-Math.PI/2;
  // la recogedora inicial de cada campo: la primera de la fila de ese fondo empieza en la red
  const st={Q:{A:lineA.slice(1),B:lineB.slice(1)},col:{A:lineA[0],B:lineB[0]},score:{},serves:{},team:{A:0,B:0},run:{A:0,B:0},count:{A:0,B:0}};
  IDS.forEach(id=>{st.score[id]=0;st.serves[id]=0;});
  // dónde se saca y a qué zona
  const fromZ=variant==='5to5'?5:1;
  // test: desde A se saca desde la zona 5 (a la 5 del B); desde B, desde la zona 1 (a la 1 del A)
  const SPOT=s=>kind==='test'?{x:sg(s)*9.8,z:ZONEPT[s][s==='A'?5:1].z}:{x:sg(s)*9.8,z:fromZ===1?-sg(s)*3.0:sg(s)*3.0};
  const QPOS=(s,i)=>{const p=SPOT(s);return {x:sg(s)*(10.6+0.55*i),z:p.z-sg(s)*0.4*(i%2?1:-1)};};
  const NETP=s=>({x:sg(s)*1.5,z:sg(s)*-1.0});   // recogedora junto a la red, en 2-3
  // test: la líbero del campo B en 5 y la del A en 1 (siempre)
  const TZ={A:1,B:5};
  const targetZone=s=>short?null:kind==='test'?TZ[s]:fromZ;
  const zonePt=(s,z)=>ZONEPT[s][z];
  const shortPt=s=>({x:sg(s)*2.3,z:rnd(-2.5,2.5)});
  let started=false;const POSX={};
  function startPositions(){
    const P={};
    for(const s of ['A','B']){st.Q[s].forEach((id,i)=>P[id]={...(i===0?SPOT(s):QPOS(s,i-1)),face:face(s)});
      P[st.col[s]]={...NETP(s),face:face(other(s))};const t=tgt[s],z=short?shortPt(s):zonePt(s,targetZone(s)||6);P[t]={...z,face:face(s)};}
    P.C={x:0.6,z:5.7,face:Math.PI};return P;
  }
  function simulate(){
    // modo limpio (Serving test): un 10 % más despacio al moverse en la fila, para que ningún paso sea más rápido de lo humano
    const lv=CLEAN&&b.anim==='serving-test'?{...LVL[LEVEL],slow:1.1}:LVL[LEVEL],R=Rec();
    const P0=started?POSX:startPositions();started=true;
    for(const id in P0){R.P[id]={...P0[id],t:0};R.key(id,0,id==='C'?'stand':'ready',P0[id],{face:P0[id].face});}
    const PER=3.6,NS=36;let lastT=0,tOff=0;
    for(let k=0;k<NS;k++){
      // test: cuando cada fondo ha hecho 5 saques por jugadora, todas cambian de lado (las líberos se quedan)
      if(kind==='test'&&st.count.A>=5*lineA.length&&st.count.B>=5*lineB.length&&k%2===0){tOff+=switchSides(R,lv,1.4+k*PER/2+tOff);st.count.A=0;st.count.B=0;}
      const s=k%2?'B':'A',to=other(s),T=1.4+k*PER/2+tOff;
      const id=st.Q[s].shift();if(!id)continue;
      const sp=SPOT(s);R.go(id,T-2.2,sp,lv,{face:face(s)});
      const zone=targetZone(to),recv=tgt[to];
      // la diana se coloca en su zona
      const aimP=short?shortPt(to):zonePt(to,zone);
      R.go(recv,Math.max(T-3.0,R.P[recv].t),aimP,lv,{face:face(to)});
      const aim=zone||short?aimP:R.P[recv];
      const o=serveOutcome({...lv,err:short?lv.err*0.6:lv.err},aim,to);
      if(short&&o.kind==='in'){o.p.x=sg(to)*clamp(Math.abs(o.p.x),0.7,4.2);}
      st.serves[id]++;const tf=short?1.25:1.45;
      let pts=0,onT=false,res;
      const col=st.col[to];
      const hasCol=!!col;
      if(o.kind==='in'){
        // en el test, «en la diana» es caer en la mitad de la pista (a lo largo) donde está la líbero
        const land={x:o.p.x,y:BR,z:o.p.z};onT=kind==='test'?Math.sign(land.z)===Math.sign(aimP.z):d2(land,aim)<1.5;pts=onT?2:1;
        const Rp=R.P[recv],dist=d2(Rp,land),av=tf-rnd(...lv.react)-0.15,need=moveTime(Math.max(0,dist-0.5),lv);
        if(need<=av&&hasCol&&R.P[recv].t<=T+0.15){
          const stand={x:land.x-sg(to)*0.45,z:land.z},cp={x:land.x,y:0.72,z:land.z};
          const {c}=serveBall(R,id,T,sp,cp,tf);
          R.go(recv,T+0.2,stand,lv,{T:Math.max(0.25,Math.min(av,need+0.1)),face:face(to)});
          R.gest(recv,T+tf,'dig',Math.atan2(T23[to].x-stand.x,T23[to].z-stand.z));
          const q=Math.random()<lv.skill?1:2.2,pt={x:T23[to].x+gss()*lv.passErr*q*0.6,y:1.6,z:T23[to].z+gss()*lv.passErr*q};
          const tp=T+tf+1.45;R.fly(c,T+tf,cp,tp,pt);
          // la recogedora de ese campo atrapa el pase y vuelve a su fila con el balón
          const tc=R.go(col,Math.max(R.P[col].t,T),{x:pt.x-sg(to)*0.25,z:pt.z},lv,{face:face(s)});
          let tb;const back=QPOS(to,st.Q[to].length);
          if(tc<=tp+0.05){R.hold(col,tp-0.25,'setLoad');R.hold(col,tp+0.3,'setLoad');tb=R.go(col,tp+0.35,back,lv,{face:face(to)});R.carry(c,tp,tb,pt,{...back,y:1.1},col);R.vanish(c,tb,{...back,y:1.1});}
          else{const fl={x:pt.x,y:BR,z:pt.z};R.fly(c,tp,pt,tp+0.45,fl);const tc2=R.go(col,tc,fl,lv);R.hold(col,tc2+0.2,'dig');tb=R.go(col,tc2+0.5,back,lv,{face:face(to)});R.carry(c,tc2+0.4,tb,fl,{...back,y:1.1},col);R.vanish(c,tb,{...back,y:1.1});}
          st.Q[to].push(col);st.col[to]=null;
          res=`${NAME(recv)} passes to 2-3`;
          R.go(recv,tp+0.4,aimP,lv,{face:face(to)});
        }else if(!hasCol){const {c}=serveBall(R,id,T,sp,land,tf);const q2=R.roll(c,T+tf,land);R.vanish(c,T+tf+1.5,q2);res='Ball down';}
        else{const {c}=serveBall(R,id,T,sp,land,tf);const q2=R.roll(c,T+tf,land);
          // la recogedora lo recoge del suelo y vuelve a su fila
          const tc=R.go(col,Math.max(R.P[col].t,T+tf),{x:q2.x,z:q2.z},lv);R.hold(col,tc+0.2,'dig');const back=QPOS(to,st.Q[to].length),tb=R.go(col,tc+0.5,back,lv,{face:face(to)});
          R.chs[c].push({t0:T+tf+0.5,t1:tc+0.4,p0:q2,p1:q2,h:0});R.carry(c,tc+0.4,tb,q2,{...back,y:1.1},col);R.vanish(c,tb,{...back,y:1.1});if(hasCol){st.Q[to].push(col);st.col[to]=null;}
          res=`Ace: ${NAME(recv)} cannot reach it`;}
      }else if(o.kind==='net'){const n={x:o.p.x,y:1.6,z:o.p.z};const {c}=serveBall(R,id,T,sp,n,0.95);const fl={x:n.x*4,y:BR,z:n.z};R.fly(c,T+0.95,n,T+1.4,fl);R.vanish(c,T+3.0,fl);res='Into the net';}
      else{const op={x:o.p.x,y:BR,z:o.p.z};const {c}=serveBall(R,id,T,sp,op,tf+0.1);R.vanish(c,T+tf+1.2,op);res='Long';}
      // la que acaba de sacar: si su campo no tiene recogedora en la red, va ella; si no, vuelve al final de su fila
      const toNet=!st.col[s];
      if(toNet){st.col[s]=id;R.go(id,T+SVT().after+0.1,NETP(s),lv,{face:face(other(s))});}
      else{st.Q[s].push(id);R.go(id,T+SVT().after+0.1,QPOS(s,st.Q[s].length-1),lv,{face:face(s)});}
      // la fila avanza
      st.Q[s].forEach((m,i)=>{if(m===id)return;R.go(m,Math.max(R.P[m].t,T+0.8),i===0?SPOT(s):QPOS(s,i-1),lv,{face:face(s)});});
      // marcador
      // test: 2 en la mitad de la líbero, 1 dentro en la otra mitad y 0 si es fallo
      const tp2=o.kind==='in'?pts:0;if(kind==='test')st.score[id]+=tp2;
      if(kind==='pressure'){if(o.kind==='in'&&onT){st.run[s]++;if(st.run[s]>=2){st.team[s]++;st.run[s]=0;}}else st.run[s]=0;}
      st.count[s]++;
      const team=s==='A'?'Team A':'Team B';
      const main=`${NAME(id)}: ${o.kind==='in'?(kind==='test'?(onT?'in the target half':'in, other half'):zone||short?(onT?'on target':'in, off target'):'in'):res.toLowerCase()}`;
      let sub=res;
      if(kind==='pressure')sub=o.kind==='in'&&onT?(st.run[s]===0?`${team} scores a point!`:`${team}: one on target · one more`):`${team} back to zero`;
      if(kind==='test')sub=`${tp2>0?'+':''}${tp2} point${tp2===1?'':'s'} · ${NAME(id)} has ${st.score[id]} in ${st.serves[id]}`;
      R.ev(T,'hit',id,main,sub,kind==='pressure'?boardP():null);
      lastT=T;
    }
    // final de la tanda: cada una termina su recorrido y se queda en su sitio
    let end=lastT+2.0;for(const id in R.P)end=Math.max(end,R.P[id].t+0.2);
    for(const id in R.P){R.hold(id,end);POSX[id]={x:R.P[id].x,z:R.P[id].z,face:R.P[id].face};}
    return R.result(end);
  }
  // cambio de lado del test: las de cada fondo (también la recogedora) pasan al otro, por fuera del poste
  function switchSides(R,lv,t0){
    let t=t0;for(const id in R.P)t=Math.max(t,R.P[id].t+0.3);
    const grp={A:[st.col.A,...st.Q.A].filter(Boolean),B:[st.col.B,...st.Q.B].filter(Boolean)};
    R.ev(t,'coach','C','Everyone switches sides','5 serves each from the other end',null);
    let end=t;
    for(const s of ['A','B']){const o=other(s),g=grp[s];st.col[o]=g[0];st.Q[o]=g.slice(1);
      g.forEach((id,i)=>{const p=i===0?NETP(o):i===1?SPOT(o):QPOS(o,i-2);end=Math.max(end,R.go(id,t,p,lv,{face:i===0?face(s):face(o)}));});}
    return end-t0+0.6;
  }
  const boardP=()=>[['Team A',`${st.team.A} pts`],['Team B',`${st.team.B} pts`]];
  const variants=kind==='pressure'?[['1to1','1 → 1'],['5to5','5 → 5'],['short','Short serves']]:null;
  return {simulate,roles,variants};
}

/* ===== sim-recewheel.js ===== */
/* ---------- ReceWheel: rueda de recepción (sustituye a Serving routine, revisión de Nadir del 8-dic) ----------
   En cada campo: una receptora en 5 con otra esperando detrás, una jugadora en 3 y tres en 1 con balón (8-dic: más equilibrado).
   La de 1 lanza a la zona 5 del otro campo; la de 5 recibe de antebrazos a 3.
   Variantes del ejercicio (variant):
   · base     la de 3 atrapa el balón con un salto, en el punto más alto y con los brazos estirados, y se va a 1 de su
              campo a lanzar; la receptora ocupa su sitio en 3 y la que lanzó sigue al balón: espera en 5 del otro campo.
              Rueda: A1 → espera B5 → B5 → B3 → B1 → espera A5 → A5 → A3 → A1.
   · set      la de 3 coloca a 4 y cubre como si hubiera ataque (no lo hay), atrapa el balón y se va a 1 del otro campo
              a lanzar. La receptora y la que lanza, como en la base.
   · attack   la de 3 coloca a 4; la receptora, después de recibir, hace la carrera de ataque y atrapa el balón en el
              punto más alto, y se va a 1 del otro campo a lanzar. La de 3 espera en 5 y la que lanza espera en 3 de su campo.
              Rueda: A1 → espera A3 → espera A5 → B1 → espera B3 → espera B5 → A1.
   Cómo sale el balón (throw): a dos manos, a una mano o saque flotante. */
function SimReceWheel(b){
  const V=b.variant||'base',lv=LVL[LEVEL];
  const TH=()=>b.throw||'two';
  // sitios del campo A (x<0); los del campo B son los mismos girados media vuelta
  const SA={T1:{x:-7.0,z:3.0},R5:{x:-6.6,z:-3.0},S3:{x:-1.6,z:0},COV:{x:-2.8,z:-2.2},
    P4:{open:{x:-4.8,z:-4.4},jump:{x:-2.3,z:-3.4},air:{x:-1.8,z:-3.1},land:{x:-1.5,z:-2.9}}};
  const MR=p=>({x:-p.x,z:-p.z});
  const at=(s,p)=>s==='A'?p:MR(p);
  const Q1P=(s,i)=>at(s,{x:-7.9-0.7*i,z:3.0+(i%2?0.35:-0.35)});    // fila de las que lanzan, detrás de 1
  const W5P=(s,i)=>at(s,{x:-8.3-0.7*i,z:-3.0});                     // espera de 5
  const W3P=(s,i)=>at(s,{x:-3.0-0.6*i,z:1.5+0.3*i});                // espera de 3, a un lado
  const net=s=>s==='A'?Math.PI/2:-Math.PI/2;                        // mirando a la red
  const other=s=>s==='A'?'B':'A';
  const fc=(a,c)=>Math.atan2(c.x-a.x,c.z-a.z);
  // reparto: 6 por campo; base y set: 2 en 5 (1 + 1 esperando), 1 en 3 y 3 en 1 · attack: 2 en 5, 2 en 3 y 2 en 1
  const Q={};
  ['A','B'].forEach((s,i)=>{const h=IDS.slice(6*i,6*i+6);
    Q[s]=V==='attack'?{q5:h.slice(0,2),q3:h.slice(2,4),q1:h.slice(4,6)}:{q5:h.slice(0,2),q3:h.slice(2,3),q1:h.slice(3,6)};});
  let started=false;const POSX={};
  // dónde está cada una según su fila: la primera en el sitio, las demás esperando
  function slot(s,k,i){return k==='q1'?(i===0?at(s,SA.T1):Q1P(s,i-1)):k==='q5'?(i===0?at(s,SA.R5):W5P(s,i-1)):(i===0?at(s,SA.S3):W3P(s,i-1));}
  function faceOf(s,k){return k==='q1'?net(s):k==='q5'?net(s):fc(at(s,SA.S3),at(s,SA.R5));}
  // cada fila se coloca: quien no está en su sitio va en cuanto queda libre (y no antes de «t»)
  function settle(R,s,k,t){Q[s][k].forEach((id,i)=>{const p=slot(s,k,i);if(d2(R.P[id],p)>0.1)R.go(id,Math.max(R.P[id].t,t),p,lv,{face:faceOf(s,k)});});}
  function simulate(){
    const R=Rec();
    for(const s of ['A','B'])for(const k of ['q5','q3','q1'])Q[s][k].forEach((id,i)=>{
      const p=started&&POSX[id]?POSX[id]:slot(s,k,i),f=faceOf(s,k);R.P[id]={x:p.x,z:p.z,face:f,t:0};R.key(id,0,'ready',p,{face:f});});
    started=true;
    R.P.C={x:0.6,z:5.8,face:Math.PI,t:0};R.key('C',0,'stand',R.P.C,{face:Math.PI});
    // al empezar (y tras cambiar de variante) cada una va a su sitio
    for(const s of ['A','B'])for(const k of ['q5','q3','q1'])settle(R,s,k,0.1);
    const PER=V==='attack'?6.4:V==='set'?5.8:5.2,NR=14;let last=0;
    for(let k=0;k<NR;k++){const X=k%2?'B':'A',T=3.0+k*PER/2;last=Math.max(last,rally(R,X,T));}
    let end=last+1.5;for(const id in R.P)end=Math.max(end,R.P[id].t+0.2);
    for(const id in R.P){R.hold(id,end);POSX[id]={x:R.P[id].x,z:R.P[id].z};}
    return R.result(end);
  }
  // una vuelta: lanza X, recibe Y
  function rally(R,X,T){
    const Y=other(X),thr=Q[X].q1[0],rec=Q[Y].q5[0],c3=Q[Y].q3[0];
    if(!thr||!rec||!c3)return T;
    const sp=at(X,SA.T1),how=TH();
    // la que lanza tiene que estar ya en 1; si no, esta vuelta se retrasa lo justo
    const tf0=TH()==='two'?1.5:TH()==='one'?1.3:1.15;
    T=Math.max(T,R.P[thr].t+1.2,R.P[rec].t+0.3,R.P[c3].t+0.4-tf0-1.4);
    const r5=at(Y,SA.R5),land={x:r5.x+gss()*0.35,z:clamp(r5.z+gss()*0.5,-4.4,4.4)},cp={...land,y:0.72};
    const tf=how==='two'?1.5:how==='one'?1.3:1.15;
    const {c}=how==='float'?serveBall(R,thr,T,sp,cp,tf):throwBall(R,thr,T,sp,cp,tf,how);
    R.ev(T,'hit',thr,`${NAME(thr)} ${how==='float'?'serves':'throws'} to ${Y}5`,how==='two'?'Two-hand throw':how==='one'?'One-hand throw':'Float serve',null);
    Q[X].q1.shift();settle(R,X,'q1',T+0.6);
    // recepción de antebrazos a 3
    const s3=at(Y,SA.S3),stand={x:land.x+Math.sign(land.x)*0.45,z:land.z};
    R.go(rec,T+0.25,stand,lv,{T:Math.max(0.3,Math.min(tf-0.3,moveTime(d2(R.P[rec],stand),lv))),face:fc(stand,s3)});
    R.gest(rec,T+tf,'dig',fc(stand,s3));
    // el pase llega a la de 3, delante de ella: atrapa (o coloca) sin mover los pies
    const high=V==='base',tp=T+tf+1.4,p3=R.P[c3],f3=fc(s3,at(Y,SA.R5)),pt={x:p3.x+Math.sin(f3)*0.15,y:high?2.75:2.1,z:p3.z+Math.cos(f3)*0.15};
    R.fly(c,T+tf,cp,tp,pt);
    R.ev(T+tf,'dig',rec,`${NAME(rec)} passes to ${Y}3`,'Forearms, high to 3',null);
    Q[Y].q5.shift();
    let leave3=tp+0.3;
    if(V==='base'){
      jumpCatch(R,c3,tp,fc(s3,r5));
      R.ev(tp,'dig',c3,`${NAME(c3)} jumps and catches at the top`,`Arms straight, then to ${Y}1 to throw`,null);
      leave3=tp+0.7;Q[Y].q3.shift();
      const tb=toQueue(R,c3,c,tp+0.7,{...pt,y:2.4},Y,'q1');
      // la receptora entra en 3; la que lanzó sigue al balón hasta la espera de 5 del otro campo
      Q[Y].q3.push(rec);Q[Y].q5.push(thr);
    }else{
      // colocación a 4
      const P4={open:at(Y,SA.P4.open),jump:at(Y,SA.P4.jump),air:at(Y,SA.P4.air),land:at(Y,SA.P4.land)};
      R.gest(c3,tp,'set',fc(pt,P4.air));Q[Y].q3.shift();
      if(V==='set'){
        R.ev(tp,'set',c3,`${NAME(c3)} sets to ${Y}4`,'Then covers as if there were an attack',null);
        const cov=at(Y,SA.COV),ta=R.go(c3,tp+0.3,{x:cov.x-Math.sign(cov.x)*0.3,z:cov.z},lv,{face:fc(cov,P4.jump)});
        const tcv=Math.max(tp+1.6,ta+0.4),cv={x:cov.x,y:0.95,z:cov.z};R.fly(c,tp,pt,tcv,cv);
        R.hold(c3,tcv-0.3,'catchLow');R.hold(c3,tcv+0.2,'catch');
        R.ev(tcv,'dig',c3,`${NAME(c3)} covers and catches`,`To ${X}1 on the other court to throw`,null);
        toQueue(R,c3,c,tcv+0.25,cv,X,'q1');
        Q[Y].q3.push(rec);Q[Y].q5.push(thr);
      }else{
        R.ev(tp,'set',c3,`${NAME(c3)} sets to ${Y}4`,`${NAME(rec)} makes the approach`,null);
        const th=tp+1.25,top={x:P4.air.x,y:2.9,z:P4.air.z};R.fly(c,tp,pt,th,top);
        catchJump(R,rec,th,P4);
        R.ev(th,'hit',rec,`${NAME(rec)} catches at the highest point`,`To ${X}1 on the other court to throw`,null);
        toQueue(R,rec,c,R.P[rec].t,{...P4.land,y:1.1},X,'q1');
        // la de 3 espera en 5 de su campo; la que lanzó espera en 3 de su campo
        Q[Y].q5.push(c3);Q[X].q3.push(thr);leave3=tp+0.3;
      }
    }
    // cada fila vuelve a su orden: nadie entra en 3 antes de que lo deje libre la que estaba
    settle(R,Y,'q5',T+tf+0.3);settle(R,Y,'q3',leave3);settle(R,X,'q3',T+0.6);settle(R,X,'q5',T+0.6);
    return T+tf+3;
  }
  // va a una fila con el balón en las manos y se pone la última
  function toQueue(R,id,c,t,from,s,k){
    const p=slot(s,k,Q[s][k].length),tb=R.go(id,t,p,lv,{face:faceOf(s,k)});
    R.carry(c,t,tb,from,{...p,y:1.1},id);R.vanish(c,tb,{...p,y:1.1});
    Q[s][k].push(id);return tb;
  }
  // salto en el sitio, sin mover los pies: flexiona con los brazos atrás (envión), los lleva arriba al saltar
  // y atrapa con las dos manos arriba, brazos estirados
  function jumpCatch(R,id,T,f){
    // es un salto en el sitio (hop), sin la carrera de ataque del motor
    const p=R.P[id];
    R.key(id,Math.max(p.t,T-0.9),'ready',p,{face:f});R.key(id,T-0.42,'blockLoad',p,{face:f});R.key(id,T-0.3,'approach',p,{face:f});
    R.key(id,T,'block',p,{face:f});R.key(id,T+0.3,'carry',p,{face:f,hop:0.6});R.key(id,T+0.45,'land',p,{face:f});R.key(id,T+0.7,'carry',p,{face:f});
    R.P[id]={...p,face:f,t:T+0.75};
  }
  // carrera de ataque y salto: atrapa con las dos manos arriba y cae
  function catchJump(R,id,T,P){
    const f=fc(P.jump,P.air),j={t0:T-0.3,t1:T+0.4,h:0.6};
    R.go(id,Math.max(R.P[id].t,T-2.6),P.open,LVL[LEVEL],{face:f});
    R.key(id,T-0.9,'ready',P.open,{face:f});R.key(id,T-0.62,'jog',mix(P.open,P.jump,.45),{face:f,walk:true});
    R.key(id,T-0.36,'approach',P.jump,{face:f});R.key(id,T-0.3,'approach',P.jump,{face:f,j});
    R.tracks[id].push({t:T-0.2,...mix(P.jump,P.air,.33),y:0.3,pose:'takeoff',face:f,j});
    R.tracks[id].push({t:T-0.07,...mix(P.jump,P.air,.77),y:0.53,pose:'block',face:f,j});
    R.tracks[id].push({t:T,...P.air,y:0.59,pose:'block',face:f,j});
    R.tracks[id].push({t:T+0.17,...mix(P.air,P.land,.42),y:0.53,pose:'carry',face:f,j});
    R.key(id,T+0.4,'land',P.land,{face:f});R.tracks[id][R.tracks[id].length-1].j=j;R.key(id,T+0.62,'carry',P.land,{face:f});
    R.P[id]={x:P.land.x,z:P.land.z,face:f,t:T+0.7};
  }
  return {simulate,roles:{},
    variants:[['base','Jump catch at 3'],['set','Set to 4 + cover'],['attack','Approach + jump catch at 4']],
    groups:[{key:'throw',list:[['two','Two-hand throw'],['one','One-hand throw'],['float','Float serve']],def:'two'}]};
}

/* ===== sim-passing.js ===== */
/* ---------- Passing to target ----------
   Todas sacan desde el campo B (desde 6 m o desde el fondo) al A. En el A: 2 líberos y 2 puntas reciben en 1, 6 y 5, y una
   espera detrás de 6; la armadora en 3 coloca a las dianas de 2 y 4; una recogedora junto a cada diana lleva el balón a la
   fila de saque. Variante «block»: una central del campo B lee la colocación y bloquea; cada 4 bloqueos cambia con la otra. */
function SimPassing(b,ctx){
  const v=b.variant==='line'?'line':'short';
  const S=ROLEIDS('S'),L=ROLEIDS('L'),M=ROLEIDS('M'),O=ROLEIDS('O');
  const roles={};S.forEach(id=>roles[id]='S');L.forEach(id=>roles[id]='L');if(b.block==='middle'){roles[M[0]]='M';roles[M[1]]='M';}
  const sg=s=>s==='A'?-1:1,face=s=>s==='A'?Math.PI/2:-Math.PI/2;
  const Z=(s,n)=>({1:{x:sg(s)*6.6,z:-sg(s)*2.8},6:{x:sg(s)*6.9,z:0},5:{x:sg(s)*6.6,z:sg(s)*2.8},4:{x:sg(s)*1.9,z:sg(s)*3.2},2:{x:sg(s)*1.9,z:-sg(s)*3.2}})[n];
  // reparto: 2 líberos + 2 puntas (1, 6, 5 y espera), armadora en 3, una recogedora junto a cada diana y las demás sacan;
  // con «block» una central bloquea y la otra está en la fila de saque
  const blkOn=b.block==='middle';
  const st={rec:[L[0],O[0],L[1]],wait:O[1],set:S[0],blk:blkOn?M[0]:null,nblk:0,catch:{'4':O[2],'2':O[3]},
    srv:blkOn?[S[1],M[1],O[4],O[5]]:[S[1],M[0],M[1],O[4],O[5]]};
  const COLOC=(s,which)=>Z(s,which==='2'?2:4);
  // aros de colocación (las dianas de la armadora): son del drill
  const coloc=p=>{const g=new THREE.Group();const pole=cyl(0.03,0.03,2.9,mat('#2A3542'));pole.position.y=1.45;g.add(pole);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(0.32,0.03,8,24),mat('#F2B630'));ring.position.y=2.75;ring.rotation.x=Math.PI/2;g.add(ring);
    const put=q=>g.position.set(q.x+(q.x<0?-0.1:0.1),0,q.z+(q.z<0?-0.9:0.9));put(p);g.userData.put=put;return ctx.prop(g);};
  coloc(COLOC('A','4'));coloc(COLOC('A','2'));
  // sitios
  const TG={SRV:v==='line'?{x:9.8,z:-1.6}:{x:6.0,z:-1.6},WAIT:{x:-9.9,z:0},SET:{x:-1.0,z:0.3},BLK:{x:0.7,z:0},
    CATCH:{'4':{x:-1.9,z:-5.0},'2':{x:-1.9,z:5.0}},POST:{'4':{x:0.9,z:-6.3},'2':{x:0.9,z:6.3}}};
  const TQ=i=>({x:TG.SRV.x+0.7*(i+1),z:TG.SRV.z+(i%2?0.35:-0.35)});
  let started=false;const POSX={};
  function startPositions(){const P={};const put=(id,p,f)=>P[id]={...p,face:f};
    {st.rec.forEach((id,i)=>put(id,Z('A',[1,6,5][i]),face('A')));put(st.wait,TG.WAIT,face('A'));put(st.set,TG.SET,face('A'));
      if(st.blk)put(st.blk,TG.BLK,face('B'));for(const k of ['4','2'])put(st.catch[k],TG.CATCH[k],Math.atan2(-TG.CATCH[k].x,-TG.CATCH[k].z));
      st.srv.forEach((id,i)=>put(id,i===0?TG.SRV:TQ(i-1),face('B')));}
    P.C={x:-6.2,z:6.2,face:Math.PI};
    return P;}
  // recepción: la receptora llega (o no) y pasa hacia «to»; devuelve el instante y el punto del pase, o null
  function receive(R,lv,who,c,T,tf,land,toward,s){
    const P=R.P[who],dist=d2(P,land),av=tf-rnd(...lv.react)-0.1,need=moveTime(Math.max(0,dist-0.45),lv);
    if(need>av)return null;
    const stand={x:land.x-sg(s)*0.45,z:land.z};R.go(who,T+0.25,stand,lv,{T:Math.max(0.25,Math.min(av,need+0.1)),face:face(s)});
    R.gest(who,T+tf,'dig',Math.atan2(toward.x-stand.x,toward.z-stand.z));
    const e=lv.passErr*(0.5+dist*0.25)*(Math.random()<lv.skill?1:2);
    const pt={x:toward.x+gss()*e*0.5,y:2.1,z:toward.z+gss()*e};const off=d2(pt,toward);
    return {pt,q:off<0.6?3:off<1.5?2:off<2.8?1:0,tp:T+tf+1.5,cp:{x:land.x,y:0.72,z:land.z}};
  }
  // la armadora llega al pase y coloca a «dest»; devuelve el instante de llegada o null si no llega
  function setTo(R,lv,set,c,r,dest,s){
    const tc=R.go(set,r.tp-1.3,{x:r.pt.x-sg(s)*0.2,z:r.pt.z},lv,{face:Math.atan2(dest.x-r.pt.x,dest.z-r.pt.z)});
    if(tc>r.tp+0.05||r.q<1){const fl={x:r.pt.x,y:BR,z:r.pt.z};R.fly(c,r.tp-1.5,r.cp,r.tp+0.35,fl);return {fail:fl,t:r.tp+0.35};}
    R.fly(c,r.tp-1.5,r.cp,r.tp,r.pt);R.gest(set,r.tp,'set',Math.atan2(dest.x-r.pt.x,dest.z-r.pt.z));
    const ts=r.tp+1.25;R.fly(c,r.tp,r.pt,ts,dest);return {t:ts};
  }
  function simulate(){
    const lv=LVL[LEVEL],R=Rec();
    const P0=started?POSX:startPositions();started=true;
    for(const id in P0){R.P[id]={...P0[id],t:0};R.key(id,0,id==='C'?'stand':'ready',P0[id],{face:P0[id].face});}
    const lastT=simTarget(R,lv);
    let end=lastT+2.0;for(const id in R.P)end=Math.max(end,R.P[id].t+0.2);
    for(const id in R.P){R.hold(id,end);POSX[id]={x:R.P[id].x,z:R.P[id].z,face:R.P[id].face};}
    return R.result(end);
  }
  const QTXT=['Shanked: no play','Poor: the setter cannot set it','Good: the setter has to move','Perfect: right on the target'];
  /* Dianas en 2 y 4: todas sacan desde el campo B (6 m o fondo) al A. Tras recibir, la receptora sale a esperar detrás de 6
     y entra la que esperaba. La armadora en 3 coloca a la diana de 4 o a la de 2; la recogedora de esa diana atrapa el balón
     y lo lleva a la fila de saque; la que acaba de sacar ocupa su sitio junto a la diana. La central del campo B lee la
     colocación y va a bloquear donde va el balón. */
  function simTarget(R,lv){
    let lastT=0;const PER=v==='line'?3.8:3.5,tf=v==='line'?1.45:1.15,AFT=SVT().after;
    const qmove=(T)=>st.srv.forEach((id,i)=>R.go(id,Math.max(R.P[id].t,T),i===0?TG.SRV:TQ(i-1),lv,{face:face('B')}));
    for(let k=0;k<30;k++){
      const T=1.8+k*PER;
      const sid=st.srv.shift();if(!sid)continue;
      R.go(sid,T-2.0,TG.SRV,lv,{face:face('B')});qmove(T+0.6);
      const who=pick(st.rec),aim=R.P[who];
      const o=serveOutcome(lv,aim,'A');
      if(o.kind!=='in'){const tg=o.kind==='net'?{x:o.p.x,y:1.6,z:o.p.z}:{x:o.p.x,y:BR,z:o.p.z};const {c}=serveBall(R,sid,T,TG.SRV,tg,o.kind==='net'?0.9:tf);R.vanish(c,T+2.2,tg);
        R.ev(T,'hit',sid,`${NAME(sid)}: ${o.kind==='net'?'into the net':'long'}`,'Back to the end of the line',null);
        st.srv.push(sid);R.go(sid,T+AFT+0.1,TQ(st.srv.length-2),lv,{face:face('B')});lastT=T;continue;}
      const land={x:o.p.x,z:o.p.z},pre=R.P[who],ok=moveTime(Math.max(0,d2(pre,land)-0.45),lv)<=tf-0.3;
      const {c}=serveBall(R,sid,T,TG.SRV,ok?{...land,y:0.72}:{...land,y:BR},tf);
      const r0=ok?receive(R,lv,who,c,T,tf,land,TG.SET,'A'):null;
      R.ev(T,'hit',sid,`${NAME(sid)} serves to ${NAME(who)}`,'',null);
      const j=st.rec.indexOf(who),spotZ=Z('A',[1,6,5][j]);
      // diana elegida por la armadora (se alternan, a veces repite)
      const X=Math.random()<0.5?'4':'2',ck=st.catch[X];
      if(r0){R.ev(T+tf,'dig',who,`${NAME(who)}: pass ${r0.q}`,QTXT[r0.q],null);
        const ring=COLOC('A',X),dest={x:ring.x-0.1,y:2.75,z:ring.z+(ring.z<0?-0.9:0.9)};
        const sres=setTo(R,lv,st.set,c,r0,dest,'A');
        if(sres.fail){R.vanish(c,sres.t+1.0,sres.fail);st.srv.push(sid);R.go(sid,T+AFT+0.1,TQ(st.srv.length-2),lv,{face:face('B')});}
        else{
          R.ev(r0.tp,'set',st.set,`${NAME(st.set)} sets to the target at ${X}`,st.blk?`${NAME(st.blk)} reads the set and goes to block at ${X}`:'',null);
          // la central lee la colocación y bloquea frente a la diana
          if(st.blk){const bp={x:0.45,z:dest.z*0.7},fb=face('B'),tB=sres.t+0.05,B0=R.P[st.blk];
            // bloqueo de verdad: de cara a la red, pasos laterales hasta el sitio, salto a dos pies con las manos por encima de la red
            // y vuelta al centro también de lado
            R.key(st.blk,Math.max(B0.t,r0.tp+0.1),'blockReady',B0,{face:fb});R.key(st.blk,tB-0.45,'blockReady',bp,{face:fb,sh:true});R.P[st.blk]={...bp,face:fb,t:tB-0.45};
            blockKeys(R,st.blk,tB,bp,fb);R.key(st.blk,sres.t+0.9,'blockReady',bp,{face:fb});R.key(st.blk,sres.t+2.0,'blockReady',TG.BLK,{face:fb,sh:true});R.P[st.blk]={...TG.BLK,face:fb,t:sres.t+2.0};
            // cada 4 bloqueos entra la otra central (si está esperando en la fila de saque y no le toca sacar ya)
            st.nblk++;const nm=M.find(id=>id!==st.blk),qi=st.srv.indexOf(nm);
            if(st.nblk>=4&&qi>0){const old=st.blk;st.srv.splice(qi,1,old);st.blk=nm;st.nblk=0;
              R.go(nm,Math.max(R.P[nm].t,sres.t+0.9),TG.BLK,lv,{face:fb});R.go(old,Math.max(R.P[old].t,sres.t+1.0),TQ(qi-1),lv,{face:fb});
              R.ev(sres.t+0.9,'coach',nm,`${NAME(nm)} comes in to block`,`${NAME(old)} goes to the serving line`,null);}}
          // la recogedora atrapa el balón que cae por fuera de la diana y lo lleva a la fila de saque
          const cpt={x:dest.x-0.2,y:1.15,z:dest.z+(dest.z<0?-0.75:0.75)},tcp=sres.t+0.42;R.fly(c,sres.t,dest,tcp,cpt);
          R.go(ck,Math.max(R.P[ck].t,sres.t-1.0),{x:cpt.x,z:cpt.z+(cpt.z<0?-0.35:0.35)},lv,{face:Math.atan2(dest.x-cpt.x,dest.z-cpt.z)});
          R.hold(ck,tcp-0.2,'catch');R.hold(ck,tcp+0.25,'catch');
          R.ev(tcp,'dig',ck,`${NAME(ck)} catches at ${X}`,'And takes the ball to the serving line',null);
          st.srv.push(ck);const qp=TQ(st.srv.length-2),tb=R.go(ck,tcp+0.3,qp,lv,{face:face('B')});
          R.carry(c,tcp,tb,cpt,{...qp,y:1.1},ck);R.vanish(c,tb,{...qp,y:1.1});
          // la que sacó espera junto al poste y ocupa el sitio libre junto a la diana
          st.catch[X]=sid;R.go(sid,T+AFT+0.1,TG.POST[X],lv,{face:face('A')});
          R.go(sid,Math.max(R.P[sid].t,tcp+0.5),TG.CATCH[X],lv,{face:Math.atan2(-TG.CATCH[X].x,-TG.CATCH[X].z)});
        }
        R.go(st.set,r0.tp+0.6,TG.SET,lv,{face:face('A')});
      }else{const q2=R.roll(c,T+tf,{...land,y:BR});R.vanish(c,T+tf+1.4,q2);R.ev(T+tf,'dig',who,`${NAME(who)} cannot reach it`,'Ace',null);
        st.srv.push(sid);R.go(sid,T+AFT+0.1,TQ(st.srv.length-2),lv,{face:face('B')});}
      // la que recibió sale a esperar detrás de 6 y entra la que esperaba
      const w=st.wait;st.rec[j]=w;st.wait=who;R.go(w,T+tf+0.3,spotZ,lv,{face:face('A')});R.go(who,T+tf+(r0?0.8:0.5),TG.WAIT,lv,{face:face('A')});
      lastT=T;
    }
    return lastT;
  }
  const variants=[['short','Serve from 6 m'],['line','Serve from the end line']];
  const groups=[{key:'block',list:[['none','No block'],['middle','Middle reads and blocks']],def:'none'}];   // con o sin central que bloquea
  return {simulate,roles,variants,groups};
}

/* ===== sim-misc.js ===== */
/* ---------- Side-out circuit, Chaos y Cross-court diagonals como simulación ---------- */
const MW=(m,p)=>m?{x:-p.x,z:-p.z}:{x:p.x,z:p.z};
const Fc=s=>s==='A'?Math.PI/2:-Math.PI/2;
/* Side-out circuit: dos grupos a la vez. Cada grupo: armadora, receptora en 5 con otra esperando detrás y 3 sacadoras en el
   otro campo (la que saca, dentro de la pista en 1). Saque (dentro/fuera/difícil) → recepción 0-3 → colocación de dedos o de
   antebrazos → ataque, finta o free ball. Rotación: la atacante va al final de la fila de sacadoras de su grupo; la que espera
   entra; la que saca va a esperar detrás de la zona 5 de su campo (para el otro grupo). */
function SimSideOut(b){
  const S=ROLEIDS('S'),rest=IDS.filter(id=>!S.includes(id)),roles={};S.forEach(id=>roles[id]='S');
  // variantes (revisión de Nadir, 8-dic): lanzamiento a dos manos como un saque de banda de fútbol (lento y siempre dentro),
  // saque flotante, o remate de pie desde dentro de la pista (más fuerte y más difícil de recibir)
  const SVK=b.svk||((b.vsel&&b.vsel.serve)==='bounce'?'throw':'float');
  const STAND={x:4.6,z:-3.0};   // desde dónde remata de pie la que lanza (en su campo, a 4,6 m de la red)
  // grupo 0 recibe en A (sacan desde B), grupo 1 recibe en B
  const G=[{R:'A',m:false,set:S[0],rec:rest[0],wait:[rest[1]],line:[rest[2],rest[3],rest[4]]},{R:'B',m:true,set:S[1],rec:rest[5],wait:[rest[6]],line:[rest[7],rest[8],rest[9]]}];
  const RS={x:-6.9,z:-3.0},SS={x:-1.5,z:-0.9},WS=i=>({x:-10.1-0.6*i,z:-3.0}),SV={x:7.4,z:-3.0},LN=i=>({x:10.1+0.6*i,z:-3.0+0.5*i});
  const AP={open:{x:-5.0,z:-4.8},jump:{x:-2.6,z:-3.95},air:{x:-1.9,z:-3.7},land:{x:-1.4,z:-3.5}};
  const P=(g,p)=>MW(g.m,p);
  let started=false;const LASTP={};
  function simulate(){
    const lv=LVL[LEVEL],R=Rec();
    for(const g of G){const put=(id,p,f)=>{const q=started&&LASTP[id]?LASTP[id]:p;R.P[id]={...q,face:f,t:0};R.key(id,0,'ready',q,{face:f});};
      const fr=Fc(g.R),fy=Fc(g.R==='A'?'B':'A');put(g.set,P(g,SS),fr);put(g.rec,P(g,RS),fr);g.wait.forEach((id,i)=>put(id,P(g,WS(i)),fr));g.line.forEach((id,i)=>put(id,P(g,i===0?SV:LN(i-1)),fy));}
    R.P.C={x:-0.5,z:6.0,face:Math.PI,t:0};R.key('C',0,'stand',R.P.C,{face:Math.PI});
    started=true;let last=0;
    for(let k=0;k<20;k++){const g=G[k%2],T=1.8+k*3.4;last=cycle(R,lv,g,T,k);}
    let end=last+3;for(const id in R.P)end=Math.max(end,R.P[id].t+0.2);
    for(const id in R.P){R.hold(id,end);LASTP[id]={x:R.P[id].x,z:R.P[id].z};}
    return R.result(end);
  }
  function cycle(R,lv,g,T,k){
    const srv=g.line[0],sp=P(g,SV),rec=g.rec,set=g.set;
    if(!srv||!rec)return T;   // fila vacía: este grupo se salta el turno
    const sp2=SVK==='standing'?P(g,STAND):sp;
    R.go(srv,T-2.2,sp2,lv,{face:Fc(g.R==='A'?'B':'A')});
    const aim=R.P[rec],out=SVK==='throw'?{kind:'in',p:{x:aim.x+gss()*0.5,z:clamp(aim.z+gss()*0.6,-4.4,4.4)}}:serveOutcome({...lv,inP:lv.inP+(SVK==='standing'?-0.03:0.04)},{x:aim.x,z:aim.z},g.R);
    const hard=SVK==='throw'?false:Math.random()<(SVK==='standing'?0.55:0.3);
    // cómo sale el balón según la variante
    const launch=(to,tf)=>SVK==='throw'?throwBall(R,srv,T,sp2,to,tf,'two'):SVK==='standing'?standingSpike(R,srv,T,sp2,to,tf):serveBall(R,srv,T,sp2,to,tf);
    R.ev(T,'hit',srv,`${NAME(srv)} ${SVK==='throw'?'throws':SVK==='standing'?'spikes':'serves'}${hard?' hard':''}`,SVK==='throw'?'Two-hand throw-in':SVK==='standing'?'Standing spike':'Float serve',null);
    // la que saca va a esperar detrás de la zona 5 de su campo (para el otro grupo)
    const other=G.find(x=>x!==g);
    const after=()=>{g.line.shift();other.wait.push(srv);R.go(srv,T+SVT().after+0.1,P(other,WS(other.wait.length-1)),lv,{face:Fc(other.R)});
      g.line.forEach((id,i)=>R.go(id,Math.max(R.P[id].t,T+0.8),P(g,i===0?SV:LN(i-1)),lv,{face:Fc(g.R==='A'?'B':'A')}));};
    // saque fallado o ace: la que saca vuelve al final de su fila
    const rotLine=()=>{g.line.push(g.line.shift());g.line.forEach((id,i)=>R.go(id,Math.max(R.P[id].t,T+SVT().after+0.1),P(g,i===0?SV:LN(i-1)),lv,{face:Fc(g.R==='A'?'B':'A')}));};
    if(out.kind!=='in'){const tg=out.kind==='net'?{x:out.p.x,y:1.6,z:out.p.z}:{x:out.p.x,y:BR,z:out.p.z};const {c}=launch(tg,out.kind==='net'?0.9:1.3);R.vanish(c,T+2.2,tg);rotLine();
      R.ev(T+1,'coach',null,`Serve ${out.kind==='net'?'into the net':'long'}`,'Next server',null);return T;}
    const land={x:out.p.x,z:out.p.z},tf=SVK==='throw'?1.6:SVK==='standing'?(hard?0.85:1.0):hard?1.05:1.35,pp=R.P[rec],need=moveTime(Math.max(0,d2(pp,land)-0.45),lv),av=tf-rnd(...lv.react)-0.1;
    const reach=need<=av;const {c}=launch(reach?{...land,y:0.72}:{...land,y:BR},tf);
    if(!reach){R.vanish(c,T+tf+1.2,{...land,y:BR});R.ev(T+tf,'dig',rec,`Ace: ${NAME(rec)} cannot reach it`,'',null);rotLine();return T;}
    after();
    const stand={x:land.x-(g.m?-1:1)*0.45,z:land.z},SP=P(g,SS);R.go(rec,T+0.25,stand,lv,{T:Math.max(0.25,Math.min(av,need+0.1)),face:Fc(g.R)});
    const e=lv.passErr*(0.5+d2(pp,land)*0.25)*(hard?1.4:1)*(Math.random()<lv.skill?1:2),pt={x:SP.x+gss()*e*0.5,y:2.1,z:SP.z+gss()*e},off=d2(pt,SP),q=off<0.6?3:off<1.5?2:off<2.8?1:0;
    R.gest(rec,T+tf,'dig',Math.atan2(SP.x-stand.x,SP.z-stand.z));
    R.ev(T+tf,'dig',rec,`${NAME(rec)}: pass ${q}`,['Shanked','Poor: forearm set','Good','Perfect'][q],null);
    const cp={...land,y:0.72},tS=T+tf+(CLEAN?1.65:1.5);   // modo limpio: un poco más de tiempo para ir a por la carrera
    // la que espera entra en cuanto la receptora va a atacar
    const nw=g.wait.shift();
    if(q===0){const fl={x:pt.x,y:BR,z:pt.z};R.fly(c,T+tf,cp,tS,fl);R.vanish(c,tS+1,fl);
      if(nw)g.wait.unshift(nw);return T;}
    const ts=R.go(set,T+tf,{x:pt.x+(g.m?0.2:-0.2),z:pt.z},lv,{face:Fc(g.R)});R.fly(c,T+tf,cp,tS,pt);
    const Pa={open:P(g,AP.open),jump:P(g,AP.jump),air:P(g,AP.air),land:P(g,AP.land)},bump=q<=1;
    const tH=tS+(CLEAN?1.45:1.35),cpH={x:Pa.air.x+(g.m?0.3:-0.3),y:2.75,z:Pa.air.z+gss()*(bump?0.6:0.2)};
    R.gest(set,tS,bump?'dig':'set',Math.atan2(Pa.air.x-pt.x,Pa.air.z-pt.z));R.fly(c,tS,pt,tH,cpH);
    R.ev(tS,'set',set,`${NAME(set)} ${bump?'bump-sets':'sets'} to 4`,'',null);
    const setQ=bump?Math.random()<0.5?0:1:1,act=setQ===0?(Math.random()<0.5?'free':'tip'):(Math.random()<0.12?'tip':'hit');
    if(act==='free'){const tp={x:pt.x,z:pt.z};R.go(rec,T+tf+0.5,{x:-(g.m?-1:1)*4.0,z:Pa.air.z},lv);R.gest(rec,tH,'dig',Fc(g.R));
      const to={x:(g.m?-1:1)*5.5,y:BR,z:gss()*2};R.chs[c].pop();R.fly(c,tS,pt,tH,{x:R.P[rec].x,y:0.8,z:R.P[rec].z});R.fly(c,tH,{x:R.P[rec].x,y:0.8,z:R.P[rec].z},tH+1.6,to);R.vanish(c,tH+2.6,to);
      R.ev(tH,'hit',rec,`${NAME(rec)}: free ball`,'The set was too far off the net',null);}
    else{jumpKeys(R,rec,tH,Pa,act);const to={x:(g.m?-1:1)*rnd(3.5,7.5),y:BR,z:gss()*2.5};R.fly(c,tH,cpH,tH+(act==='tip'?0.9:0.6),to);R.vanish(c,tH+2,to);
      R.ev(tH,'hit',rec,`${NAME(rec)} ${act==='tip'?'tips':'attacks'} from 4`,'',null);}
    // rotación: la atacante al final de la fila de sacadoras de su grupo; entra la que esperaba
    if(nw){g.rec=nw;R.go(nw,T+tf+0.4,P(g,RS),lv,{face:Fc(g.R)});g.wait.forEach((id,i)=>R.go(id,Math.max(R.P[id].t,T+tf+0.8),P(g,WS(i)),lv,{face:Fc(g.R)}));
      g.line.push(rec);R.go(rec,R.P[rec].t+0.2,P(g,LN(g.line.length-2)),lv,{face:Fc(g.R==='A'?'B':'A')});}
    else R.go(rec,R.P[rec].t+0.2,P(g,RS),lv,{face:Fc(g.R)});   // si aún no ha llegado nadie a esperar, repite
    R.go(set,tS+0.5,P(g,SS),lv,{face:Fc(g.R)});
    return T;
  }
  return {simulate,roles,variants:[['throw','Two-hand throw-in'],['float','Float serve'],['standing','Standing spike']],variantKey:'svk',variantDefault:SVK};
}
/* Chaos: 4 por campo y 2 esperando junto a cada campo; 3 toques de 3 jugadoras distintas y al otro campo.
   Después de tocar, la jugadora rodea el cono y va a la fila; entra la primera de la fila. */
function SimChaos(b,ctx){
  // variantes (revisión de Nadir, 8-dic): solo antebrazos, solo dedos, o remate de pie (sin salto) al tercer toque
  const v=b.variant==='tip'?'forearm':b.variant||'forearm',TOUCH={forearm:['dig','dig','dig'],fingers:['set','set','set'],spike:['dig','set','spike']}[v];
  const SPOT={FL:{x:-2.3,z:-2.8},FR:{x:-2.3,z:2.8},BL:{x:-6.4,z:-2.8},BR:{x:-6.4,z:2.8}},KS=Object.keys(SPOT);
  const LS=i=>({x:-5.6-0.95*i,z:6.3}),CONE={x:-4.2,z:5.5};
  const st={A:{at:{},wait:[]},B:{at:{},wait:[]}};
  KS.forEach((k,i)=>{st.A.at[k]=IDS[i];st.B.at[k]=IDS[6+i];});st.A.wait=[IDS[4],IDS[5]];st.B.wait=[IDS[10],IDS[11]];
  const W=(s,p)=>MW(s==='B',p);let started=false;const LASTP={};
  for(const s of ['A','B']){const c=new THREE.Mesh(new THREE.ConeGeometry(0.16,0.42,16),mat('#F28C28'));const p=W(s,CONE);c.position.set(p.x,0.21,p.z);ctx.prop(c);}
  function simulate(){
    const lv=LVL[LEVEL],R=Rec();
    for(const s of ['A','B']){for(const k of KS){const id=st[s].at[k],p=started?LASTP[id]:W(s,SPOT[k]);R.P[id]={...p,face:Fc(s),t:0};R.key(id,0,'ready',p,{face:Fc(s)});}
      st[s].wait.forEach((id,i)=>{const p=started?LASTP[id]:W(s,LS(i));R.P[id]={...p,face:Fc(s),t:0};R.key(id,0,'stand',p,{face:Fc(s)});});}
    const COACH={x:-1.3,z:6.7};R.P.C={...COACH,face:Math.PI,t:0};R.key('C',0,'stand',COACH,{face:Math.PI});started=true;
    let t=1.2,side='A',c=R.ball(0);
    // el entrenador lanza un free ball al campo A
    const free=(t0,s)=>{const cp=R.P.C,hand={x:cp.x,y:1.4,z:cp.z};c=R.ball(t0);R.appear(c,t0,hand);R.chs[c].push({t0:t0,t1:t0+0.6,p0:hand,p1:hand,h:0});R.gest('C',t0+0.6,'throw2',Math.atan2(-4,-6));
      R.ev(t0+0.6,'coach','C','The coach throws a free ball',`Court ${s}`,null);return {t:t0+2.1,from:{x:cp.x,y:1.9,z:cp.z},tf:t0+0.6};};
    let inc=free(t,side);
    while(inc.t<75){
      let ok=true;const used=[];let from=inc.from,tf=inc.tf;
      for(let n=0;n<3;n++){
        const avail=KS.filter(k=>!used.includes(st[side].at[k])&&R.P[st[side].at[k]].t<inc.t-0.6);
        if(!avail.length){ok=false;break;}
        const kk=n===0?avail.sort((a,b2)=>d2(R.P[st[side].at[a]],from)-d2(R.P[st[side].at[b2]],from))[0]:pick(avail.filter(k=>n<2||true));
        const id=st[side].at[kk],p=R.P[id],gest=TOUCH[n],cpY={dig:0.72,set:2.1,spike:2.3}[gest];
        const at={x:p.x+gss()*0.3,y:cpY,z:p.z+gss()*0.3};R.fly(c,tf,from,inc.t,at);
        if(Math.random()>lv.skill){const fl={x:at.x+gss(),y:BR,z:at.z+gss()};R.chs[c].pop();R.fly(c,tf,from,inc.t,fl);R.vanish(c,inc.t+1.2,fl);R.ev(inc.t,'dig',id,`${NAME(id)} misses`,'Ball down: new free ball',null);ok=false;break;}
        // el remate es de pie, sin salto
        if(gest==='spike'){for(const [dt,ps] of CORE.shit)R.key(id,inc.t+dt,ps,p,{face:Fc(side)});R.P[id]={...p,face:Fc(side),t:inc.t+0.6};}
        else R.gest(id,inc.t,gest,Fc(side));
        R.ev(inc.t,gest==='spike'?'hit':gest==='set'?'set':'dig',id,`${NAME(id)}: ${{dig:'forearm pass',set:'finger pass',spike:'standing spike'}[gest]}`,n===2?'Over the net · then around the cone':'Then around the cone',null);
        used.push(id);
        // rodea el cono y va al final de la fila; entra la primera de la fila
        const cone=W(side,CONE),wq=st[side].wait,nx=wq.shift();wq.push(id);st[side].at[kk]=nx;
        R.go(id,inc.t+0.35,{x:cone.x+0.5*(side==='A'?1:-1),z:cone.z},lv);R.go(id,R.P[id].t,W(side,LS(wq.length-1)),lv,{face:Fc(side)});
        R.go(nx,inc.t+0.3,W(side,SPOT[kk]),lv,{face:Fc(side)});
        wq.forEach((m,i)=>{if(m!==id)R.go(m,Math.max(R.P[m].t,inc.t+0.5),W(side,LS(i)),lv,{face:Fc(side)});});
        from=at;tf=inc.t;
        if(n<2){const nxk=KS.filter(k=>!used.includes(st[side].at[k]));const tg=R.P[st[side].at[pick(nxk)]];inc={t:inc.t+(n===0?1.7:1.5),from:at,tf:inc.t,to:tg};}
        else{const os=side==='A'?'B':'A',tgk=pick(KS),tg=R.P[st[os].at[tgk]];side=os;inc={t:inc.t+({dig:1.7,set:1.5,spike:0.95}[gest]),from:at,tf:inc.t};}
        from=at;tf=at===from?tf:tf;
      }
      if(!ok){inc=free(inc.t+1.6,side='A');}
    }
    let end=inc.t+1;for(const id in R.P)end=Math.max(end,R.P[id].t+0.2);
    for(const id in R.P){R.hold(id,end);LASTP[id]={x:R.P[id].x,z:R.P[id].z};}
    return R.result(end);
  }
  return {simulate,roles:{},variants:[['forearm','Forearm only'],['fingers','Fingers only'],['spike','Spike (no jump)']]};
}
/* Cross-court diagonals: dos tríos en un campo (y otros dos en el otro). Uno ataca desde 4 en diagonal a la zona 1, donde defiende
   el otro; ese trío defiende, coloca y ataca desde 2 en diagonal a la 5, adonde ha bajado el primero. Ataque controlado, sin salto. */
function SimCross(b){
  const VTX={x:-9,z:4.5},DG=Math.SQRT1_2;
  const SLOT=[{x:VTX.x+DG+0.6,z:VTX.z-DG-0.6},{x:VTX.x+DG+0.6,z:VTX.z-DG-1.7},{x:VTX.x+DG+1.7,z:VTX.z-DG-0.6}];
  const HIT={x:-2.1,z:3.1},SETP={x:-4.9,z:1.6};
  const groups=[{m:false,tr:{A:IDS.slice(0,3),B:IDS.slice(3,6)}},{m:true,tr:{A:IDS.slice(6,9),B:IDS.slice(9,12)}}];
  const Z=(g,X,p)=>{const q={x:p.x,z:X==='A'?-p.z:p.z};return MW(g.m,q);};
  let started=false;const LASTP={};
  function simulate(){
    const lv=LVL[LEVEL],R=Rec();
    for(const g of groups){g.tr.A.forEach((id,i)=>{const p=started?LASTP[id]:Z(g,'A',i===0?HIT:{x:-3.6,z:2.0+i*0.9});R.P[id]={...p,face:g.m?-Math.PI/2:Math.PI/2,t:0};R.key(id,0,'ready',p,{face:R.P[id].face});});
      g.tr.B.forEach((id,i)=>{const p=started?LASTP[id]:Z(g,'B',SLOT[i]);R.P[id]={...p,face:g.m?-Math.PI/2:Math.PI/2,t:0};R.key(id,0,'ready',p,{face:R.P[id].face});});}
    R.P.C={x:-0.4,z:6.0,face:Math.PI,t:0};R.key('C',0,'stand',R.P.C,{face:Math.PI});started=true;
    for(const g of groups)run(R,lv,g);
    let end=0;for(const id in R.P)end=Math.max(end,R.P[id].t+0.2);
    for(const id in R.P){R.hold(id,end);LASTP[id]={x:R.P[id].x,z:R.P[id].z};}
    return R.result(end);
  }
  function run(R,lv,g){
    let X='A',t=1.4+(g.m?1.6:0),c=R.ball(0);const f=g.m?-Math.PI/2:Math.PI/2;
    // empieza la atacante del trío A con un autolanzamiento
    let hitter=g.tr.A[0];const hp=Z(g,'A',HIT),hand={x:hp.x,y:1.3,z:hp.z};R.appear(c,t,hand);R.chs[c].push({t0:t,t1:t+0.6,p0:hand,p1:hand,h:0});
    R.key(hitter,t+0.3,'toss',hp,{face:f});R.fly(c,t+0.6,hand,t+1.3,{...hand,y:2.25});t+=1.3;
    let n=0;
    while(t<70){
      const Y=X==='A'?'B':'A',def=g.tr[Y];
      // ataque controlado en diagonal a la zona de defensa del otro trío
      const hP=R.P[hitter],cp={x:hP.x,y:2.25,z:hP.z};R.gest(hitter,t,'hit',Math.atan2(Z(g,Y,SLOT[0]).x-hP.x,Z(g,Y,SLOT[0]).z-hP.z));
      const tgt={...Z(g,Y,{x:-7.4+gss()*0.8*(LVL[LEVEL].err),z:3.0+gss()*0.8*LVL[LEVEL].err})};
      R.ev(t,'hit',hitter,`${NAME(hitter)} attacks cross-court`,`Trio ${X} ${X==='A'?'goes down from 4 to 5':'goes back from 2 to 1'}`,null);
      // el trío que ataca baja a defender
      g.tr[X].forEach((id,i)=>R.go(id,Math.max(R.P[id].t,t+0.4),Z(g,X,SLOT[i]),lv,{face:f}));
      const digger=def.slice().sort((a,b2)=>d2(R.P[a],tgt)-d2(R.P[b2],tgt))[0],tD=t+0.75,need=moveTime(Math.max(0,d2(R.P[digger],tgt)-0.5),lv);
      if(need>0.7||Math.random()>lv.skill){const fl={...tgt,y:BR};R.fly(c,t,cp,tD,fl);const q2=R.roll(c,tD,fl);R.vanish(c,tD+1.2,q2);R.ev(tD,'dig',digger,`${NAME(digger)} cannot dig it`,'Restart: self-toss',null);
        // reinicia la que tenga que atacar del trío que defendía
        t=tD+1.8;X=Y;hitter=digger;const p2=Z(g,X,HIT);R.go(hitter,tD+0.2,p2,lv,{face:f});t=Math.max(t,R.P[hitter].t+0.3);const h2={x:p2.x,y:1.3,z:p2.z};c=R.ball(t);R.appear(c,t,h2);R.chs[c].push({t0:t,t1:t+0.6,p0:h2,p1:h2,h:0});R.key(hitter,t+0.3,'toss',p2,{face:f});R.fly(c,t+0.6,h2,t+1.3,{...h2,y:2.25});t+=1.3;continue;}
      const ds={x:tgt.x,z:tgt.z};R.go(digger,t+0.1,ds,lv,{T:Math.max(0.2,need),face:f});const cpD={...tgt,y:0.72};R.fly(c,t,cp,tD,cpD);R.gest(digger,tD,'dig',f);
      const others=def.filter(id=>id!==digger),setter=others.sort((a,b2)=>d2(R.P[a],Z(g,Y,SETP))-d2(R.P[b2],Z(g,Y,SETP)))[0],att=others.find(id=>id!==setter);
      const sp=Z(g,Y,SETP),tS=tD+1.5;R.go(setter,t+0.2,sp,lv,{face:f});const pS={...sp,y:2.1};R.fly(c,tD,cpD,tS,pS);R.gest(setter,tS,'set',f);
      const hp2=Z(g,Y,HIT);R.go(att,t+0.3,hp2,lv,{face:f});const tH=tS+1.2;R.fly(c,tS,pS,tH,{...hp2,y:2.25});
      R.ev(tD,'dig',digger,`${NAME(digger)} digs`,`${NAME(setter)} sets · ${NAME(att)} attacks from ${Y==='A'?4:2}`,null);
      R.go(digger,tD+0.4,{x:(R.P[digger].x+hp2.x)/2,z:(R.P[digger].z+hp2.z)/2},lv,{face:f});
      t=tH;X=Y;hitter=att;n++;
    }
    R.vanish(c,t+0.5,{x:0,y:BR,z:0});
  }
  return {simulate,roles:{}};
}

/* ===== sim-pss.js ===== */
/* ---------- Pass, set, spike (8-dic, por roles, sin bloqueo y sin defensa) ----------
   Campo A: dos líberos y una punta reciben en 1, 6 y 5; la armadora coloca entre 2 y 3.
   Base: las otras puntas esperan en 4 y atacan por turnos; después de atacar vuelven al final de la fila de 4.
         Sacan las demás (la otra armadora, las dos opuestas y las dos centrales) desde el otro campo, una tras otra.
   Middles and opposites (mo, revisión de Nadir, 8-dic): las mismas 3 receptoras; las puntas se van a sacar y atacan dos
         centrales (por 3) y dos opuestas (por 2), por turnos. La que va a atacar espera en su zona para empezar la carrera;
         la otra de su puesto espera fuera de la pista, y después de atacar vuelve a esa espera.
   En la plantilla del simulador no hay opuestas: hacen de opuestas las dos últimas puntas (respuesta de Nadir, 8-dic). */
function SimPassSetSpike(b){
  const V=b.variant||'base',S=ROLEIDS('S'),L=ROLEIDS('L'),M=ROLEIDS('M'),O=ROLEIDS('O');
  const roles={};S.forEach(id=>roles[id]='S');L.forEach(id=>roles[id]='L');M.forEach(id=>roles[id]='M');
  const OPP=[O[4],O[5]],ZONE=id=>M.includes(id)?'3':OPP.includes(id)?'2':'4';   // desde dónde ataca cada una
  const REC=[L[0],O[0],L[1]],SET=S[0];
  const RP=[{x:-7.0,z:2.8},{x:-7.4,z:0},{x:-7.0,z:-2.8}];                    // receptoras en 1, 6 y 5
  const SS={x:-1.2,z:0.6};                                                     // armadora
  const SV={x:9.3,z:0},LN=i=>({x:10.0+0.6*i,z:-1.2-0.5*i});                   // la que saca y su fila
  // carrera de ataque por zona (campo A) y dónde espera cada una
  const AP={'4':{open:{x:-5.0,z:-4.8},jump:{x:-2.6,z:-3.95},air:{x:-1.9,z:-3.7},land:{x:-1.4,z:-3.5}},
            '2':{open:{x:-5.0,z:4.8},jump:{x:-2.6,z:3.95},air:{x:-1.9,z:3.7},land:{x:-1.4,z:3.5}},
            '3':{open:{x:-4.4,z:1.6},jump:{x:-2.5,z:0.6},air:{x:-1.85,z:0.35},land:{x:-1.45,z:0.25}}};
  const WP={'4':i=>({x:-5.6-0.6*i,z:-5.4}),'2':i=>({x:-5.6-0.6*i,z:5.4}),'3':i=>({x:-3.6-0.6*i,z:5.7})};
  // en «mo»: la primera de cada puesto espera en el punto de salida de su carrera; las demás, fuera de la pista
  // (las centrales por el lado de 4, las opuestas por el de 2)
  const WO={'3':i=>({x:-3.4-0.6*i,z:-5.5}),'2':i=>({x:-4.6-0.6*i,z:5.5})};
  const FA=Math.PI/2,FB=-Math.PI/2;
  // filas: atacantes (orden de turnos) y sacadoras
  const st={att:[O[1],O[2],O[3]],srv:[S[1],OPP[0],OPP[1],M[0],M[1]]};
  // centrales y opuestas: atacan por turnos (central, opuesta, central, opuesta); sacan la otra armadora y las puntas
  if(V==='mo'){st.att=[M[0],OPP[0],M[1],OPP[1]];st.srv=[S[1],O[1],O[2],O[3]];}
  let started=false;const LASTP={};
  // sitio de espera de cada atacante según su zona y su puesto entre las de esa zona
  const waitPos=id=>{const z=ZONE(id),i=Math.max(0,st.att.filter(x=>ZONE(x)===z).indexOf(id));
    if(V==='mo')return i===0?AP[z].open:WO[z](i-1);return WP[z](i);};
  function placeAll(R,t,lv){
    st.att.forEach(id=>R.go(id,Math.max(R.P[id].t,t),waitPos(id),lv,{face:FA}));
    st.srv.forEach((id,i)=>R.go(id,Math.max(R.P[id].t,t),i===0?SV:LN(i-1),lv,{face:FB}));
  }
  function simulate(){
    const lv=LVL[LEVEL],R=Rec();
    const put=(id,p,f)=>{const q=started&&LASTP[id]?LASTP[id]:p;R.P[id]={...q,face:f,t:0};R.key(id,0,'ready',q,{face:f});};
    REC.forEach((id,i)=>put(id,RP[i],FA));put(SET,SS,FA);
    st.att.forEach(id=>put(id,waitPos(id),FA));st.srv.forEach((id,i)=>put(id,i===0?SV:LN(i-1),FB));
    R.P.C={x:-0.5,z:6.0,face:Math.PI,t:0};R.key('C',0,'stand',R.P.C,{face:Math.PI});
    if(started)placeAll(R,0.1,lv);
    started=true;let last=0,T=2.4;
    for(let k=0;k<12;k++){T=Math.max(T,R.P[st.srv[0]].t+1.0);last=rally(R,lv,T);T+=4.2;}
    let end=last+2.5;for(const id in R.P)end=Math.max(end,R.P[id].t+0.2);
    for(const id in R.P){R.hold(id,end);LASTP[id]={x:R.P[id].x,z:R.P[id].z};}
    return R.result(end);
  }
  function rally(R,lv,T){
    const srv=st.srv[0],ri=Math.floor(Math.random()*3),rec=REC[ri],home=RP[ri];
    R.go(srv,Math.max(R.P[srv].t,T-2.2),SV,lv,{face:FB});
    const out=serveOutcome(lv,{x:home.x,z:home.z},'A');
    R.ev(T,'hit',srv,`${NAME(srv)} serves to ${NAME(rec)}`,'',null);
    st.srv.shift();
    // después de sacar: base, al final de su fila; variación, a esperar para atacar (la armadora vuelve a sacar)
    // después de sacar, al final de su fila (en las dos variantes las que sacan no atacan)
    const afterServe=()=>{st.srv.push(srv);R.go(srv,T+SVT().after+0.1,LN(st.srv.length-2),lv,{face:FB});
      st.srv.forEach((id,i)=>{if(id!==srv)R.go(id,Math.max(R.P[id].t,T+0.8),i===0?SV:LN(i-1),lv,{face:FB});});};
    if(out.kind!=='in'){const tg=out.kind==='net'?{x:out.p.x,y:1.6,z:out.p.z}:{x:out.p.x,y:BR,z:out.p.z};
      const {c}=serveBall(R,srv,T,SV,tg,out.kind==='net'?0.9:1.3);R.vanish(c,T+2.2,tg);afterServe();
      R.ev(T+1,'coach',null,`Serve ${out.kind==='net'?'into the net':'long'}`,'Next server',null);return T+2;}
    const land={x:out.p.x,z:out.p.z},tf=1.3,need=moveTime(Math.max(0,d2(R.P[rec],land)-0.45),lv),av=tf-rnd(...lv.react)-0.1;
    if(need>av){const {c}=serveBall(R,srv,T,SV,{...land,y:BR},tf);R.vanish(c,T+tf+1.2,{...land,y:BR});
      R.ev(T+tf,'dig',rec,`Ace: ${NAME(rec)} cannot reach it`,'',null);afterServe();return T+tf;}
    const cp={...land,y:0.72},{c}=serveBall(R,srv,T,SV,cp,tf);
    // recepción a la armadora
    const stand={x:land.x-0.45,z:land.z};R.go(rec,T+0.25,stand,lv,{T:Math.max(0.25,Math.min(av,need+0.1)),face:FA});
    const e=lv.passErr*(0.5+d2(home,land)*0.25)*(Math.random()<lv.skill?1:2),pt={x:Math.min(-0.7,SS.x+gss()*e*0.5),y:2.1,z:SS.z+gss()*e},off=d2(pt,SS),q=off<0.6?3:off<1.5?2:off<2.8?1:0;
    R.gest(rec,T+tf,'dig',Math.atan2(SS.x-stand.x,SS.z-stand.z));
    R.ev(T+tf,'dig',rec,`${NAME(rec)}: pass ${q}`,['Shanked','Poor: forearm set','Good','Perfect'][q],null);
    afterServe();
    R.go(rec,T+tf+0.6,home,lv,{face:FA});
    const tS=T+tf+1.5;
    if(q===0){const fl={x:pt.x,y:BR,z:pt.z};R.fly(c,T+tf,cp,tS,fl);R.vanish(c,tS+1,fl);return tS;}
    // colocación a la zona de la atacante que toca
    const att=st.att.shift(),z=ZONE(att),A=AP[z];
    R.go(SET,T+tf,{x:pt.x-0.2,z:pt.z},lv,{face:FA});R.fly(c,T+tf,cp,tS,pt);
    const bump=q<=1,tH=tS+(z==='3'?1.0:1.35),cpH={x:A.air.x-0.3,y:2.75,z:A.air.z+gss()*(bump?0.5:0.15)};
    R.gest(SET,tS,bump?'dig':'set',Math.atan2(A.air.x-pt.x,A.air.z-pt.z));R.fly(c,tS,pt,tH,cpH);
    R.ev(tS,'set',SET,`${NAME(SET)} ${bump?'bump-sets':'sets'} to ${z}`,`${NAME(att)} attacks`,null);
    R.go(SET,tS+0.4,SS,lv,{face:FA});
    // ataque sin bloqueo y sin defensa: el balón cae en el otro campo
    jumpKeys(R,att,tH,A,'hit');const to={x:rnd(3.5,8.0),y:BR,z:gss()*2.6};R.fly(c,tH,cpH,tH+0.6,to);R.vanish(c,tH+1.8,to);
    R.ev(tH,'hit',att,`${NAME(att)} attacks from ${z}`,V==='mo'?'Then back to wait outside the court':'Then back to the line at 4',null);
    // vuelve a esperar su turno
    st.att.push(att);R.go(att,R.P[att].t+0.2,waitPos(att),lv,{face:FA});
    st.att.forEach(id=>{if(id!==att)R.go(id,Math.max(R.P[id].t,tH-2.6),waitPos(id),lv,{face:FA});});
    return tH;
  }
  return {simulate,roles,variants:[['base','Outsides'],['mo','Middles and opposites']]};
}

/* ===== sim-svr.js ===== */
/* ---------- Serve vs receive (revisión de Nadir, 8-dic): solo recepción, con marcador a 25 ----------
   Campo A: 4 puntas y 2 líberos; 3 reciben en 1, 6 y 5 y 3 esperan detrás de 6. Después de cada recepción la que ha
   recibido sale a esperar al final de la fila y entra la primera de la fila en su sitio. Campo B: las demás sacan, una tras otra.
   Puntos: recepción perfecta 3 para las receptoras; dentro de la zona de 3 m 2; saque fuera 1 y saque a la red o por
   fuera de la antena 2 para las receptoras; ace 3 y recepción fuera de la zona de 3 m 1 para las sacadoras. A 25.
   El entrenador está junto a la diana de la recepción y recoge el balón. */
function SimServeReceive(b){
  const S=ROLEIDS('S'),L=ROLEIDS('L'),M=ROLEIDS('M'),O=ROLEIDS('O');
  const roles={};L.forEach(id=>roles[id]='L');
  const RP=[{x:-7.0,z:2.8},{x:-7.4,z:0},{x:-7.0,z:-2.8}];          // zonas 1, 6 y 5 del campo A
  const WP=i=>({x:-9.7-0.6*i,z:0});                                  // espera detrás de 6
  const TG={x:-1.4,z:0.8};                                           // diana de la recepción (entre 2 y 3)
  const SV={x:9.3,z:-1.2},LN=i=>({x:10.0+0.6*i,z:1.0+0.5*i});        // la que saca y su fila
  const FA=Math.PI/2,FB=-Math.PI/2;
  const st={on:[O[0],L[0],O[1]],wait:[L[1],O[2],O[3]],srv:[S[0],M[0],O[4],S[1],M[1],O[5]],rec:0,srvPts:0};
  let started=false;const LASTP={};
  const board=()=>[['Receivers',`${st.rec}`],['Servers',`${st.srvPts}`]];
  function simulate(){
    const lv=LVL[LEVEL],R=Rec();
    const put=(id,p,f)=>{const q=started&&LASTP[id]?LASTP[id]:p;R.P[id]={...q,face:f,t:0};R.key(id,0,'ready',q,{face:f});};
    st.on.forEach((id,i)=>put(id,RP[i],FA));st.wait.forEach((id,i)=>put(id,WP(i),FA));st.srv.forEach((id,i)=>put(id,i===0?SV:LN(i-1),FB));
    const CP={x:TG.x+0.3,z:TG.z+0.3};R.P.C={...CP,face:-Math.PI/2,t:0};R.key('C',0,'stand',CP,{face:-Math.PI/2});
    started=true;let T=2.4,last=0;
    for(let k=0;k<14;k++){T=Math.max(T,R.P[st.srv[0]].t+1.0);last=rally(R,lv,T);T+=3.6;}
    let end=last+2.5;for(const id in R.P)end=Math.max(end,R.P[id].t+0.2);
    for(const id in R.P){R.hold(id,end);LASTP[id]={x:R.P[id].x,z:R.P[id].z};}
    return R.result(end);
  }
  // suma puntos y, al llegar a 25, empieza otro set
  function score(R,t,toRec,pts,main,sub){
    if(toRec)st.rec+=pts;else st.srvPts+=pts;
    R.ev(t,toRec?'dig':'hit',null,main,`${sub} · ${pts} point${pts>1?'s':''} for the ${toRec?'receivers':'servers'}`,board());
    if(st.rec>=25||st.srvPts>=25){R.ev(t+1.2,'coach','C',`${st.rec>=25?'Receivers':'Servers'} win the set ${st.rec}–${st.srvPts}`,'New set to 25',board());st.rec=0;st.srvPts=0;}
  }
  function rally(R,lv,T){
    const srv=st.srv.shift(),zi=Math.floor(Math.random()*3),rec=st.on[zi],home=RP[zi];
    R.go(srv,Math.max(R.P[srv].t,T-2.2),SV,lv,{face:FB});
    // después de sacar, al final de la fila
    st.srv.push(srv);R.go(srv,T+SVT().after+0.1,LN(st.srv.length-2),lv,{face:FB});
    st.srv.forEach((id,i)=>{if(id!==srv)R.go(id,Math.max(R.P[id].t,T+0.8),i===0?SV:LN(i-1),lv,{face:FB});});
    const out=serveOutcome(lv,{x:R.P[rec].x,z:R.P[rec].z},'A');
    R.ev(T,'hit',srv,`${NAME(srv)} serves`,'',board());
    if(out.kind!=='in'){const net=out.kind==='net',tg=net?{x:out.p.x,y:1.6,z:out.p.z}:{x:out.p.x,y:BR,z:out.p.z};
      const {c}=serveBall(R,srv,T,SV,tg,net?0.9:1.3);R.vanish(c,T+2.2,tg);
      score(R,T+1.2,true,net?2:1,net?'Serve into the net':'Serve out',net?'Net or outside the antenna':'Long or wide');return T+1.2;}
    const land={x:out.p.x,z:out.p.z},tf=1.3,need=moveTime(Math.max(0,d2(R.P[rec],land)-0.45),lv),av=tf-rnd(...lv.react)-0.1;
    if(need>av){const {c}=serveBall(R,srv,T,SV,{...land,y:BR},tf);R.vanish(c,T+tf+1.2,{...land,y:BR});
      score(R,T+tf,false,3,`Ace: ${NAME(rec)} cannot reach it`,'Ace');rotate(R,lv,zi,T+tf+0.4);return T+tf;}
    const cp={...land,y:0.72},{c}=serveBall(R,srv,T,SV,cp,tf);
    const stand={x:land.x-0.45,z:land.z};R.go(rec,T+0.25,stand,lv,{T:Math.max(0.25,Math.min(av,need+0.1)),face:FA});
    const e=1.1*(0.6+d2(home,land)*0.3)*(Math.random()<lv.skill?1:2.2),pt={x:Math.min(-0.5,TG.x+(Math.random()<0.25?0.4:-1.6)*Math.abs(gss())*e),y:BR,z:clamp(TG.z+gss()*e*1.2,-4.6,4.6)};   // la recepción mala se queda corta (hacia atrás)
    R.gest(rec,T+tf,'dig',Math.atan2(TG.x-stand.x,TG.z-stand.z));
    // el entrenador atrapa la recepción si le llega cerca; si no, el balón cae y se queda
    const tP=T+tf+1.5,perfect=d2(pt,TG)<0.9,in3=Math.abs(pt.x)<=3&&Math.abs(pt.z)<=4.5;
    if(perfect){const hp={...pt,y:1.5};R.fly(c,T+tf,cp,tP,hp);R.hold('C',tP-0.2,'catch');R.vanish(c,tP+0.4,hp);}
    else{R.fly(c,T+tf,cp,tP,pt);const q2=R.roll(c,tP,pt);R.vanish(c,tP+1.2,q2);}
    if(perfect)score(R,T+tf,true,3,`${NAME(rec)}: perfect pass`,'On the target');
    else if(in3)score(R,T+tf,true,2,`${NAME(rec)}: pass inside 3 m`,'Inside the 3 m zone');
    else score(R,T+tf,false,1,`${NAME(rec)}: pass outside 3 m`,'Outside the 3 m zone');
    rotate(R,lv,zi,T+tf+0.4);
    return T+tf+1.5;
  }
  // la que ha recibido sale al final de la fila de espera y entra la primera de la fila en su sitio
  function rotate(R,lv,zi,t){
    const out=st.on[zi],inn=st.wait.shift();st.on[zi]=inn;st.wait.push(out);
    R.go(inn,Math.max(R.P[inn].t,t),RP[zi],lv,{face:FA});
    st.wait.forEach((id,i)=>R.go(id,Math.max(R.P[id].t,t+(id===out?0.2:0.5)),WP(i),lv,{face:FA}));
  }
  return {simulate,roles};
}

/* ===== sim-defense-attack.js ===== */
/* ---------- DiagoDefense y LineDefense: defensa y ataque desde 4 o 2, sin bloqueo ----------
   Dos equipos de 6 que defienden, colocan y atacan; el entrenador empieza cada rally atacando sobre el campo A.
   MODE: '4' o '2' (zona de ataque fija). FORCE: 'diag' o 'line', siempre ese ataque y la defensa ya lo sabe.
   (Viene del simulador del curso sim/defense-attack-sim.html.) */
function DefenseAttackGame(MODE,FORCE){
/* ---------- Simulación del drill «Defensa y ataque desde 4 o 2» ----------
   Igual que el pepper simulado: cada rally se juega primero sin dibujar, se graba con el formato de los drills
   y lo reproduce el motor común (lib/vb-motion.js). Al acabar un rally, el entrenador empieza otro.
   Lo que decide cada una:
   - Defensa: quién coge el balón (la que llega antes) y, al ver la colocación, dónde se coloca; al leer a la atacante, corrige.
   - Armadora: coloca a la zona de la variante (con los dedos o, si el pase es bajo, de antebrazos).
   - Atacante: el golpe de la variante; mira el hueco para decidir si ataca fuerte o controlado.
   - Cobertura: las compañeras se acercan a la atacante cuando salta. */
const S=(s,p)=>s?{x:-p.x,y:p.y,z:-p.z}:{x:p.x,y:p.y,z:p.z};   // campo A; el B es el espejo
const ZP0={'1':{x:-7.0,z:3.2},'2':{x:-3.4,z:3.3},'4':{x:-3.4,z:-3.3},'5':{x:-7.0,z:-3.2},'6':{x:-7.6,z:0.2}};
// formaciones de defensa según desde dónde ataca el otro campo y hacia dónde (las de la animación actual)
const FORM={
  '4:diag':{'4':{x:-4.3,z:-2.6},'5':{x:-7.0,z:-3.2},'6':{x:-7.4,z:-1.6},'1':{x:-5.2,z:3.3}},
  '4:line':{'1':{x:-6.8,z:3.6},'6':{x:-7.4,z:1.6},'4':{x:-3.2,z:-0.1},'5':{x:-7.0,z:-3.2}},
  '2:diag':{'2':{x:-4.3,z:2.6},'1':{x:-7.0,z:3.2},'6':{x:-7.4,z:1.6},'5':{x:-5.2,z:-3.3}},
  '2:line':{'5':{x:-6.8,z:-3.6},'6':{x:-7.4,z:-1.6},'2':{x:-3.2,z:0.1},'1':{x:-7.0,z:3.2}}
};
const R23={x:-1.2,z:1.6}, SP={x:-0.8,z:0.7};                    // armadora: espera entre 2 y 3 · sitio de colocación
// carrera de ataque desde cada zona y camino por fuera de la red hasta el otro campo
const ATK={
  '4':{OPEN:{x:-4.5,z:-4.1},JUMP:{x:-1.8,z:-3.05},AIR:{x:-1.5,z:-3.05},LAND:{x:-1.25,z:-3.05},W:[{x:-1.0,z:-5.9},{x:1.0,z:-5.9},{x:9.4,z:-5.9}]},
  '2':{OPEN:{x:-4.5,z:4.1},JUMP:{x:-1.8,z:3.05},AIR:{x:-1.5,z:3.05},LAND:{x:-1.25,z:3.05},W:[{x:-1.0,z:5.9},{x:1.0,z:5.9},{x:9.4,z:5.9}]}
};
// recorrido: espera → route[0] → … → zona de ataque. Sale quien ataca y avanzan solo las que iban detrás de ella.
const MODES={
  '4':{route:['1','6','4'],atk:['4'],form:FORM,label:'From 4'},
  '2':{route:['6','1','2'],atk:['2'],form:FORM,label:'From 2'}
};
const slot=i=>({x:-10.25-0.8*i,z:0});
const COACH={x:4.6,z:6.4},COACH_HAND={x:4.45,y:1.2,z:6.2},COACH_FACE=Math.atan2(-1,-0.55);
// un punto dado desde la jugadora: lx a su izquierda, y arriba, lz delante
const from=(p,face,[lx,y,lz])=>({x:p.x+lz*Math.sin(face)+lx*Math.cos(face),y,z:p.z+lz*Math.cos(face)-lx*Math.sin(face)});
const AT_DIG=[0,0.8,0.56],AT_SET=[0,2.05,0.2],AT_SETBACK=[0,2.05,0.12],AT_HIT=[-0.22,2.62,0.58],AT_COACH=[-0.22,2.0,0.56];
const COACH_HIT=from(COACH,COACH_FACE,AT_COACH);
const netFace=s=>s?-Math.PI/2:Math.PI/2;
const setFace=s=>s?0:Math.PI;                                    // la armadora siempre mira a 4
// dónde puede ir cada ataque (atacando desde 4 en el campo A; desde 2 se invierte z; el campo B es el espejo)
const SHOT={diag:{x:[5.2,7.8],z:[1.0,3.8],T:[.62,.74]},line:{x:[5.2,7.8],z:[-3.9,-2.2],T:[.62,.74]}};
const SHOTN={diag:'Cross-court',line:'Down the line'};
// niveles: habilidad, error (m), acierto al leer a la atacante, lentitud sobre el tiempo humano y reacción (s)
// ctrl: el ataque del drill es controlado; cuánto se acerca a una defensora en vez de ir al hueco puro
// modo limpio (CLEAN, ver kit.js): sin errores y leyendo siempre bien a la atacante
const LV=CLEAN?{skill:1,err:0,slow:1.0,ctrl:1,react:[.1,.16]}:{skill:.97,err:.15,slow:1.0,ctrl:.9,react:[.1,.16]};
const DIG_REACH=0.55;   // alcance de los brazos al defender (sin moverse)
const MAX_ATTACKS=14;    // un rally muy largo se corta (en Ideal podría no acabar)

const SIDE=['A','B'];
const name=id=>id[0]==='r'?'#'+id.slice(1):id[0]==='L'?'the libero':id[0]==='S'?'the setter':'the coach';
// tiempo humano del motor común con margen: las curvas y los giros del recorrido real cuestan algo más
const moveT=d=>VBM.moveTime(d,d<2.6?'adjust':'run')*1.2;

/* =================== Estado que pasa de un rally al siguiente =================== */
let W;   // {zones:[{zona:id},…], queue:[[ids],[ids]], pos:{id:{x,z}}}
function resetWorld(){
  const r=MODES[MODE].route;W={zones:[{},{}],queue:[[],[]],pos:{}};
  for(const s of [0,1]){
    const ids=[1,2,3,4].map(i=>'r'+(i+4*s));
    W.zones[s][r[2]]=ids[0];W.zones[s][r[1]]=ids[1];W.zones[s][r[0]]=ids[2];W.queue[s]=[ids[3]];
    for(const z of r)W.pos[W.zones[s][z]]=S(s,ZP0[z]);
    W.pos[ids[3]]=S(s,slot(0));W.pos['S'+s]=S(s,R23);W.pos['L'+s]=S(s,ZP0['5']);
  }
  W.pos.C=COACH;
}

/* =================== 1. Simular un rally =================== */
let Rr,bs;   // rally en curso · vuelo actual del balón {t0,p0,v}
function key(id,t,pose,p,o={}){Rr.key(id,t,pose,p,{y:o.y,walk:o.walk,face:o.face,j:o.j});}
function cutAfter(id,t){Rr.tracks[id]=(Rr.tracks[id]||[]).filter(k=>k.t<=t+1e-3);}
function trackPos(id,t){
  const ks=(Rr.tracks[id]||[]).slice().sort((a,b)=>a.t-b.t);
  if(!ks.length)return W.pos[id];if(t<=ks[0].t)return ks[0];
  for(let i=1;i<ks.length;i++)if(ks[i].t>=t){const a=ks[i-1],b=ks[i],u=clamp((t-a.t)/Math.max(1e-6,b.t-a.t),0,1);return mix(a,b,u*u*(3-2*u));}
  return ks[ks.length-1];
}
const lastT=id=>Math.max(0,...(Rr.tracks[id]||[]).map(k=>k.t));
// hasta dónde llega una persona en T segundos yendo de a a b (si no le da tiempo, se queda corta)
function reach(a,b,T){const D=d2(a,b);if(moveT(D)*LV.slow<=T)return{p:b,full:true};
  let lo=0,hi=D;for(let i=0;i<18;i++){const m=(lo+hi)/2;if(moveT(m)*LV.slow<=T)lo=m;else hi=m;}return{p:mix(a,b,lo/D),full:false};}
// ir de donde esté a p, saliendo en t0 (llega cuando le dé tiempo a una persona)
function goTo(id,t0,p,pose='ready',o={}){const a=trackPos(id,t0),d=d2(a,p);key(id,t0,'ready',a,{face:o.face});
  const t1=t0+Math.max(0.25,moveT(d)*1.05);key(id,t1,pose,p,{walk:d>=2.6,face:o.face});return t1;}

/* balón: tiro parabólico */
function launch(t0,p0,p1,T){bs={t0,p0,v:{x:(p1.x-p0.x)/T,y:(p1.y-p0.y+0.5*GRAV*T*T)/T,z:(p1.z-p0.z)/T}};}
function ballAt(t){const s=t-bs.t0;return{x:bs.p0.x+bs.v.x*s,y:bs.p0.y+bs.v.y*s-0.5*GRAV*s*s,z:bs.p0.z+bs.v.z*s};}
function timeAtHeight(h){const dy=bs.p0.y-h,vy=bs.v.y,disc=vy*vy+2*GRAV*dy;if(disc<0)return null;return bs.t0+(vy+Math.sqrt(disc))/GRAV;}
function flight(t1){const t0=bs.t0,T=t1-t0;if(T<0.02)return;const a=ballAt(t0),b=ballAt(t1);
  Rr.chs[0].push({t0,t1,p0:a,p1:{...b,y:Math.max(BR,b.y)},h:GRAV*T*T/8});}
function ev(t,kind,actor,main,sub,count){if(count)Rr.contacts++;Rr.events.push({t,kind,actor,main,sub,n:count?Rr.contacts:null,info:Rr.info});Rr.info=null;}
const onCourt=s=>Object.values(W.zones[s]).concat('L'+s);
const zoneOf=(s,id)=>id[0]==='L'?'5':Object.keys(W.zones[s]).find(z=>W.zones[s][z]===id);
const busy={};   // jugadoras que aún están cambiando de sitio en la rotación

function simulateRally(){
  Rr=Object.assign(Rec(),{contacts:0,attacks:0,end:null,info:null});Rr.chs[0]=[];
  for(const k in busy)delete busy[k];
  for(const id in W.pos){const q=W.queue[0].includes(id)||W.queue[1].includes(id);key(id,0,q||id==='C'?'stand':'ready',W.pos[id],id==='C'?{face:COACH_FACE}:{});}
  // el entrenador ataca sobre el campo A desde fuera del campo B
  for(const [t,p] of [[0.5,'stand'],[0.75,'toss'],[1.02,'cload'],[1.2,'chit'],[1.42,'cfollow'],[1.9,'stand']])key('C',t,p,COACH,{face:COACH_FACE});
  Rr.chs[0].push({t0:0.72,t1:1.2,p0:COACH_HAND,p1:COACH_HIT,h:0.45});
  {const ids=onCourt(0),p=W.pos[ids[Math.floor(Math.random()*ids.length)]];   // ataca hacia una de las defensoras
   launch(1.2,COACH_HIT,{x:clamp(p.x+rnd(-0.3,0.6),-8.6,-1.5),y:BR,z:clamp(p.z+rnd(-0.6,0.6),-4.2,4.2)},0.95);}
  ev(1.2,'coach','C','The coach attacks onto court A','From outside court B. Only to start the rally.');
  defend(0,1.2,{hard:true});
  // fin: todas se quedan donde están; el siguiente rally empieza desde ahí
  rebalance(Rr.end+1.0);
  const tEnd=Rr.end+2.2,total=Math.max(tEnd,...Object.keys(Rr.tracks).map(lastT))+0.3;
  for(const id in Rr.tracks){const p=trackPos(id,total);key(id,total,lastPose(id),p);W.pos[id]={x:p.x,z:p.z};}
  for(const id in Rr.tracks){const tr=Rr.tracks[id];tr.sort((a,b)=>a.t-b.t);for(let i=1;i<tr.length;i++)if(tr[i].t<=tr[i-1].t+1e-3)tr[i].t=tr[i-1].t+2e-3;}
  return Rr.result(total);
}
// Entre rallies: si a un campo le falta una jugadora (o una fila tiene dos más que la otra), una pasa al otro campo
// andando por fuera de la red, por el poste del lado de la zona 4 del campo A
function walkAcross(id,t0,to){
  const a=trackPos(id,t0),zs=-5.9,pts=[{x:a.x,z:zs},{x:to.x,z:zs},to];let t=Math.max(t0,lastT(id)),prev=a;
  key(id,t,'stand',a);for(const p of pts){t+=Math.max(0.3,d2(prev,p)/2.2);key(id,t,'jog',p,{walk:true});prev=p;}
  key(id,t+0.3,'ready',to);return t+0.3;
}
function rebalance(t0){
  const route=MODES[MODE].route;
  for(const s of [0,1]){
    for(const z of route){if(W.zones[s][z])continue;
      const q=W.queue[s].length?W.queue[s]:W.queue[1-s];if(!q.length)continue;
      const id=q.shift(),to=S(s,ZP0[z]);W.zones[s][z]=id;
      if(q===W.queue[s])goTo(id,Math.max(t0,lastT(id)),to);else walkAcross(id,t0,to);}
  }
  const [a,b]=W.queue;
  if(Math.abs(a.length-b.length)>=2){const from=a.length>b.length?0:1,id=W.queue[from].pop(),to=1-from;
    walkAcross(id,t0,S(to,slot(W.queue[to].length)));W.queue[to].push(id);}
  for(const s of [0,1])W.queue[s].forEach((id,k)=>{const p=S(s,slot(k)),tq=Math.max(t0,lastT(id));if(d2(trackPos(id,tq),p)>0.05)key(id,tq+Math.max(0.6,d2(trackPos(id,tq),p)/1.5),'stand',p,{walk:true});});
}
function lastPose(id){if(id==='C')return'stand';return W.queue[0].includes(id)||W.queue[1].includes(id)?'stand':'ready';}
// el balón cae: se graba el vuelo hasta el suelo y termina el rally
function ballDown(main,sub){const tl=timeAtHeight(BR);flight(tl);ev(tl,'down',null,main,sub);Rr.end=tl;}

/* ---------- Defender: quién coge el balón ---------- */
function defend(s,tH,inc){
  const team=onCourt(s).filter(id=>!(busy[id]>tH));
  // todas quietas y un pequeño paso de ajuste cuando golpea la otra
  for(const id of team){const p=trackPos(id,tH-0.08);cutAfter(id,tH-0.08);key(id,tH-0.08,'ready',p);key(id,tH+0.07,'split',p,{y:0.06});key(id,tH+0.2,'ready',p);}
  // ¿va fuera? si está claro, la dejan caer
  const tl=timeAtHeight(BR),pl=ballAt(tl),out=Math.max(Math.abs(pl.x)-9,Math.abs(pl.z)-4.5);
  if(out>0&&(out>0.3||Math.random()<LV.skill)){ballDown('Out',`Court ${SIDE[s]} lets it go: the ball lands out`);return;}
  // la que llega antes (con su reacción) es la que defiende
  const tc=timeAtHeight(AT_DIG[1]),b=ballAt(tc),sp=S(s,SP);
  let best=null;
  for(const id of team){
    const p=trackPos(id,tH),react=rnd(...LV.react);
    const a=Math.atan2(bs.p0.x-b.x,bs.p0.z-b.z),f=a+0.35*wrapA(Math.atan2(sp.x-b.x,sp.z-b.z)-a);
    const stand={x:b.x-Math.sin(f)*AT_DIG[2],z:b.z-Math.cos(f)*AT_DIG[2]};
    const margin=moveT(Math.max(0,d2(p,stand)-DIG_REACH))*LV.slow-(tc-0.14-tH-react);
    if(!best||margin<best.margin)best={id,p,stand,f,react,margin};
  }
  if(!best||best.margin>0.35){
    const near=team.map(id=>({id,d:d2(trackPos(id,tH),pl)})).sort((a,b)=>a.d-b.d);
    ballDown('Ball down',near.length>1?`It lands between ${name(near[0].id)} and ${name(near[1].id)}`:'Nobody gets there');return;}
  const id=best.id,go=tH+best.react;
  // se mueve lo justo: hasta tener el balón al alcance de los brazos
  const dd=d2(best.p,best.stand),aim=dd>DIG_REACH?mix(best.p,best.stand,(dd-DIG_REACH*0.6)/dd):best.p;
  const r=reach(best.p,aim,tc-0.14-go),stretch=!r.full||best.margin>0;
  cutAfter(id,tH+0.2);key(id,go,'ready',best.p);
  const dp=r.p,fd=best.f;
  if(go+0.25<tc-0.14)key(id,Math.max(go+0.25,tc-0.14),'digPre',dp,{face:fd,walk:d2(best.p,dp)>=2.6});
  key(id,tc-0.05,'dig',dp,{face:fd});key(id,tc+0.03,'dig',dp,{face:fd});key(id,tc+0.24,'digFollow',dp,{face:fd});key(id,tc+0.6,'ready',dp);
  // calidad del pase: peor si se estira o si el ataque era fuerte; a veces, error de contacto
  let q=LV.skill*(inc.hard?0.9:1)*(stretch?0.55:1);
  const shank=Math.random()<(1-LV.skill)*(stretch?2:1)*(inc.hard?1.2:0.8);if(shank)q=0.12;
  const tgt=from(S(s,SP),setFace(s),AT_SET),sig=LV.err*(0.3+1.7*(1-q));
  tgt.x+=gss()*sig*0.8;tgt.z+=gss()*sig;tgt.y+=gss()*0.2*(1-q);
  if(shank){tgt.x+=rnd(-2.5,2.5);tgt.z+=rnd(-3,3);}
  flight(tc);launch(tc,b,tgt,1.7*rnd(.92,1.08));
  const zone=zoneOf(s,id);
  ev(tc,'dig',id,`${name(id)} digs at zone ${zone}`,shank?'Contact error: the pass goes off':stretch?`Hard ball: ${name(id)} has to stretch`:`Court ${SIDE[s]} · the closest player takes it`,true);
  // las demás vuelven a su sitio base mientras la armadora coloca; las atacantes abren para la carrera
  const atkIds=MODES[MODE].atk.map(z=>W.zones[s][z]);
  for(const m of team){if(m===id||atkIds.includes(m))continue;const z=zoneOf(s,m);goTo(m,tc+0.4,S(s,ZP0[z]));}
  for(const z of MODES[MODE].atk){const a=W.zones[s][z];if(!a||busy[a]>tc)continue;
    const t0=a===id?tc+0.64:tc+0.2;cutAfter(a,t0);goTo(a,t0,S(s,ATK[z].OPEN));}
  setPhase(s,tc,q);
}

/* ---------- Colocar: la armadora llega y elige ---------- */
function setPhase(s,tD,dq){
  const sid='S'+s,p0=trackPos(sid,tD+0.05),f=setFace(s);
  if(Rr.attacks>=MAX_ATTACKS){ // rally largo: la armadora coge el balón y el entrenador empieza otro
    const tc=timeAtHeight(AT_SET[1])||tD+1.5;const b=ballAt(tc);flight(tc);
    goTo(sid,tD+0.05,{x:b.x-Math.sin(f)*0.2,z:b.z-Math.cos(f)*0.2},'setLoad',{face:f});
    Rr.chs[0].push({t0:tc,t1:tc+1.5,p0:b,p1:b,h:0});ev(tc,'end',null,'Long rally','The setter catches it and the coach starts a new one');Rr.end=tc;return;}
  let tc=timeAtHeight(AT_SET[1]),hands=true,b,stand,need,avail;
  const tryAt=(h,fr)=>{const t=timeAtHeight(h);if(t==null)return null;const bb=ballAt(t);const st={x:bb.x-Math.sin(f)*fr,z:bb.z-Math.cos(f)*fr};
    return{t,b:bb,stand:st,margin:moveT(d2(p0,st))*LV.slow-(t-0.34-tD-0.1)};};
  let o=tryAt(AT_SET[1],AT_SET[2]);
  if(!o||o.margin>0){const o2=tryAt(AT_DIG[1],AT_DIG[2]);if(o2&&(!o||o2.margin<o.margin)){o=o2;hands=false;}}
  if(!o||o.margin>0.35){ballDown('Ball down',`The pass is too far: the setter can't get there`);return;}
  ({t:tc,b,stand}=o);const r=reach(p0,stand,tc-0.34-tD-0.1),sp=r.p,stretch=!r.full;
  // la zona de ataque es la de la variante
  const M=MODES[MODE],dSP=d2(b,S(s,SP)),zone=M.atk[0];
  let q=LV.skill*(0.6+0.4*dq)*(hands?1:0.6)*(stretch?0.6:1);
  const why=hands?(dSP>1.0?'Pass off the net: high and safe set':'Good pass: set to the attacker'):'The pass is low: bump set';
  const back=zone==='2',safe=!hands||dSP>1.0;
  // claves de la armadora
  cutAfter(sid,tD+0.05);key(sid,tD+0.05,'ready',p0);
  if(hands){
    key(sid,Math.max(tD+0.3,tc-0.34),'ready',sp,{face:f});
    key(sid,tc-0.12,back?'setBackLoad':'setLoad',sp,{face:f});key(sid,tc,back?'setBackLoad':'setLoad',sp,{face:f});
    key(sid,tc+0.14,back?'setBack':'setPush',sp,{face:f});key(sid,tc+0.36,back?'setBack':'setPush',sp,{face:f});
  }else{
    const fa=Math.atan2(S(s,ATK[zone].AIR).x-sp.x,S(s,ATK[zone].AIR).z-sp.z);
    key(sid,Math.max(tD+0.3,tc-0.3),'digPre',sp,{face:fa});key(sid,tc-0.05,'dig',sp,{face:fa});key(sid,tc+0.03,'dig',sp,{face:fa});key(sid,tc+0.24,'digFollow',sp,{face:fa});
  }
  key(sid,tc+0.7,'ready',sp);
  // colocación hacia el punto de golpeo de la atacante
  const A=ATK[zone],hitN=from(S(s,A.AIR),netFace(s),AT_HIT),sig=LV.err*0.6*(0.3+1.7*(1-q));
  const tgt={x:hitN.x+gss()*sig*0.7,y:hitN.y+gss()*0.25*(1-q),z:hitN.z+gss()*sig};
  flight(tc);launch(tc,b,tgt,safe?1.55:1.3);
  Rr.info={dq,dSP,hands};
  ev(tc,'set',sid,`The setter sets to zone ${zone}`,`${why} · ${back&&hands?'back to the target':hands?'facing the target':'with the forearms'}`,true);
  // el otro campo ve la colocación y se coloca para defender esa zona (entre diagonal y paralela)
  const os=1-s,Fm=M.form,fd=Fm[zone+':diag'],fl=Fm[zone+':line'];
  for(const id of onCourt(os)){if(busy[id]>tc)continue;const z=zoneOf(os,id);if(!fd[z]||!fl[z])continue;
    const t0=Math.max(tc,lastT(id)-0.01);goTo(id,t0,S(os,mix(fd[z],fl[z],0.5)));}
  const sO='S'+os;goTo(sO,Math.max(tc,lastT(sO)),S(os,R23));
  attackPhase(s,zone,tc,q);
}

/* ---------- Atacar: la atacante mira la defensa y elige ---------- */
function attackPhase(s,zone,tS,qs){
  const o=1-s,A=ATK[zone],aid=W.zones[s][zone],nf=netFace(s);
  const tHit=timeAtHeight(AT_HIT[1]);
  if(tHit==null){ballDown('Ball down','The set is too low to attack');return;}
  const bH=ballAt(tHit),hitN=from(S(s,A.AIR),nf,AT_HIT),e={x:bH.x-hitN.x,z:bH.z-hitN.z},err=Math.hypot(e.x,e.z);
  if(err>1.3){ballDown('Ball down',`The set is too far: ${name(aid)} can't reach it`);return;}
  // ¿dónde está el hueco? mira la defensa un poco antes de saltar
  const tDec=tHit-0.55,defs=onCourt(o).filter(id=>!(busy[id]>tHit));
  const offNet=err>0.7,opts=[FORCE];
  // elige con algo de azar: cuanto más hueco, más probable (y la diagonal es el golpe más habitual)
  const PRIOR={diag:.5,line:.38},cand=[];
  for(const k of opts){const c=shotPt(s,zone,k,.5,.5);
    // ventaja: lo que le falta a la defensora más cercana para llegar, contando lo que tarda el balón (la finta es lenta)
    const T=(SHOT[k].T[0]+SHOT[k].T[1])/2,hole=Math.min(...defs.map(id=>moveT(d2(trackPos(id,tDec),c))))-(T-0.2);
    cand.push({k,c,hole,w:PRIOR[k]*Math.exp(clamp(hole,-1,1)/0.9)});}
  let pick=cand[0],tot=cand.reduce((a,x)=>a+x.w,0),u=Math.random()*tot;for(const x of cand){u-=x.w;if(u<=0){pick=x;break;}}
  const kind=pick.k;
  const open=pick.hole>0.1;
  const why=offNet?`Set off the net: ${SHOTN[kind].toLowerCase()} with less power`:!open?`${SHOTN[kind]}: the defense is there, controlled attack`:
    kind==='diag'?'Cross-court: the deep corner is open':kind==='line'?'Down the line: the line is open':'Tip: the defense is deep, the short zone is empty';
  // la defensa lee a la atacante y corrige (si acierta)
  // la defensa ya sabe el golpe del drill: siempre lo lee
  const tR=tHit-0.45,guess=kind;
  const Fm=MODES[MODE].form;
  for(const id of defs){const z=zoneOf(o,id),p=trackPos(id,tR);let to=null;
    if(Fm[zone+':'+guess][z])to=S(o,Fm[zone+':'+guess][z]);
    if(!to)continue;const r=reach(p,to,0.36);cutAfter(id,tR);key(id,tR,'ready',p);key(id,tR+0.36,'ready',r.p);}
  ev(tR,'read',null,`Court ${SIDE[o]} reads the attack`,`They expect ${SHOTN[guess].toLowerCase()}`);
  // golpe: calidad según la colocación; a veces error
  const qa=LV.skill*(0.7+0.3*qs)*(offNet?0.6:1);let tgt=shotPt(s,zone,kind,rnd(.2,.8),rnd(.2,.8));
  // ataque controlado (como pide el drill): se acerca a la defensora más cercana de esa zona
  {const near=defs.map(id=>trackPos(id,tDec)).sort((a,b)=>d2(a,tgt)-d2(b,tgt))[0];if(near){const m=mix(tgt,near,Math.min(0.95,LV.ctrl+0.1));tgt.x=m.x;tgt.z=m.z;}}
  // (en los modos 4 y 2 la defensa sabe de dónde viene el ataque y el drill busca continuidad: algo más controlado)
  const sig=LV.err*0.5*(0.3+1.7*(1-qa));tgt.x+=gss()*sig*0.8;tgt.z+=gss()*sig;
  const shank=Math.random()<(1-LV.skill)*(1.3-qs);if(shank){tgt.x+=rnd(-1.5,3);tgt.z+=rnd(-2.5,2.5);}
  tgt.y=BR;
  // carrera, salto y golpe (el motor usa la carrera de 3 pasos del laboratorio); se ajusta a donde llega la colocación
  const sh=p=>({x:p.x+e.x,z:p.z+e.z});
  const OPEN=S(s,A.OPEN),JUMP=sh(S(s,A.JUMP)),AIR=sh(S(s,A.AIR)),LAND=sh(S(s,A.LAND));
  const fh=nf+0.5*wrapA(Math.atan2(tgt.x-bH.x,tgt.z-bH.z)-nf);
  const run=q=>mix(OPEN,JUMP,q),j={t0:tHit-0.3,t1:tHit+0.4,h:0.62};
  // si no le da tiempo a llegar a su sitio de salida, empieza la carrera desde donde llegue
  {const pS=trackPos(aid,tS),r=reach(pS,OPEN,tHit-1.3-tS);cutAfter(aid,tS);key(aid,tS,'ready',pS);
   if(d2(pS,r.p)>0.05)key(aid,tS+Math.max(0.3,moveT(d2(pS,r.p))*1.05),'ready',r.p,{walk:d2(pS,r.p)>=2.6});
   OPEN.x=r.p.x;OPEN.z=r.p.z;}
  key(aid,tHit-1.25,'ready',OPEN);
  key(aid,tHit-0.92,'jog',run(.22),{walk:true});key(aid,tHit-0.6,'stride',run(.6),{walk:true});key(aid,tHit-0.36,'approach',JUMP,{walk:true});
  key(aid,tHit-0.3,'approach',JUMP,{j,face:nf});key(aid,tHit-0.2,'takeoff',mix(JUMP,AIR,.33),{y:0.3,j,face:nf});
  key(aid,tHit-0.07,'load',mix(JUMP,AIR,.77),{y:0.53,j,face:fh});key(aid,tHit,'hit',AIR,{y:0.59,j,face:fh});
  key(aid,tHit+0.17,'follow',mix(AIR,LAND,.42),{y:0.53,j,face:fh});key(aid,tHit+0.4,'land',LAND,{j,face:nf});
  key(aid,tHit+0.62,'land',LAND,{face:nf});key(aid,tHit+0.85,'stand',LAND);
  // cobertura: las compañeras se acercan a la atacante cuando salta
  const cov=onCourt(s).filter(id=>id!==aid&&!(busy[id]>tHit));
  for(const id of cov){const p=trackPos(id,tHit-0.5);let v={x:p.x-AIR.x,z:p.z-AIR.z};const L=Math.hypot(v.x,v.z)||1;
    let to={x:AIR.x+v.x/L*1.9,z:AIR.z+v.z/L*1.9};if(s===0)to.x=Math.min(to.x,-1.2);else to.x=Math.max(to.x,1.2);
    const r=reach(p,to,0.4);cutAfter(id,tHit-0.5);key(id,tHit-0.5,'ready',p);key(id,tHit-0.1,'ready',r.p);key(id,tHit+0.35,'ready',r.p);}
  // la otra armadora no defiende: espera entre 2 y 3
  flight(tHit);launch(tHit,bH,tgt,rnd(...SHOT[kind].T));
  Rr.attacks++;
  ev(tHit,'hit',aid,`${name(aid)} attacks from ${zone}: ${SHOTN[kind].toLowerCase()}`,`${shank?'Attack error':why} · teammates cover`,true);
  // ¿pasa la red?
  const tn=bs.v.x!==0?bs.t0+(0-bs.p0.x)/bs.v.x:null;
  if(tn!=null&&tn>bs.t0&&ballAt(tn).y<2.24+BR){
    const pn=ballAt(tn);flight(tn);Rr.chs[0].push({t0:tn,t1:tn+0.45,p0:pn,p1:{x:pn.x*0.3-(s?-0.25:0.25),y:BR,z:pn.z},h:0});
    ev(tn,'down',null,'Into the net',`${name(aid)}'s attack does not clear the net`);Rr.end=tn+0.45;rotate(s,zone,aid,tHit,LAND);return;}
  rotate(s,zone,aid,tHit,LAND);
  defend(o,tHit,{hard:true});
}
function shotPt(s,zone,k,u,v){const b=SHOT[k];let p={x:b.x[0]+(b.x[1]-b.x[0])*u,z:b.z[0]+(b.z[1]-b.z[0])*v};if(zone==='2')p.z=-p.z;return S(s,p);}

/* ---------- Rotación tras el ataque ---------- */
function rotate(s,zone,aid,tHit,LAND){
  const o=1-s,route=MODES[MODE].route,i=route.indexOf(zone),Z=W.zones[s];
  // la atacante cambia de campo por fuera de la red, por el poste de su lado, y va a la fila de espera del otro campo
  let tt=tHit+0.85,prev=LAND;
  for(const w of ATK[zone].W){const p=S(s,w);tt+=d2(prev,p)/3.3;key(aid,tt,'jog',p,{walk:true});prev=p;}
  const qo=W.queue[o],miss=route.filter(z=>!W.zones[o][z]);
  if(miss.length&&!qo.length){ // en el otro campo falta alguien y no hay nadie esperando: entra directa a su zona
    const z=miss[0],to=S(o,ZP0[z]),tA=tt+Math.max(0.4,moveT(d2(prev,to))*1.1);key(aid,tA,'ready',to,{walk:true});W.zones[o][z]=aid;busy[aid]=tA;
  }else{
    const tJoin=tt+d2(prev,S(o,slot(qo.length)))/1.8+0.2;
    key(aid,tJoin,'stand',S(o,slot(qo.length)),{walk:true});qo.push(aid);busy[aid]=tJoin;
  }
  // avanzan solo las que iban detrás de ella en el recorrido
  for(let j=i-1;j>=0;j--){const m=Z[route[j]];if(!m)continue;Z[route[j+1]]=m;delete Z[route[j]];
    const t1=goTo(m,Math.max(tHit+0.4,lastT(m)),S(s,ZP0[route[j+1]]));busy[m]=t1;}
  if(i===0)delete Z[zone];
  if(Z[zone]===aid)delete Z[zone];
  // entra la primera de la espera (si está llegando del otro campo, entra directa sin pararse en la fila)
  const q=W.queue[s];if(!q.length)return;
  const nid=q.shift(),t0=Math.max(tHit+0.4,busy[nid]||0);Z[route[0]]=nid;
  const t1=goTo(nid,t0,S(s,ZP0[route[0]]));busy[nid]=t1;
  q.forEach((m,k)=>{const tq=Math.max(tHit+0.6,busy[m]||0);key(m,tq,'stand',trackPos(m,tq));key(m,tq+0.8,'stand',S(s,slot(k)),{walk:false});busy[m]=tq+0.8;});
}
  resetWorld();
  return {simulate:simulateRally};
}
/* DiagoDefense y LineDefense (8-dic): campo entero, armadoras fijas, sin bloqueo; el ataque es siempre en diagonal (Diago)
   o paralelo (Line), desde 4 o desde 2 según la variante. Defensa en diagonal: 4, 5 y 6 (ataque desde 4) o 2, 1 y 6 (desde 2).
   En paralela: 1 y 6 doblan la paralela y la 4 va a 3 a por la finta (desde 4); 5 y 6 doblan y la 2 va a 3 (desde 2). */
function SimDefenseAttack(b){
  const V=b.variant==='2'?'2':'4',FORCE=b.anim==='line-defense'?'line':'diag';
  const core=DefenseAttackGame(V,FORCE),ids=['r1','r2','r3','r4','r5','r6','r7','r8','S0','S1','L0','L1','C'],map=assignIds(ids,IDS);
  return {simulate:()=>mergeRuns([{res:core.simulate(),map,xf:{m:false},silent:false}]),roles:rolesOfMaps([map]),
    variants:[['4','Attack from 4'],['2','Attack from 2']]};
}

/* ===== sim-sixes.js ===== */
/* ---------- Motor de rally 6 contra 6 ----------
   Saque (dentro, red o fuera según el nivel) → recepción 0-3 → la armadora elige 4, 3, 2 o zaguero según el pase
   → ataque con o sin bloqueo (variantes 0, 1 o 1-2 bloqueadoras) → punto, error, bloqueo o defensa y contraataque.
   Partido normal con una regla (variant): first (First touch bonus: la recepción decide lo que vale el punto para los dos
   equipos: perfecta 3, dentro de los 3 m 2 y el resto 1), fb3 (punto en el primer balón = 3), kill (kill en el primer ataque
   tras buena recepción = 2) o blockpts (bloqueo punto = 2) · rotation (Earn the rotation): A recibe siempre y rota tras
   2 side-outs seguidos; B rota a la vez. Bloqueo siempre de 1 contra 1. */
function jumpKeys(R,id,T,P,kind='hit'){ // carrera, batida y ataque (mismo patrón que SPIKE)
  const f=Math.atan2(P.air.x-P.jump.x,P.air.z-P.jump.z),j={t0:T-0.3,t1:T+0.4,h:0.62};
  // modo limpio: si queda tiempo, no se añade un trayecto con hora de llegada propia (podía acabar después de empezar
  // la carrera); el motor la lleva directa al punto de arranque, que tiene que pisar a T-0,9 s
  {const a=R.P[id];if(!(CLEAN&&a&&a.t<T-1.3))R.go(id,Math.max(R.P[id].t,T-2.6),P.open,LVL[LEVEL],{face:f});}
  R.key(id,T-0.9,'ready',P.open,{face:f});R.key(id,T-0.62,'jog',mix(P.open,P.jump,.45),{face:f,walk:true});
  R.key(id,T-0.36,'approach',P.jump,{face:f});R.key(id,T-0.3,'approach',P.jump,{face:f,j});
  R.tracks[id].push({t:T-0.2,...mix(P.jump,P.air,.33),y:0.3,pose:'takeoff',face:f,j});
  R.tracks[id].push({t:T-0.07,...mix(P.jump,P.air,.77),y:0.53,pose:kind==='tip'?'tipLoad':'load',face:f,j});
  R.tracks[id].push({t:T,...P.air,y:0.59,pose:kind==='tip'?'tip':'hit',face:f,j});
  R.tracks[id].push({t:T+0.17,...mix(P.air,P.land,.42),y:0.53,pose:'follow',face:f,j});
  R.key(id,T+0.4,'land',P.land,{face:f});R.tracks[id][R.tracks[id].length-1].j=j;R.key(id,T+0.62,'land',P.land,{face:f});R.key(id,T+0.95,'stand',P.land,{face:f});
  R.P[id]={x:P.land.x,z:P.land.z,face:f,t:T+0.95};
}
// bloqueo: salto a dos pies en el sitio (hop), no una carrera de ataque: flexiona con las manos a la altura de los hombros,
// sube con las manos por encima de la red y cae de cara a la red
function blockKeys(R,id,T,p,face){R.go(id,Math.max(R.P[id].t,T-1.4),p,LVL[LEVEL],{face});
  R.key(id,Math.max(R.P[id].t,T-0.75),'blockReady',p,{face});R.key(id,T-0.3,'blockLoad',p,{face});R.key(id,T,'block',p,{face});
  R.key(id,T+0.3,'land',p,{face,hop:0.6});R.key(id,T+0.6,'blockReady',p,{face});R.P[id]={x:p.x,z:p.z,face,t:T+0.6};}
function SimSixes(b){
  const mode=b.anim==='earn-the-rotation'?'rotation':'game';
  const S=ROLEIDS('S'),L=ROLEIDS('L'),M=ROLEIDS('M'),O=ROLEIDS('O');
  const libOn=mode!=='rotation';
  // regla del juego: first, fb3, kill o blockpts
  const V=mode==='game'?(b.variant||'first'):'';
  const RULE={kill:'First-attack kill after a good pass = 2 points',blockpts:'Stuff block = 2 points',
    first:'Rally value from the reception: perfect = 3, inside 3 m = 2, else 1 (for both teams)',fb3:'Point on the first ball (first attack after the reception) = 3'};
  const roles={};S.forEach(id=>roles[id]='S');if(libOn)L.forEach(id=>roles[id]='L');M.forEach(id=>roles[id]='M');
  // formación por zonas 1..6 (índice 0 = zona 1)
  const T0={A:[S[0],O[0],M[0],O[1],O[2],L[0]],B:[S[1],O[3],M[1],O[4],O[5],L[1]]};
  const st={lu:{A:T0.A.slice(),B:T0.B.slice()},score:{A:0,B:0},serve:'B',run:0,rally:0,swap:0};
  const sg=s=>s==='A'?-1:1,face=s=>s==='A'?Math.PI/2:-Math.PI/2,other=s=>s==='A'?'B':'A';
  const W=(s,p)=>s==='A'?{x:p.x,z:p.z}:{x:-p.x,z:-p.z};
  const ZB=[{x:-6.6,z:2.8},{x:-1.3,z:3.0},{x:-1.0,z:0},{x:-1.3,z:-3.0},{x:-6.6,z:-2.8},{x:-7.4,z:0}];
  const SETP={x:-1.0,z:0.9};
  const zoneOf=(s,id)=>st.lu[s].indexOf(id)+1;
  const isFront=(s,id)=>[2,3,4].includes(zoneOf(s,id));
  const setterOf=s=>st.lu[s].find(id=>S.includes(id))||st.lu[s][0];
  const liberoOf=s=>libOn?st.lu[s].find(id=>L.includes(id)):null;
  // zonas de ataque (campo A; el B es simétrico)
  const AP={'4':{open:{x:-5.0,z:-4.6},jump:{x:-2.6,z:-3.8},air:{x:-1.9,z:-3.5},land:{x:-1.4,z:-3.3}},
            '2':{open:{x:-4.6,z:4.4},jump:{x:-2.4,z:3.6},air:{x:-1.8,z:3.3},land:{x:-1.3,z:3.1}},
            '3':{open:{x:-3.4,z:-0.2},jump:{x:-1.3,z:-0.4},air:{x:-0.9,z:-0.4},land:{x:-0.7,z:-0.4}},
            'pipe':{open:{x:-7.6,z:0.2},jump:{x:-4.0,z:0.1},air:{x:-3.4,z:0},land:{x:-3.0,z:0}}};
  const APs=(s,k)=>{const a=AP[k];return {open:W(s,a.open),jump:W(s,a.jump),air:W(s,a.air),land:W(s,a.land)};};
  function attackers(s){const lu=st.lu[s],set=setterOf(s),lib=liberoOf(s),ok=id=>id&&id!==set&&id!==lib;
    const r={};if(ok(lu[3]))r['4']=lu[3];if(ok(lu[2]))r['3']=lu[2];if(ok(lu[1]))r['2']=lu[1];if(ok(lu[5])&&!isFront(s,lu[5]))r.pipe=lu[5];
    if(!r['4']){const f=[lu[1],lu[2],lu[3]].find(ok);if(f)r['4']=f;}return r;}
  // posiciones de cada fase
  function receivePos(s){const lu=st.lu[s],set=setterOf(s),P={};const pass=[];
    const cand=[liberoOf(s),lu[4],lu[0],lu[3],lu[5]].filter(id=>id&&id!==set&&!pass.includes(id));
    for(const id of cand){if(pass.length<3&&!pass.includes(id))pass.push(id);}
    const spots=[{x:-6.6,z:-2.8},{x:-6.9,z:0},{x:-6.6,z:2.8}];pass.sort((a,b)=>(ZB[zoneOf(s,a)-1].z)-(ZB[zoneOf(s,b)-1].z));
    pass.forEach((id,i)=>P[id]=W(s,spots[i]));
    for(const id of lu)if(!P[id]){if(id===set)P[id]=W(s,{x:isFront(s,id)?-0.9:-2.4,z:2.2});else P[id]=W(s,{x:isFront(s,id)?-1.6:-4.6,z:ZB[zoneOf(s,id)-1].z});}
    return {P,pass};}
  function basePos(s){const P={};st.lu[s].forEach((id,i)=>P[id]=W(s,ZB[i]));return P;}
  function servePos(s){const P=basePos(s);P[st.lu[s][0]]=W(s,{x:-9.8,z:2.6});return P;}
  const lvl=()=>LVL[LEVEL];
  let started=false;
  function simulate(){
    const lv=lvl(),R=Rec();
    // empiezan en su sitio (al principio: formación de saque y de recepción)
    const recv=other(st.serve);const P0={...servePos(st.serve),...receivePos(recv).P};
    for(const id in P0){const s=st.lu.A.includes(id)?'A':'B';const p=started&&LASTP[id]?LASTP[id]:P0[id];R.P[id]={...p,face:face(s),t:0};R.key(id,0,'ready',p,{face:face(s)});}
    R.P.C={x:-3.0,z:5.9,face:Math.PI,t:0};R.key('C',0,'stand',R.P.C,{face:Math.PI});
    started=true;let t=0.8;
    for(let r=0;r<8;r++){t=rally(R,lv,t);}
    let end=t+0.5;for(const id in R.P)end=Math.max(end,R.P[id].t+0.2);
    for(const id in R.P){R.hold(id,end);LASTP[id]={x:R.P[id].x,z:R.P[id].z};}
    return R.result(end);
  }
  const LASTP={};
  function moveAll(R,s,P,t,lv){for(const id in P)R.go(id,Math.max(R.P[id].t,t),P[id],lv,{face:face(s)});}
  function board(){const r=[['Team A',`${st.score.A}`],['Team B',`${st.score.B}`],mode==='rotation'?['Side-outs in a row (A)',`${st.run} / 2`]:['Serving',`Team ${st.serve}`]];
    if(RULE[V])r.push(['Rule',RULE[V]]);return r;}
  // un rally completo; devuelve el instante en que se puede sacar el siguiente
  function rally(R,lv,t0){
    const sv=st.serve,rc=other(sv);
    // colocarse: sacadora detrás del fondo, receptoras en formación
    const sp=servePos(sv),rp=receivePos(rc);moveAll(R,sv,sp,t0,lv);moveAll(R,rc,rp.P,t0,lv);
    let ready=t0;for(const id of [...st.lu.A,...st.lu.B])ready=Math.max(ready,R.P[id].t);
    const T=ready+0.6+SVT().start,server=st.lu[sv][0],spot=sp[server];
    // saque fácil: casi siempre dentro, cerca de la receptora y más lento
    const passer=pick(rp.pass),aim={x:R.P[passer].x,z:R.P[passer].z},o=serveOutcome(lv,aim,rc);
    st.rally++;st.fb=true;st.q=0;st.val=1;
    if(o.kind!=='in'){const tg=o.kind==='net'?{x:o.p.x,y:1.6,z:o.p.z}:{x:o.p.x,y:BR,z:o.p.z};const {c}=serveBall(R,server,T,spot,tg,o.kind==='net'?0.95:1.5);R.vanish(c,T+2.2,tg);
      return point(R,rc,T+1.5,`Serve ${o.kind==='net'?'into the net':'long'}: point for team ${rc}`);}
    const land={x:o.p.x,z:o.p.z},pp=R.P[passer],need=moveTime(Math.max(0,d2(pp,land)-0.45),lv),tf=1.45,av=tf-rnd(...lv.react)-0.1;
    const reach=need<=av;const {c}=serveBall(R,server,T,spot,reach?{...land,y:0.72}:{...land,y:BR},tf);
    R.go(server,T+SVT().after,W(sv,ZB[0]),lv,{face:face(sv)});
    R.ev(T,'hit',server,`${NAME(server)} serves`,'',board());
    if(!reach){R.vanish(c,T+tf+1.0,{...land,y:BR});return point(R,sv,T+tf,`Ace: ${NAME(passer)} cannot reach it`);}
    // recepción
    const set=setterOf(rc),SP=W(rc,SETP),stand={x:land.x-sg(rc)*0.45,z:land.z};
    R.go(passer,T+0.25,stand,lv,{T:Math.max(0.25,Math.min(av,need+0.1)),face:face(rc)});
    const e=lv.passErr*(0.5+d2(pp,land)*0.25)*(Math.random()<lv.skill?1:2),pt={x:SP.x+gss()*e*0.5,y:2.1,z:SP.z+gss()*e},off=d2(pt,SP),q=off<0.6?3:off<1.5?2:off<2.8?1:0;
    R.gest(passer,T+tf,'dig',Math.atan2(SP.x-stand.x,SP.z-stand.z));
    st.q=q;
    // First touch bonus: lo que vale el punto (para quien lo gane) según dónde queda la recepción
    if(V==='first')st.val=q===3?3:q>0&&Math.abs(pt.x)<=3?2:1;
    R.ev(T+tf,'dig',passer,`${NAME(passer)}: pass ${q}`,V==='first'?`This rally is worth ${st.val} point${st.val>1?'s':''} for either team`:['Shanked','Poor pass','Good pass','Perfect pass'][q],board());
    const cp={...land,y:0.72};
    if(q===0){const fl={x:clamp(pt.x,-9.5,9.5),y:BR,z:clamp(pt.z,-5,5)};R.fly(c,T+tf,cp,T+tf+1.3,fl);R.vanish(c,T+tf+2.4,fl);return point(R,sv,T+tf+1.3,'Shanked pass: point for the serving team');}
    R.go(set,T+0.3,SP,lv,{face:face(rc)});
    // la que saca y su equipo se colocan para defender
    moveAll(R,sv,basePos(sv),T+0.9,lv);
    return play(R,lv,c,rc,{t:T+tf+1.5,p:pt,from:cp,tFrom:T+tf,q},T);
  }
  // juego a partir de un balón que va a la armadora de «s» (o a quien coloque)
  function play(R,lv,c,s,inc,Tserve){
    for(let n=0;n<6;n++){
      const def=other(s),set=setterOf(s),opts=attackers(s);
      let setter=set;if(R.P[set].t>inc.t-0.4||inc.dugBy===set)setter=liberoOf(s)||st.lu[s].find(id=>id!==set&&!isFront(s,id))||set;
      const tc=R.go(setter,Math.max(R.P[setter].t,inc.t-1.4),{x:inc.p.x-sg(s)*0.2,z:inc.p.z},lv,{face:face(s)});
      R.fly(c,inc.tFrom,inc.from,inc.t,inc.p);
      // elección de la armadora según el pase
      const w=inc.q>=3?{'4':.35,'3':.25,'2':.25,pipe:.15}:inc.q===2?{'4':.5,'2':.35,pipe:.15}:{'4':1};
      const ks=Object.keys(w).filter(k=>opts[k]&&R.P[opts[k]].t<=inc.t+(k==='3'?0.55:1.25)-1.3);if(!ks.length||tc>inc.t+0.1){const fl={x:inc.p.x,y:BR,z:inc.p.z};R.fly(c,inc.t,inc.p,inc.t+0.4,fl);R.vanish(c,inc.t+1.6,fl);return point(R,def,inc.t+0.4,'Nobody can play the ball');}
      let tot=0;ks.forEach(k=>tot+=w[k]);let r=Math.random()*tot,k=ks[0];for(const x of ks){r-=w[x];if(r<=0){k=x;break;}}
      const hitter=opts[k],P=APs(s,k),bump=inc.q<=1||setter!==set;
      const tS=inc.t,tH=tS+(k==='3'?0.55:k==='pipe'?1.25:1.3);
      R.gest(setter,tS,bump?'dig':'set',Math.atan2(P.air.x-R.P[setter].x,P.air.z-R.P[setter].z));
      R.ev(tS,'set',setter,`${NAME(setter)} ${bump?'bump-sets':'sets'} to ${k==='pipe'?'the back row':k}`,'',board());
      const cpH={x:P.air.x-sg(s)*0.3,y:2.75,z:P.air.z};const sErr=bump?0.5:0.2;cpH.z+=gss()*sErr;
      R.fly(c,tS,inc.p,tH,cpH);
      // bloqueo: siempre 1 contra 1 (la central de delante; si es la líbero, la primera delantera)
      const front=[st.lu[def][1],st.lu[def][2],st.lu[def][3]].filter(id=>id!==liberoOf(def));
      const blockers=[st.lu[def][2]!==liberoOf(def)?st.lu[def][2]:front[0]];
      blockers.forEach((id,i)=>blockKeys(R,id,tH,{x:sg(def)*0.5,z:cpH.z+(i?(cpH.z>0?-0.6:0.6):0)},face(def)));
      // defensa: zagueras atrás, delanteras que no bloquean a la línea de 3 m
      for(const id of st.lu[def])if(!blockers.includes(id)){const z=zoneOf(def,id);const p=W(def,isFront(def,id)?{x:-3.2,z:ZB[z-1].z}:{x:-7.0,z:ZB[z-1].z});R.go(id,Math.max(R.P[id].t,tH-1.3),p,lv,{face:face(def)});}
      // ataque o finta
      const tip=Math.random()<0.15;jumpKeys(R,hitter,tH,P,tip?'tip':'hit');
      const sq=inc.q>=2?1:0.7,rr=Math.random(),kill=0.36*sq*lv.skill,bl=V==='blockpts'?0.12:0.08,er=CLEAN?0:0.12/lv.skill;
      let res=rr<kill?'kill':rr<kill+bl?'block':rr<kill+bl+er?'error':'dug';
      R.ev(tH,'hit',hitter,`${NAME(hitter)} ${tip?'tips':'attacks'} from ${k==='pipe'?'the back row':k}`,'',board());
      // cobertura y vuelta a la base del equipo que ataca
      for(const id of st.lu[s])if(id!==hitter&&id!==setter)R.go(id,Math.max(R.P[id].t,tS+0.2),{x:(R.P[id].x+P.air.x)/2,z:(R.P[id].z+P.air.z)/2},lv,{face:face(s)});
      if(res==='error'){const o={x:sg(def)*rnd(9.5,10.5),y:BR,z:cpH.z+gss()*2};R.fly(c,tH,cpH,tH+0.8,o);R.vanish(c,tH+2,o);return point(R,def,tH+0.8,`${NAME(hitter)} hits out`,'error');}
      if(res==='block'){const o={x:sg(s)*rnd(0.8,2.5),y:BR,z:cpH.z+gss()};R.fly(c,tH,cpH,tH+0.55,o);R.vanish(c,tH+1.8,o);return point(R,def,tH+0.55,`${NAME(blockers[0])} blocks it`,'block');}
      // a dónde va el balón
      const tgt=tip?{x:sg(def)*rnd(1.2,3.0),z:gss()*2.5}:{x:sg(def)*rnd(4.5,8.0),z:clamp(-cpH.z*0.6+gss()*2.2,-4.2,4.2)};
      const digger=st.lu[def].filter(id=>!blockers.includes(id)).sort((a,b2)=>d2(R.P[a],tgt)-d2(R.P[b2],tgt))[0];
      const tA=tip?0.9:0.55,need=moveTime(Math.max(0,d2(R.P[digger],tgt)-0.6),lv);
      if(res==='kill'||need>tA+0.3){const o={...tgt,y:BR};R.fly(c,tH,cpH,tH+tA,o);const q2=R.roll(c,tH+tA,o);R.vanish(c,tH+tA+1.4,q2);return point(R,s,tH+tA,`Kill: point for team ${s}`,'kill');}
      const ds={x:tgt.x-sg(def)*0.4,z:tgt.z};R.go(digger,Math.max(R.P[digger].t,tH+0.05),ds,lv,{T:Math.max(0.2,need),face:face(def)});
      const cpD={...tgt,y:0.7};R.fly(c,tH,cpH,tH+tA,cpD);R.gest(digger,tH+tA,'dig',face(def));
      R.ev(tH+tA,'dig',digger,`${NAME(digger)} digs`,'Counter-attack',board());
      const SPd=W(def,SETP),dp={x:SPd.x+gss()*1.0,y:2.1,z:SPd.z+gss()*1.3};
      R.go(setterOf(def),Math.max(R.P[setterOf(def)].t,tH),SPd,lv,{face:face(def)});
      for(const id of st.lu[def])if(id!==digger&&id!==setterOf(def))R.go(id,Math.max(R.P[id].t,tH+0.6),W(def,ZB[zoneOf(def,id)-1]),lv,{face:face(def)});
      inc={t:tH+tA+1.6,p:dp,from:cpD,tFrom:tH+tA,q:d2(dp,SPd)<1?2:1,dugBy:digger};s=def;st.fb=false;
      for(const id of st.lu[other(s)])R.go(id,Math.max(R.P[id].t,tH+1.0),W(other(s),ZB[zoneOf(other(s),id)-1]),lv,{face:face(other(s))});
    }
    const fl={x:0,y:BR,z:0};R.vanish(c,inc.t,fl);return point(R,s,inc.t,'Long rally');
  }
  const rot=s=>{st.lu[s].push(st.lu[s].shift());};
  function point(R,w,t,txt,how){
    const rc=st.serve==='A'?'B':'A';let pts=1,sub=`Team ${w} wins the rally`;
    // condiciones del juego
    if(V==='kill'&&how==='kill'&&w===rc&&st.fb&&st.q>=2){pts=2;sub=`First-attack kill after a good pass: 2 points for team ${w}`;}
    if(V==='blockpts'&&how==='block'){pts=2;sub=`Stuff block: 2 points for team ${w}`;}
    // first ball (8-dic): punto de la que recibe en su primer ataque = 3
    if(V==='fb3'&&w===rc&&st.fb&&how==='kill'){pts=3;sub=`Point on the first ball: 3 points for team ${w}`;}
    if(V==='first'){pts=st.val;sub=`${pts} point${pts>1?'s':''} for team ${w} (value set by the reception)`;}
    st.score[w]+=pts;
    if(mode==='rotation'){if(w==='A'){st.run++;if(st.run>=2){st.run=0;rot('A');rot('B');sub='Two side-outs in a row: both teams rotate';}}else st.run=0;st.serve='B';}
    else{if(w!==st.serve){rot(w);st.serve=w;}}
    R.ev(t,'end',null,txt,sub,board());
    return t+2.4;
  }
  // los 6 vs 6 son siempre con bloqueo de 1 contra 1 y sin botones de bloqueo (revisión de Nadir, 8-dic)
  return {simulate,roles,variants:null};
}

/* ===== viewer.js ===== */
/* ---------- Visor en directo: 12 jugadoras fijas; cada drill corre rally a rally hasta que se elige otro ----------
   Cada cosa que se ve es un episodio (ver scene.js): un rally del drill, el agua (cuando cambia el tipo de drill)
   o el cambio de sitio con balón (entre drills del mismo tipo). Los episodios se construyen sin tocar la escena:
   build…(desde) → {ep, posAfter}; así el siguiente se puede preparar mientras se ve el actual. */
// página suelta de un calentamiento (whistle-jog.html…): una sola «sesión» con ese drill
if(window.SOLO){const b=SESS.flatMap(s=>s.blocks).find(x=>x.anim===window.SOLO);
  SESS.splice(0,SESS.length,{id:'solo',short:'',date:'Warm-up',start:'18:00',week:'',title:b.name,goal:'',focus:[],observed:false,exam:false,blocks:[b]});}
const ROLE_COLOR={S:C.red,L:C.gold,M:'#8E6BD8',O:C.pale};
const PEOPLE=ROSTER.map((p,i)=>({id:'p'+(i+1),name:p.name,role:p.role}));
const IDS=PEOPLE.map(p=>p.id),ALL=[...IDS,'C'];
const NEXTRA=12;   // balones extra: ThrowRunBounceCatch con balón de voleibol usa uno por jugadora
let INIT_SUB='The players arrive at the bench.';
// banco con el agua junto a la banda (z negativa); el pasillo va por fuera de la pista y de los postes
const LANE_Z=-6.0,SLOT=i=>({x:-4.6+0.83*i,z:-6.55}),COACH_REST={x:-6.6,z:-6.4},WAIT=i=>({x:1.6+0.95*i,z:6.3});
const slotOf=id=>id==='C'?COACH_REST:SLOT(IDS.indexOf(id));
const BENCH_FACE=Math.PI;
const CARTS=[{x:-7.4,z:6.75},{x:7.4,z:6.75}];
// todos los drills del stage: animación de la sesión → simulador (mismo formato, ver kit.js)
const SIMS={
  'mobility':SimMobility,'cooldown':SimCooldown,
  'whistle-jog':SimWhistleJog,'throw-run-catch':SimThrowCatch,'jumpsync':SimJumpSync,
  'pepper-traditional':SimPepperPairs,'pepper-3-consecutive':SimPepper,'pepper-short':SimPepper,'pepper-3p-traditional':SimPepper,'pepper-3p-consecutive':SimPepper,
  'control-x':SimControl,'control-y':SimControl,
  'recewheel':SimReceWheel,'pass-set-spike':SimPassSetSpike,'serve-under-pressure':SimServing,'serving-test':SimServing,
  'passing-to-target':SimPassing,
  'side-out':SimSideOut,'chaos':SimChaos,'cross-court-diagonals':SimCross,'diago-defense':SimDefenseAttack,'line-defense':SimDefenseAttack,
  'serve-receive-game':SimServeReceive,'sixes-pass-bonus':SimSixes,'earn-the-rotation':SimSixes
};

/* ---------- Un drill: su simulador y los objetos que pone en la pista ---------- */
let DRILL=null;
function makeDrill(b){
  const props=[],ctx={prop:o=>{scene.add(o);props.push(o);return o;}};
  const s=SIMS[b.anim](b,ctx);
  return {b,props,rally:0,pending:null,next:()=>s.simulate(),roles:s.roles||{},variants:s.variants||null,vkey:s.variantKey||'variant',vdef:s.variantDefault||null,
    // grupos de variantes extra (p. ej. tipo de lanzamiento además del ejercicio): [{key, list:[[valor, texto]], def}]
    groups:s.groups||[],
    frame:s.frame||null,sound:!!s.sound,skins:s.skins||null,cleanup:s.cleanup||null};
}
function clearDrill(){if(!DRILL)return;if(DRILL.cleanup)DRILL.cleanup();skinBalls(null);for(const o of DRILL.props)scene.remove(o);}
// el siguiente rally del drill (el primero ya se calculó al elegirlo, para saber dónde se colocan)
function takeResult(){if(DRILL.pending){const r=DRILL.pending;DRILL.pending=null;return r;}return DRILL.next();}
// dónde empieza cada una en un rally ya calculado
function startsOf(res){const tg={};for(const id in res.tracks){const tr=res.tracks[id];if(!tr||!tr.length)continue;
  const k=tr.reduce((a,q)=>q.t<a.t?q:a,tr[0]);tg[id]={x:k.x,z:k.z,face:k.face};}return tg;}

/* ---------- Construir episodios (sin tocar la escena) ---------- */
// cierra un episodio: claves ordenadas y sin repetir, una pausa natural en las esperas largas y los rótulos
function finalize(R,total,o={}){
  const tracks={};
  for(const id in R.tracks){
    const ks=R.tracks[id].sort((a,b)=>a.t-b.t),out=[];
    for(const k of ks){const p=out[out.length-1];if(p&&k.t<=p.t+0.01&&(d2(k,p)<0.05||k.t===p.t))continue;out.push(k);}
    const res=[];
    for(let i=0;i<out.length;i++){const k=out[i],n=out[i+1];res.push(k);
      // parada larga en el mismo sitio: se relaja y vuelve a prepararse (no se queda congelada en una postura)
      if(n&&n.t-k.t>1.3&&!n.walk&&d2(n,k)<0.02&&!n.y&&!k.y){
        res.push({...k,t:k.t+0.45,pose:'ready',walk:false,sv:undefined});
        res.push({...n,t:n.t-0.45,pose:'ready',walk:false,sv:undefined,face:n.face!==undefined?n.face:k.face});}}
    tracks[id]=res;}
  // un canal por balón (los que no se usan, guardados fuera de la escena)
  const chans=[];for(let i=0;i<=NEXTRA;i++){const c=R.chs[i];chans.push(c&&c.length?c:[{t0:0,t1:0.001,p0:PARK0,p1:PARK0,h:0}]);}
  // un balón que acaba en las manos o en el suelo sigue ahí hasta el final del episodio (no desaparece en el último instante)
  for(const c of chans){let l=c[0];for(const s of c)if(s.t1>l.t1)l=s;
    if(l.t1<total-0.01&&l.p1&&(l.held||l.p1.z<50))c.push({t0:l.t1,t1:total,p0:l.p1,p1:l.p1,h:0,...(l.held?{held:l.held}:{})});}
  const events=R.events.sort((a,b)=>a.t-b.t);
  const posAfter={};for(const id in tracks){const k=tracks[id][tracks[id].length-1];posAfter[id]={x:k.x,z:k.z,face:k.face};}
  return {tracks,chans,events,caps:events.filter(e=>!e.silent),total,kind:o.kind||'drill',label:o.label||'',rate:o.rate||1,fx:o.fx||null,rally:o.rally||0,posAfter};
}
const from0=(pos,id)=>pos[id]||{...slotOf(id),face:BENCH_FACE};
const viaLane=(a,b)=>[a,{x:a.x,z:LANE_Z},{x:b.x,z:LANE_Z},b];
const plen=pts=>{let l=0;for(let i=1;i<pts.length;i++)l+=d2(pts[i-1],pts[i]);return l;};
// agua (cuando cambia el tipo de drill): trotan al banco (3,2 m/s como mucho), beben unos 2,5 s y trotan a su sitio
// del drill siguiente. Movimiento real, pero el episodio se ve a cámara rápida: 5 s como mucho
function buildWater(pos,tg,label){
  const R=Rec(),V=3.2;let T1=1.0,T3=0;
  for(const id of ALL)T1=Math.max(T1,plen(viaLane(from0(pos,id),slotOf(id)))/V+0.3);
  const T2=T1+2.5;
  for(const id of ALL){const a=from0(pos,id),s=slotOf(id),g=tg[id]||a,fb=id==='C'?Math.PI/2:BENCH_FACE;
    R.P[id]={x:a.x,z:a.z,face:a.face,t:0};R.key(id,0,'ready',a,{face:a.face});
    const p1=viaLane(a,s);if(plen(p1)>0.05)R.walk(id,0.02,p1,Math.min(V,Math.max(1.4,plen(p1)/(T1-0.1))));
    R.P[id]={...s,face:fb,t:T1};R.hold(id,T1+0.05,'ready',fb);R.hold(id,T2,'ready',fb);
    const p2=viaLane(s,g);let e=T2;if(plen(p2)>0.05)e=R.walk(id,T2+0.02,p2,V);
    R.P[id]={x:g.x,z:g.z,face:g.face,t:e};R.hold(id,e+0.2,'ready',g.face);T3=Math.max(T3,e);}
  // las que llegan antes esperan en su sitio hasta que están todas
  for(const id of ALL)R.hold(id,T3+0.2);
  R.ev(0,'coach',null,'Water break',`Then set-up for ${label}`);R.ev(T2,'coach',null,`Set-up: ${label}`,'');
  const total=T3+0.5;return finalize(R,total,{kind:'water',label,rate:Math.max(1,total/5)});
}
// mismo tipo de drill que el anterior: no van a beber. En 3 s las que empiezan con balón lo cogen del carro más cercano
// y todas van a su sitio (trotan si está cerca y corren si está lejos)
const MOVE_T=3.0;
function buildMove(pos,tg,label,first){
  const R=Rec(),needs=new Set();
  for(const segs of (first.channels||[]))for(const s of segs)if(s.held&&s.t0<0.6)needs.add(s.held.id);
  let ch=0;
  // velocidad para llegar a tiempo: al menos un trote suave, como mucho un sprint (7 m/s)
  const vel=(len,tt)=>Math.min(7,Math.max(2.2,len/Math.max(0.3,tt)));
  for(const id of ALL){const a=from0(pos,id),g=tg[id]||a;R.P[id]={x:a.x,z:a.z,face:a.face,t:0};R.key(id,0,'ready',a,{face:a.face});
    let t1=0.1,cur={x:a.x,z:a.z};
    if(needs.has(id)&&ch<=NEXTRA){const cart=CARTS.reduce((p,c)=>d2(c,cur)<d2(p,cur)?c:p),cz={x:cart.x,z:cart.z-0.5};
      // reparte el tiempo libre (3 s menos lo que tarda en agacharse) entre ir al carro y ir a su sitio
      const v=vel(d2(cur,cz)+d2(cz,g),MOVE_T-0.1-0.45-0.35);
      if(d2(cur,cz)>0.05)t1=R.walk(id,t1,netPath(cur,cz),v);R.key(id,t1+0.2,'dig',cz,{face:0});const tb=t1+0.45;R.key(id,tb,'ready',cz,{face:0});
      const c=ch++;R.chs[c]=[{t0:0,t1:tb-0.002,p0:PARK0,p1:PARK0,h:0},{t0:tb,t1:MOVE_T+0.5,p0:{...cz,y:1},p1:{...cz,y:1},h:0,held:{id,type:'two'}}];
      cur=cz;R.P[id]={...cz,face:0,t:tb};t1=tb+0.02;if(d2(cur,g)>0.05)t1=R.walk(id,t1,netPath(cur,g),v);}
    else if(d2(cur,g)>0.05)t1=R.walk(id,t1,netPath(cur,g),vel(plen(netPath(cur,g)),MOVE_T-0.1-0.35));
    R.P[id]={x:g.x,z:g.z,face:g.face,t:t1};R.hold(id,Math.max(t1+0.1,MOVE_T),'ready',g.face);}
  R.ev(0,'coach',null,`Next: ${label}`,needs.size?'Grab a ball and go to your spot':'Go to your spot');
  return finalize(R,MOVE_T,{kind:'move',label});
}
// un rally del drill: si alguna no está donde empieza, primero se recoloca (hasta 5 s, a velocidad humana);
// las que no juegan este drill se quedan donde están y los balones que caen se recogen
function buildPlay(pos,res,rally){
  const R=Rec(),tg=startsOf(res);
  const plen=(a,b)=>{const p=netPath(a,b);let L=0;for(let i=1;i<p.length;i++)L+=d2(p[i-1],p[i]);return L;};
  let lead=0;for(const id in tg){const a=pos[id];if(a&&d2(a,tg[id])>0.3)lead=Math.max(lead,Math.min(6,0.5+plen(a,tg[id])/4.0));}
  for(const id in tg){const a=pos[id];if(lead>0&&a&&d2(a,tg[id])>0.05){R.P[id]={x:a.x,z:a.z,face:a.face,t:0};
    // si tiene que pasar al otro campo, por fuera del poste (nunca por debajo de la red)
    const path=netPath(a,tg[id]);let L=0;for(let i=1;i<path.length;i++)L+=d2(path[i-1],path[i]);
    R.walk(id,0.05,path,Math.max(1.2,L/(lead-0.1)),{face0:a.face});}}
  for(const id in res.tracks)for(const k of res.tracks[id]){const q={...k,t:k.t+lead};if(k.j)q.j={...k.j,t0:k.j.t0+lead,t1:k.j.t1+lead};(R.tracks[id]||(R.tracks[id]=[])).push(q);}
  (res.channels||[]).forEach((segs,i)=>{if(i>NEXTRA)return;R.chs[i]=segs.map(s=>({...s,t0:s.t0+lead,t1:s.t1+lead}));
    // mientras se recolocan, el balón que alguien lleva (o que está quieto) no desaparece
    const f=R.chs[i][0];if(lead>0&&f&&f.t0>0.01&&(f.held||(f.p0.z<50&&d2(f.p0,f.p1)<0.01&&f.p0.y===f.p1.y)))R.chs[i].unshift({...f,t0:0,t1:f.t0});});
  for(const e of res.events)R.events.push({...e,t:e.t+lead});
  let total=res.total+lead;
  for(const id of ALL)if(!R.tracks[id]){const a=from0(pos,id);R.key(id,0,'ready',a,{face:a.face});R.key(id,total,'ready',a,{face:a.face});}
  separate(R);
  total=fetchBalls(R,total);
  return finalize(R,total+0.3,{kind:'drill',label:DRILL.b.name,fx:res.fx||null,rally});
}

/* ---------- Nadie ocupa el mismo sitio: si dos quedan paradas a menos de medio metro, una se aparta ---------- */
function trackAt(tr,tt){if(!tr||!tr.length)return null;if(tt<=tr[0].t)return tr[0];
  for(let i=1;i<tr.length;i++)if(tr[i].t>=tt){const a=tr[i-1],b=tr[i],u=(tt-a.t)/Math.max(1e-6,b.t-a.t);return {x:a.x+(b.x-a.x)*u,z:a.z+(b.z-a.z)*u};}
  return tr[tr.length-1];}
function separate(R){
  const TK=R.tracks,ids=Object.keys(TK);for(const id of ids)TK[id].sort((a,b)=>a.t-b.t);
  ids.forEach((id,ai)=>{const tr=TK[id];
    for(let i=0;i<tr.length;i++){const k=tr[i];if(k.walk||k.j)continue;
      for(const o of ids){if(o===id||ids.indexOf(o)<ai)continue;const q=trackAt(TK[o],k.t);if(!q)continue;const d=Math.hypot(k.x-q.x,k.z-q.z);if(!isFinite(d)||d>=0.5)continue;
        let vx=k.x-q.x,vz=k.z-q.z;if(d<0.01){vx=0;vz=1;}const n=Math.hypot(vx,vz),dx=vx/n*(0.6-d),dz=vz/n*(0.6-d),ox=k.x,oz=k.z;
        // aparta todas las claves seguidas que están en ese mismo sitio
        let a=i;while(a>0&&!tr[a-1].walk&&Math.hypot(tr[a-1].x-ox,tr[a-1].z-oz)<0.05)a--;let b=i;while(b<tr.length-1&&Math.hypot(tr[b+1].x-ox,tr[b+1].z-oz)<0.05)b++;
        for(let j=a;j<=b;j++){tr[j].x+=dx;tr[j].z+=dz;}i=b;break;}}});
}
/* ---------- Flujo de balones: ningún balón se queda en el suelo ----------
   Cada balón que cae lo va a buscar la jugadora libre más cercana (o el entrenador) y lo lleva al carro más cercano.
   En los peppers lo recoge la propia pareja para seguir (esos balones van marcados con «keep»). */
function fetchBalls(R,total){
  const TK=R.tracks;let T=total;
  const keyAt=(id,tt)=>{const tr=(TK[id]||[]).slice().sort((a,b)=>a.t-b.t);let k=null;for(const q of tr){if(q.t<=tt)k=q;else break;}return k||tr[0]||null;};
  const busyIn=(id,a,b)=>(TK[id]||[]).some(q=>q.t>a+0.01&&q.t<b);
  const K=(id,t,p,pose,o)=>R.key(id,t,pose,p,o);
  for(const arr of R.chs){if(!arr)continue;arr.sort((a,b)=>a.t0-b.t0);
    for(let i=0;i<arr.length;i++){const s=arr[i];
      const parked=s.p1&&s.p1.z>50,last=i===arr.length-1&&s.p1&&s.p1.y<=0.25&&s.p1.z<50&&!s.held;
      if(!(parked&&s.p0&&s.p0.y<=0.25&&s.p0.z<50&&!s.keep)&&!last)continue;
      const p=parked?s.p0:s.p1,tFall=parked?(i>0?arr[i-1].t1:s.t0):s.t1;
      // la libre más cercana; si no hay nadie libre, se espera un poco y se vuelve a mirar
      let best=null,tLand=tFall;
      for(const wait of [0,1.5,3,4.5,6,8,10,12,14]){tLand=tFall+wait;
        for(const id of ALL){const k=keyAt(id,tLand);if(!k)continue;const d=Math.hypot(k.x-p.x,k.z-p.z),cart=CARTS.reduce((a,c)=>Math.hypot(c.x-p.x,c.z-p.z)<Math.hypot(a.x-p.x,a.z-p.z)?c:a),dc=Math.hypot(cart.x-p.x,cart.z-p.z);
          const dur=0.3+d/4+0.6+dc/3.6+0.4+Math.hypot(cart.x-k.x,cart.z-k.z)/3.6;
          if(busyIn(id,tLand,tLand+dur+0.3))continue;if(!best||d<best.d)best={id,d,k,cart,dc,dur};}
        if(best)break;}
      if(!best)continue;
      const {id,k}=best,cart=CARTS.find(c=>Math.sign(c.x)===Math.sign(p.x||1))||best.cart,fc=Math.atan2(p.x-k.x,p.z-k.z);
      const at={x:p.x+(k.x>p.x?0.35:-0.35),z:p.z},cz={x:cart.x,z:cart.z-0.45};
      // cada tramo: si cruza al otro campo, por fuera del poste y con una parada breve
      const leg=(t0,a,b,sp,face)=>{let pts=[a,b];if(a.x*b.x<0){const u=a.x/(a.x-b.x),zc=a.z+(b.z-a.z)*u;if(Math.abs(zc)<5.6){const w={x:0,z:zc>=0?5.9:-5.9};pts=[a,w,b];}}
        let tt=t0;for(let j=1;j<pts.length;j++){const q=pts[j],dd=Math.hypot(q.x-pts[j-1].x,q.z-pts[j-1].z);tt+=CLEAN?Math.max(1.0,dd/(sp*0.7)):Math.max(0.35,dd/sp);/* modo limpio: a paso humano */K(id,tt,q,'ready',{walk:true,face});if(j<pts.length-1){tt+=0.06;K(id,tt,q,'ready',{face});}}return tt;};
      const t0=tLand+0.3;K(id,t0,{x:k.x,z:k.z},'ready',{face:k.face});
      const t1=leg(t0,{x:k.x,z:k.z},at,4,fc);K(id,t1+0.2,at,'dig',{face:fc});const t2=t1+0.6;K(id,t2,at,'ready',{face:fc});
      const t3=leg(t2,at,cz,3.6,0);K(id,t3+0.3,cz,'ready',{face:0});const t4=leg(t3+0.3,cz,{x:k.x,z:k.z},3.6,k.face);
      const lie={t0:tFall,t1:t2,p0:{...p,y:BR},p1:{...p,y:BR},h:0},carry={t0:t2,t1:t3,p0:{...p,y:1.0},p1:{x:cart.x,y:0.9,z:cart.z},h:0,held:{id,type:'two'}},drop={t0:t3,t1:t3+0.001,p0:{x:cart.x,y:0.6,z:cart.z},p1:PARK0,h:0};
      if(parked)arr.splice(i,1,lie,carry,drop);else arr.push(lie,carry,drop);i+=2;
      T=Math.max(T,t4+0.3);
    }}
  return T;
}

/* ---------- Mostrar episodios y preparar el siguiente por adelantado ----------
   Mientras se ve un rally se prepara el siguiente: primero el guion (rápido) y después, una jugadora en cada
   fotograma, los pasos y posturas del motor (VBM.prepareSteps). Al acabar el rally solo hay que cambiarlo.
   Al cambiar, cada figura pasa de su postura de ese momento a la nueva en 0,35 s (fundido de posturas). */
let POS={};          // dónde está cada una al acabar el episodio que se ve
let PRE=null;        // {ep, job}: el episodio siguiente, ya calculado o calculándose
const prepJob=ep=>VBM.prepareSteps(actors,ep.tracks,{segs:ep.chans,events:ep.events,total:ep.total});
function showEpisode(ep,job){
  grabBlend();
  EPI=ep;POS=ep.posAfter;(job||prepJob(ep)).commit();
  if(ep.kind==='drill')DRILL.rally=ep.rally;
  lastCap=-2;t=0;update(0,0,true);wake();
}
function buildNext(){return buildPlay(EPI.posAfter,takeResult(),DRILL.rally+1);}
function nextEpisode(){
  if(PRE){const p=PRE;PRE=null;showEpisode(p.ep,p.job);return;}
  if(DRILL)showEpisode(buildNext());
}
function precompute(){if(PRE||!DRILL)return;const ep=buildNext();PRE={ep,job:prepJob(ep)};}
// en cada fotograma: si hace falta, se prepara el rally siguiente (como mucho unos 6 ms de trabajo por fotograma)
function preTick(){
  try{if(ready&&playing&&DRILL){
    if(!PRE){if(t>0.4&&EPI.total-t>0.2)precompute();}
    else{const t0=performance.now();while(!PRE.job.done&&performance.now()-t0<6)PRE.job.step();}}}
  catch(e){console.warn('[stage] precálculo',e);PRE=null;}
  requestAnimationFrame(preTick);
}
requestAnimationFrame(preTick);
// fundido de posturas
let BLEND=null;const BLEND_MS=350;
function grabBlend(){const nodes=[];
  for(const id in actors){const f=actors[id];if(!f||!f.pf)continue;
    f.root.traverse(n=>nodes.push([n,n.position.clone(),n.quaternion.clone()]));
    if(f.shadow)nodes.push([f.shadow,f.shadow.position.clone(),null]);}
  BLEND={t0:performance.now(),nodes,balls:balls.map(x=>[x.mesh,x.mesh.position.clone()])};}
const _bq=new THREE.Quaternion();
function applyBlend(){
  if(!BLEND)return;const u=(performance.now()-BLEND.t0)/BLEND_MS;if(u>=1){BLEND=null;return;}
  const w=u*u*(3-2*u);
  for(const [n,p,q] of BLEND.nodes){n.position.lerpVectors(p,n.position,w);if(q){_bq.copy(n.quaternion);n.quaternion.slerpQuaternions(q,_bq,w);}}
  // el balón solo se funde si está cerca (si aparece o se va del campo, cambia directamente)
  for(const [m,p] of BLEND.balls)if(m.position.z<50&&p.z<50&&m.position.distanceTo(p)<3)m.position.lerpVectors(p,m.position,w);
}
// dónde está cada una ahora mismo (para cortar un rally a medias)
function snapPositions(){const pos={};for(const id of ALL){const p=VBM.pos(actors,id,t);
  const tr=EPI.tracks[id];let face=(POS[id]||{}).face;
  if(tr&&tr.length){let k=tr[0];for(const q of tr)if(q.t<=t)k=q;face=k.face;}
  if(p)pos[id]={x:p.x,z:p.z,face};}return pos;}

/* ---------- Elegir drill, variante, sesión ---------- */
let CUR_I=0,SESSION=0;
// las que no juegan van a esperar a la banda de enfrente; el entrenador a su sitio
function targetsFor(first,b){const tg=startsOf(first);let w=0;
  for(const id of IDS)if(!tg[id])tg[id]={...WAIT(w++),face:Math.PI};
  if(!tg.C)tg.C={...COACH_REST,face:Math.PI/2};return tg;}
function startDrill(i){
  const b=SESS[SESSION].blocks[i];CUR_I=i;DRILL=makeDrill(b);skinBalls(DRILL.skins);applyRoles(DRILL.roles);
  DRILL.pending=DRILL.next();INIT_SUB=b.obj;return b;
}
// al elegir un drill se corta lo que se veía: agua solo si cambia el tipo de drill; si no, cogen balón y a su sitio
function selectDrill(i){
  PRE=null;const pos=snapPositions(),prev=DRILL?DRILL.b:null;clearDrill();
  const b=startDrill(i),tg=targetsFor(DRILL.pending,b);
  showEpisode(prev&&catOf(prev)===catOf(b)?buildMove(pos,tg,b.name,DRILL.pending):buildWater(pos,tg,b.name));
  setPlaying(true);renderCurrent();
}
function selectVariant(v,key){
  key=key||DRILL.vkey;const b=SESS[SESSION].blocks[CUR_I];if(b[key]===v)return;
  PRE=null;const pos=snapPositions();clearDrill();b[key]=v;startDrill(CUR_I);
  showEpisode(buildPlay(pos,takeResult(),1));setPlaying(true);renderLevel();
}
// primera vez: todas en el banco y agua antes del primer drill
function firstDrill(){
  const pos={};ALL.forEach(id=>pos[id]={...slotOf(id),face:id==='C'?Math.PI/2:BENCH_FACE});
  const b=startDrill(0);showEpisode(buildWater(pos,targetsFor(DRILL.pending,b),b.name));
}
// «siguiente»: otro rally desde donde están ahora
function newRally(){PRE=null;const pos=snapPositions();showEpisode(buildPlay(pos,takeResult(),DRILL.rally+1));setPlaying(true);}

/* ---------- Escena del visor: banco, agua, carros, nombres y colores de rol ---------- */
const SKIN={med:{c:'#3A3F45',s:1.45},tennis:{c:'#D4EC3A',s:0.32}};let SKINNED=[];
// aspecto de los balones de cada canal: medicinal (2 kg, más grande y gris oscuro) o pelota de tenis
function skinBalls(kinds){
  for(const k of SKINNED){k.m.material=k.mat;k.m.scale.setScalar(k.s);}SKINNED=[];if(!kinds)return;
  kinds.forEach((k,i)=>{const m=balls[i]&&balls[i].mesh;if(!k||!m||!SKIN[k])return;SKINNED.push({m,mat:m.material,s:m.scale.x});
    m.material=new THREE.MeshStandardMaterial({color:SKIN[k].c,roughness:.75});m.scale.setScalar(SKIN[k].s);});
}
// nombres flotantes encima de cada jugadora: apagados de momento (ST-1); se encienden con true
const SHOW_NAMES=false;
const LABELS={};
function nameTag(txt,bg){
  const c=document.createElement('canvas'),g=c.getContext('2d');c.width=1024;c.height=256;g.scale(2,2);   // al doble: nítido en el iPhone
  g.font='700 68px "Barlow Condensed", sans-serif';const w=Math.min(500,g.measureText(txt).width+44);
  g.fillStyle=bg;g.beginPath();g.roundRect((512-w)/2,14,w,100,26);g.fill();
  g.fillStyle=bg===C.gold?'#1C232C':bg===C.pale?'#15202B':'#ffffff';g.textAlign='center';g.textBaseline='middle';g.fillText(txt,256,66);
  const tx=new THREE.CanvasTexture(c);tx.anisotropy=ANISO;
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tx,depthTest:false,transparent:true}));sp.scale.set(2.0,0.5,1);sp.renderOrder=12;return sp;
}
function sceneSetup(){
  for(const p of PEOPLE)addActor(p.id,C.pale);addActor('C',C.coach,{ponytail:false});
  for(let i=0;i<=NEXTRA;i++)balls.push(newBallMesh());
  // banco y botellas de agua junto a la banda
  const bench=box(10.4,0.42,0.5,mat('#6B7C8C'));bench.position.set(0,0.21,-7.15);scene.add(bench);
  for(let i=0;i<PEOPLE.length;i++){const b=cyl(0.07,0.07,0.26,mat(i%2?'#49A7DD':'#E2EBF2'),12);b.position.set(SLOT(i).x,0.55,-7.1);scene.add(b);}
  // carros de balones en la banda de enfrente
  for(const c of CARTS){const g=new THREE.Group();const bx=box(0.9,0.5,0.6,mat('#2A3542'));bx.position.y=0.55;g.add(bx);
    for(let i=0;i<5;i++){const b=new THREE.Mesh(new THREE.SphereGeometry(0.11,12,8),mat(i%2?'#F2B630':'#2D7DB2'));b.position.set(-0.25+0.12*i,0.88,(i%2)*0.12-0.06);g.add(b);}
    for(const sx of [-0.38,0.38])for(const sz of [-0.22,0.22]){const l=cyl(0.02,0.02,0.3,mat('#6B7C8C'),6);l.position.set(sx,0.15,sz);g.add(l);}
    g.position.set(c.x,0,c.z);scene.add(g);}
  if(SHOW_NAMES)for(const p of PEOPLE){const sp=nameTag(p.name,C.pale);scene.add(sp);LABELS[p.id]=sp;}
}
// el color de la camiseta (y del nombre) solo marca los roles que el drill necesita
const JC={};
function paint(id,role){const f=actors[id];if(!f)return;const col=ROLE_COLOR[role]||C.pale,from=JC[id]||C.pale;
  if(col!==from){const mf=mat(from),mt=mat(col);f.root.traverse(o=>{if(o.isMesh&&o.material===mf)o.material=mt;});JC[id]=col;}
  const lb=LABELS[id];if(lb&&lb.userData.role!==role){const p=PEOPLE.find(x=>x.id===id);lb.material.map.dispose();lb.material.map=nameTag(p.name,ROLE_COLOR[role]||C.pale).material.map;lb.material.needsUpdate=true;lb.userData.role=role;}}
function applyRoles(roles){for(const id of IDS)paint(id,roles[id]||'O');}
// después de dibujar cada fotograma: efectos del drill, marcador, nombres y fundido
let lastBoard=null;
function afterUpdate(t){
  if(DRILL&&DRILL.frame)DRILL.frame(t,EPI.fx);   // ondas del silbato, música
  let bd=null;for(const e of EPI.events)if(e.board&&!e.silent&&e.t<=t+1e-3)bd=e;
  if(bd!==lastBoard){lastBoard=bd;BOARD.hidden=!bd;if(bd)BOARD.innerHTML='<h3>Scoreboard</h3><table class="table table-xs"><tbody>'+bd.board.map(([a,b])=>`<tr><td>${esc(a)}</td><td class="text-right whitespace-nowrap">${esc(b)}</td></tr>`).join('')+'</tbody></table>';}
  for(const id in LABELS){const f=actors[id];if(!f)continue;const p=VBM.pos(actors,id,t)||f.root.position;LABELS[id].position.set(p.x,2.35,p.z);}
  applyBlend();
}

/* ---------- Fluidez: contador de fps (#fps al final del enlace) y calidad adaptable ----------
   Cuenta los fotogramas que de verdad se pintan. Si mientras se reproduce pasan 3 s seguidos por debajo de 45 fps,
   baja medio punto la resolución de dibujo, pero nunca por debajo de 2 píxeles por punto en pantallas de alta
   densidad (iPhone, iPad, Mac): así nunca se ve borroso. Si después va sobrado (4 s a 57 fps o más), vuelve a subir. */
const PERF={on:/fps/.test(location.hash),fine:true,n:0,t0:performance.now(),fps:60,low:0,high:0,cap:null};
let perfBox=null;
function perfApplyCap(){const w=stage.clientWidth,h=stage.clientHeight,c=dprFor(w,h);if(Math.abs(renderer.getPixelRatio()-c)>0.01){renderer.setPixelRatio(c);renderer.setSize(w,h,false);wake();}}
function perfTick(now){
  // dedos solo cuando se acerca la cámara (con todo el campo a la vista no se ven y son 26 piezas por jugadora)
  const fine=cam.zoom>=2.2;VBM.detail(actors,fine);if(fine!==PERF.fine){PERF.fine=fine;wake();}
  PERF.n++;const dt=now-PERF.t0;
  if(dt>=1000){PERF.fps=PERF.n*1000/dt;PERF.n=0;PERF.t0=now;
    if(playing&&!document.hidden&&onScreen){PERF.low=PERF.fps<45?PERF.low+1:0;PERF.high=PERF.fps>=57?PERF.high+1:0;
      const pr=renderer.getPixelRatio(),floor=Math.min(2,DPR_MAX());
      if(PERF.low>=3&&pr>floor+0.01){PERF.cap=Math.max(floor,pr-0.5);perfApplyCap();PERF.low=0;}
      else if(PERF.high>=4&&PERF.cap!=null){PERF.cap=PERF.cap+0.5>=DPR_MAX()?null:PERF.cap+0.5;perfApplyCap();PERF.high=0;}}
    if(PERF.on){if(!perfBox){perfBox=document.createElement('div');perfBox.className='perf';perfBox.setAttribute('aria-hidden','true');document.body.appendChild(perfBox);}
      const i=renderer.info.render;perfBox.textContent=`${PERF.fps.toFixed(0)} fps · ${i.calls} draw calls · ${(i.triangles/1000).toFixed(0)}k triangles · ${renderer.getPixelRatio().toFixed(2)}x`;}}
  requestAnimationFrame(perfTick);
}
requestAnimationFrame(perfTick);

// acceso para las pruebas automáticas
window.VIEW={get actors(){return actors;},get ep(){return EPI;},get drill(){return DRILL&&DRILL.b.name;},get rally(){return DRILL&&DRILL.rally;},
  select:i=>selectDrill(i),next:()=>nextEpisode(),get total(){return EPI.total;},get caps(){return EPI.caps;},get events(){return EPI.events;},
  pause:()=>setPlaying(false),play:()=>setPlaying(true),set speed(v){speed=v;},get t(){return t;},seek:x=>seek(x),
  get perf(){const i=renderer.info;return {fps:PERF.fps,calls:i.render.calls,tris:i.render.triangles,geos:i.memory.geometries,dpr:renderer.getPixelRatio()};}};

/* ---------- Grabación de vídeos (P3): VIEW.rec ----------
   Para grabar un drill fotograma a fotograma (scripts/video/render.py). No cambia nada del uso normal:
   solo se usa si alguien llama a estas funciones. El drill empieza ya en su formación (sin agua ni cambio de sitio),
   el reloj está parado y quien graba pide cada fotograma con renderAt(t). */
VIEW.rec={
  // empieza el drill del bloque bi de la sesión si; variant: la variante en el campo key del bloque (o null)
  start(si,bi,variant,key){
    PRE=null;setPlaying(false);clearDrill();SESSION=si;
    const blk=SESS[si].blocks[bi];if(variant)blk[key||'variant']=variant;
    // cámara isométrica fija, un poco más abierta para que quepa toda la base de la pista en 16:9
    setCam('iso',true);cam.zoom=0.86;cam.updateProjectionMatrix();
    const b=startDrill(bi),pos=targetsFor(DRILL.pending,b);
    showEpisode(buildPlay(pos,takeResult(),1));BLEND=null;setPlaying(false);
    return VIEW.rec.info();},
  // el rally siguiente, desde donde acabó el anterior
  next(){PRE=null;showEpisode(buildNext());BLEND=null;setPlaying(false);return VIEW.rec.info();},
  // lo que el script necesita para comprobar el episodio
  info(){return {total:EPI.total,kind:EPI.kind,rally:EPI.rally,events:EPI.events.map(e=>({t:e.t,kind:e.kind,actor:e.actor,main:e.main,sub:e.sub||'',silent:!!e.silent})),
    start:Object.fromEntries(Object.entries(EPI.tracks).map(([id,tr])=>[id,{x:tr[0].x,z:tr[0].z}])),end:EPI.posAfter};},
  // dibuja el instante t (dt: tiempo desde el fotograma anterior; snap: saltar sin suavizar)
  renderAt(tt,dt,snap){t=Math.max(0,Math.min(EPI.total,tt));update(t,dt,!!snap);controls.update();renderer.render(scene,cam);return t;},
  // dónde está cada una en t (para comparar la formación del final con la del principio)
  posAt(tt){const out={};for(const id of ALL){const p=VBM.pos(actors,id,tt);if(p)out[id]={x:p.x,z:p.z};}return out;}
};

/* ---------- Arranque: se espera a las fuentes de los rótulos (como mucho 3 s) ---------- */
const fontWait=document.fonts&&document.fonts.load?Promise.race([Promise.all([document.fonts.load('700 64px "Barlow Condensed"'),document.fonts.load('600 14px Barlow')]).catch(()=>{}),new Promise(r=>setTimeout(r,3000))]):Promise.resolve();
fontWait.then(()=>{
  sceneSetup();renderSessions();renderDrills();firstDrill();renderCurrent();camMenu();
  resize();setCam('iso',true);update(0,0,true);ready=true;setPlaying(playing);
});

/* ===== ui.js ===== */
// Marca ROLE: drills por roles y todos los 6 vs 6 (Nadir, 16-dic).
/* ---------- Interfaz: sesiones, botones de drill, variantes, ficha del drill actual y programación ----------
   Junto al tag del drill no se escribe el nivel (revisión de Nadir, 8-dic): el nivel queda solo en sessions.py. */
// tag de cada bloque (color de su tarjeta, de la barra y del Schedule): [nombre, color, color del texto sobre el color]
const TAG={warm:['Warm-up','#8E6BD8','#fff'],ball:['Ball control','#2F7FB0','#fff'],serve:['Serve','#D9AE2B','#15202B'],pass:['Pass','#1C9C94','#fff'],
  set:['Set','#EE7A35','#fff'],attack:['Attack','#D64545','#fff'],block:['Block','#4F5BD5','#fff'],defense:['Defense','#B4508A','#fff'],
  six:['6 vs 6','#1E8F6E','#fff'],cool:['Cool-down','#94A3AE','#fff']};
const tagOf=b=>TAG[b.tag]||TAG.cool;   // viene de sessions.py
const catOf=b=>b.cat;                   // tipo de drill (para saber cuándo hay agua entre dos drills)
// distintivo de los tests y de los drills por roles: va en el propio bloque, no en la leyenda
// resultados medidos (p. ej. el Serving test del 3-dic): nombre y valor en dos columnas
const resultsHTML=b=>b.results?`<p class="rest">Results</p><div class="res">${b.results.map(([n,v])=>`<span>${esc(n)}</span><b>${esc(String(v))}</b>`).join('')}</div>`:'';
// «Cues and focus» (supervisor de la FLVB, 16-dic): qué se enseña, claves y correcciones, y criterio de éxito.
// Los bloques sin ficha de foco (cool-downs) enseñan solo sus claves, como antes.
const cuesHTML=b=>{const all=[...b.cues,...(b.fix||[])],ul=all.length?`<ul>${all.map(c=>`<li>${esc(c)}</li>`).join('')}</ul>`:'';
  return b.teach?`<div class="cf"><p class="cfh">Cues and focus</p><p><b>Focus</b> ${esc(b.teach)}</p>${ul}<p><b>Success</b> ${esc(b.success)}</p></div>`:ul;};
// organización de ese día (p. ej. dos grupos para que nadie espere en fila)
const noteHTML=b=>b.note?`<p class="dnote"><b>This session</b> ${esc(b.note)}</p>`:'';
const kindMark=b=>b.cat==='test'?'<em class="mk test">Test</em>':(b.cat==='role'||b.cat==='six')?'<em class="mk role">Role</em>':'';
const clock=(st,m)=>{const[h,mm]=st.split(':').map(Number);const x=h*60+mm+m,hh=Math.floor(x/60);return (hh>12?hh-12:hh)+':'+String(x%60).padStart(2,'0');};
/* ---------- Sesión: la fecha de la cabecera abre la lista de sesiones ----------
   Menú sencillo: fecha y nombre corto de cada sesión (la activa con un punto naranja) y, al final, la programación.
   Se cierra al elegir, al tocar fuera o con Escape; con las flechas se pasa de una opción a otra. */
const PICK=$('pick'),SMENU=$('smenu');
function setMenu(open){
  SMENU.classList.toggle('open',open);PICK.setAttribute('aria-expanded',open);
  if(open){const on=SMENU.querySelector('[aria-checked="true"]')||SMENU.querySelector('button');on&&on.focus({preventScroll:true});}
}
PICK.onclick=()=>setMenu(!SMENU.classList.contains('open'));
document.addEventListener('click',e=>{if(!SMENU.classList.contains('open'))return;if(!SMENU.contains(e.target)&&!PICK.contains(e.target))setMenu(false);});
SMENU.addEventListener('keydown',e=>{
  const bs=[...SMENU.querySelectorAll('button')],i=bs.indexOf(document.activeElement);
  if(e.key==='Escape'){e.preventDefault();setMenu(false);PICK.focus();}
  else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();bs[(i+(e.key==='ArrowDown'?1:bs.length-1))%bs.length].focus();}
  else if(e.key==='Tab')setMenu(false);
});
function renderSessions(){
  const s=SESS[SESSION];
  SMENU.innerHTML=SESS.map((x,i)=>`<button type="button" class="srow" role="menuitemradio" data-s="${i}" aria-checked="${i===SESSION}"><i></i><b>${esc(x.date)}</b><span>${esc(x.short)}</span></button>`).join('')
    +'<hr><button type="button" class="srow sch" role="menuitem" id="schedBtn" aria-haspopup="dialog"><span>Schedule</span><svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 6l6 6-6 6"/></svg></button>';
  SMENU.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{setMenu(false);if(+b.dataset.s===SESSION)return;SESSION=+b.dataset.s;renderSessions();renderDrills();selectDrill(0);});
  $('schedBtn').onclick=()=>{setMenu(false);openSchedule();};
  $('pickDate').textContent=s.date;$('title').textContent=s.title;$('obs').hidden=!s.observed;
  // debajo del título: la semana y lo que se trabaja en ella (8-dic: más claro que sueltos los fundamentos del día)
  $('meta').textContent=s.week;
}
// el marcador está dentro de la escena (lo rellena el visor en cada fotograma)
const BOARD=document.getElementById('board');
function renderDrills(){
  const s=SESS[SESSION];let m=0;
  $('drills').innerHTML=s.blocks.map((b,i)=>{const a=clock(s.start,m);m+=b.mins;
    // una sola línea: número, nombre y, a la derecha, la duración
    return `<div class="item card bg-base-100 border border-base-300 overflow-hidden" role="listitem" style="--c:${tagOf(b)[1]}"><button class="drill" data-i="${i}" aria-expanded="false"><span class="n">${i+1}</span><span class="dn">${esc(b.name)}${kindMark(b)}</span><span class="dt">${b.mins}′</span></button><div class="body"><div><div class="in"></div></div></div></div>`;}).join('');
  $('drills').querySelectorAll('[data-i]').forEach(x=>x.onclick=()=>selectDrill(+x.dataset.i));
  // la misma lista, en el menú de la barra del drill
  DMENU.innerHTML=s.blocks.map((b,i)=>`<button type="button" class="drow" role="menuitemradio" data-d="${i}" aria-checked="false" style="--c:${tagOf(b)[1]}"><i></i><b>${i+1}</b><span>${esc(b.name)}</span><small>${b.mins}′</small></button>`).join('');
  DMENU.querySelectorAll('[data-d]').forEach(x=>x.onclick=()=>{setDMenu(false);if(+x.dataset.d!==CUR_I)selectDrill(+x.dataset.d);});
}
/* ---------- Barra del drill: donde la lista no cabe (iPhone, iPad vertical) ----------
   ‹ › pasan al drill anterior o siguiente; el nombre abre la lista de drills (hacia arriba) y «i» enseña su ficha
   encima de la escena. Así nada se sale de la pantalla y no hay scroll en ningún sitio. */
const DMENU=$('dmenu'),DNAME=$('dname'),DCARD=$('dcard');
function setDMenu(open){DMENU.classList.toggle('open',open);DNAME.setAttribute('aria-expanded',open);
  if(open){setCard(false);const on=DMENU.querySelector('[aria-checked="true"]');on&&on.focus({preventScroll:true});}}
function setCard(open){DCARD.hidden=false;DCARD.classList.toggle('open',open);$('dinfo').setAttribute('aria-pressed',open);if(open)setDMenu(false);}
DNAME.onclick=()=>setDMenu(!DMENU.classList.contains('open'));
$('dinfo').onclick=()=>setCard(!DCARD.classList.contains('open'));
$('dclose').onclick=()=>{setCard(false);$('dinfo').focus();};
const nBlocks=()=>SESS[SESSION].blocks.length;
$('dprev').onclick=()=>selectDrill((CUR_I+nBlocks()-1)%nBlocks());
$('dnext').onclick=()=>selectDrill((CUR_I+1)%nBlocks());
document.addEventListener('click',e=>{if(DMENU.classList.contains('open')&&!DMENU.contains(e.target)&&!DNAME.contains(e.target))setDMenu(false);});
DMENU.addEventListener('keydown',e=>{const bs=[...DMENU.querySelectorAll('button')],i=bs.indexOf(document.activeElement);
  if(e.key==='Escape'){e.preventDefault();setDMenu(false);DNAME.focus();}
  else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();bs[(i+(e.key==='ArrowDown'?1:bs.length-1))%bs.length].focus();}
  else if(e.key==='Tab')setDMenu(false);});
DCARD.addEventListener('keydown',e=>{if(e.key==='Escape'){setCard(false);$('dinfo').focus();}});
// el drill elegido se despliega con su ficha; los demás se quedan plegados
function renderCurrent(){
  renderLevel();
  const i=CUR_I,b=SESS[SESSION].blocks[i];
  document.querySelectorAll('#drills .item').forEach((x,j)=>{const on=j===i;x.classList.toggle('on',on);x.querySelector('.drill').setAttribute('aria-expanded',on);
    const box=x.querySelector('.in');
    // ficha compacta: tipo y nivel en una línea, objetivo, descripción, claves y material (sin scroll dentro del cuadro)
    box.innerHTML=on?`<p class="tg"><span class="badge badge-xs border-0" style="background:${tagOf(b)[1]};color:${tagOf(b)[2]}">${tagOf(b)[0]}</span>${b.tag2?`<span class="badge badge-xs border-0" style="background:${TAG[b.tag2][1]};color:${TAG[b.tag2][2]}">${TAG[b.tag2][0]}</span>`:''}${kindMark(b)}</p>
     <p><b>${esc(b.obj)}</b> ${esc(b.desc)}</p>
     ${noteHTML(b)}${cuesHTML(b)}${b.eq?`<p class="eq opacity-70">${esc(b.eq)}</p>`:''}${resultsHTML(b)}`:'';
    if(on)setTimeout(()=>x.scrollIntoView({block:'nearest',behavior:'smooth'}),360);});
  // barra del drill y su ficha
  const col=tagOf(b)[1];$('dcol').style.background=col;$('dnum').textContent=`${i+1}/${SESS[SESSION].blocks.length}`;$('dlabel').textContent=b.name;
  DMENU.querySelectorAll('[data-d]').forEach(x=>x.setAttribute('aria-checked',+x.dataset.d===i));
  $('dcardIn').innerHTML=`<p class="dk" style="color:${col}">${tagOf(b)[0]}${b.tag2?' · '+TAG[b.tag2][0]:''}${b.cat==='test'?' · Test':(b.cat==='role'||b.cat==='six')?' · Role based':''} · ${b.mins}′</p><h2>${esc(b.name)}</h2>
   <p><b>${esc(b.obj)}</b> ${esc(b.desc)}</p>${noteHTML(b)}${cuesHTML(b)}${b.eq?`<p class="eq">Equipment: ${esc(b.eq)}</p>`:''}${resultsHTML(b)}`;
}
function renderLevel(){
  const b=SESS[SESSION].blocks[CUR_I];
  // un grupo de botones por cada tipo de variante: la principal del drill y las extra (groups)
  const gs=!DRILL?[]:[...(DRILL.variants?[{key:DRILL.vkey,list:DRILL.variants,def:DRILL.vdef}]:[]),...DRILL.groups];
  $('vars').innerHTML=gs.map(g=>'<div class="join join-vertical shadow-sm">'+g.list.map(([k,l])=>{const on=k===(b[g.key]||g.def||g.list[0][0]);return `<button class="btn btn-xs join-item ${on?'btn-primary':'bg-base-100'}" data-var="${k}" data-key="${g.key}" aria-pressed="${on}">${l}</button>`;}).join('')+'</div>').join('')
    // música de JumpSync: el navegador solo deja sonar después de pulsar
    +(DRILL&&DRILL.sound?`<button class="btn btn-xs ${MUSIC.on?'btn-primary':'bg-base-100'} snd" id="snd" aria-pressed="${MUSIC.on}">Sound ${MUSIC.on?'on':'off'}</button>`:'');
  $('vars').querySelectorAll('[data-var]').forEach(x=>x.onclick=()=>selectVariant(x.dataset.var,x.dataset.key));
  const sb=document.getElementById('snd');if(sb)sb.onclick=()=>{MUSIC.toggle();renderLevel();};
}
// vistas: solo se ve la activa; al pulsarla se despliegan las demás
function camMenu(){
  const cams=document.querySelector('.cams');if(!cams)return;
  cams.querySelectorAll('[data-cam]').forEach(b=>{if(b.getAttribute('aria-pressed')==='true')b.setAttribute('aria-haspopup','true');});
  cams.addEventListener('click',e=>{const b=e.target.closest('[data-cam]');if(!b)return;
    if(b.getAttribute('aria-pressed')==='true'&&!cams.classList.contains('open')){cams.classList.add('open');b.setAttribute('aria-expanded','true');e.stopImmediatePropagation();return;}
    cams.classList.remove('open');cams.querySelectorAll('[data-cam]').forEach(x=>x.removeAttribute('aria-expanded'));},true);
  document.addEventListener('click',e=>{if(!cams.contains(e.target))cams.classList.remove('open');});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')cams.classList.remove('open');});
}
// «siguiente»: otro rally desde donde están ahora (N en el teclado)
$('next').title='New rally (N)';$('next').onclick=newRally;
/* ---------- Programación del stage: columnas = fechas; cada bloque mide lo que dura ----------
   Sin scroll: los minutos se reparten en el alto que haya (con un mínimo para que se lea el nombre de los bloques cortos)
   y la letra de cada bloque se ajusta hasta que cabe entera. En pantallas pequeñas se ve un día cada vez, con flechas.
   Pulida siguiendo unslop (Damir Sokolovsky, @heydamir, CC BY 4.0): fondo neutro, el tag como línea de color y el
   naranja oscuro solo en el bloque elegido. */
const hclock=(st,m)=>{const[h,mm]=st.split(':').map(Number);const x=h*60+mm+m;return Math.floor(x/60)+':'+String(x%60).padStart(2,'0');};
let SC_SEL=[0,0];
const SCHED=$('sched'),SC_GAP=3,SC_MIN=24;
// un día cada vez cuando la semana entera no cabe (iPhone en vertical y en horizontal)
const scOneDay=()=>innerWidth<700||innerHeight<520;
function renderSchedule(){
  // leyenda: los tags de las fases del entrenamiento (la vuelta a la calma sigue en gris, sin leyenda)
  $('scLegend').innerHTML=Object.entries(TAG).filter(([k])=>k!=='cool').map(([,[l,c]])=>`<span style="--c:${c}"><i></i>${l}</span>`).join('');
  $('scGrid').innerHTML=SESS.map((s,si)=>{
    const [wd,...d]=s.date.split(' '),mark=s.exam?' · Exam':s.observed?' · Observed':'';
    const blocks=s.blocks.map((b,bi)=>`<button class="sc-blk" style="--c:${tagOf(b)[1]}" data-s="${si}" data-b="${bi}" data-m="${b.mins}" aria-pressed="false" aria-label="${esc(s.date)}, ${esc(b.name)}, ${b.mins} min, ${tagOf(b)[0]}${b.cat==='test'?', test':(b.cat==='role'||b.cat==='six')?', role based':''}"><span class="nm">${esc(b.name).replace(/([a-z])([A-Z])/g,'$1\u200b$2')}${kindMark(b)}</span></button>`).join('');
    return `<div class="sc-col" data-s="${si}"><div class="sc-head"><small>${esc(wd)} · ${hclock(s.start,0)}${mark}</small><b>${esc(d.join(' '))}</b><em>${esc(s.short)}</em></div><div class="sc-body">${blocks}</div></div>`;
  }).join('');
  scShow(...SC_SEL);
}
// alto de cada bloque: proporcional a sus minutos, con el mismo factor en todas las columnas y un mínimo legible
function scLayout(){
  if(!SCHED.open)return;
  const one=scOneDay();SCHED.classList.toggle('oneday',one);
  document.querySelectorAll('.sc-col').forEach(c=>c.hidden=one&&+c.dataset.s!==SC_SEL[0]);
  if(one){const s=SESS[SC_SEL[0]];$('scDay').textContent=`${s.date} · ${hclock(s.start,0)}${s.exam?' · Exam':s.observed?' · Observed':''}`;}
  fitText($('scDetail'),14,10);   // primero la ficha: su alto decide cuánto sitio queda para la semana
  const cols=[...document.querySelectorAll('.sc-col')].filter(c=>!c.hidden);
  const H=Math.min(...cols.map(c=>c.querySelector('.sc-body').clientHeight));
  // el factor (px por minuto) más grande con el que todas las columnas caben
  let pm=40;
  for(const c of cols){const ms=[...c.querySelectorAll('.sc-blk')].map(x=>+x.dataset.m),free=H-SC_GAP*(ms.length-1);
    let lo=0,hi=40;for(let k=0;k<30;k++){const mid=(lo+hi)/2,tot=ms.reduce((a,m)=>a+Math.max(SC_MIN,m*mid),0);if(tot<=free)lo=mid;else hi=mid;}
    pm=Math.min(pm,lo);}
  for(const c of cols)c.querySelectorAll('.sc-blk').forEach(x=>{x.style.height=Math.max(SC_MIN,+x.dataset.m*pm)+'px';});
  // letra: la más grande (13 px como mucho) con la que el nombre se ve entero
  for(const c of cols)c.querySelectorAll('.sc-blk').forEach(x=>fitText(x,13,8));
}
function fitText(el,max,min){
  let f=max;el.style.fontSize=f+'px';
  while(f>min&&(el.scrollHeight>el.clientHeight+1||el.scrollWidth>el.clientWidth+1)){f-=0.5;el.style.fontSize=f+'px';}
}
// ficha del bloque elegido, con el botón para verlo en el simulador
function scShow(si,bi){
  SC_SEL=[si,bi];const s=SESS[si],b=s.blocks[bi],sec=b.secondary||[];
  let m=0;for(let i=0;i<bi;i++)m+=s.blocks[i].mins;
  document.querySelectorAll('.sc-blk').forEach(x=>x.setAttribute('aria-pressed',x.dataset.s==si&&x.dataset.b==bi));
  const d=$('scDetail');d.style.setProperty('--c',tagOf(b)[1]);
  d.innerHTML=`<p class="meta">${esc(s.date)} · ${hclock(s.start,m)}–${hclock(s.start,m+b.mins)} · ${b.mins} min · <b style="color:${tagOf(b)[1]}">${tagOf(b)[0]}</b>${kindMark(b)}</p>
    <h3>${esc(b.name)}</h3>
    <p><b>${esc(b.main||'—')}</b> · ${esc(b.obj)}</p>
    ${cuesHTML(b)}
    ${sec.length?`<p class="sec">Also: ${sec.map(esc).join(', ')}</p>`:''}
    <button class="btn btn-sm btn-primary" id="scOpen">Open in simulator</button>`;
  $('scOpen').onclick=()=>{SCHED.close();SESSION=si;renderSessions();renderDrills();selectDrill(bi);};
  scLayout();
}
$('scGrid').addEventListener('click',e=>{const x=e.target.closest('.sc-blk');if(x)scShow(+x.dataset.s,+x.dataset.b);});
// un día cada vez: ‹ › pasan de sesión (y eligen su primer bloque)
const scStep=k=>{const si=(SC_SEL[0]+k+SESS.length)%SESS.length;scShow(si,0);};
$('scPrev').onclick=()=>scStep(-1);$('scNext').onclick=()=>scStep(1);
SCHED.addEventListener('keydown',e=>{if(!scOneDay())return;if(e.key==='ArrowLeft'){e.preventDefault();scStep(-1);}else if(e.key==='ArrowRight'){e.preventDefault();scStep(1);}});
// al abrir: la sesión y el drill que se ven en el simulador
function openSchedule(){SC_SEL=[SESSION,CUR_I||0];renderSchedule();SCHED.showModal();requestAnimationFrame(scLayout);}
new ResizeObserver(()=>scLayout()).observe(SCHED);
SCHED.addEventListener('click',e=>{if(e.target===SCHED)SCHED.close();});
$('schedClose').onclick=()=>SCHED.close();

})();
