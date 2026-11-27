// Themed skies. Each stage load bakes a high-resolution procedural sky (equirectangular, HDR) on the GPU once,
// then the sky dome only samples it (+ cheap twinkle and pulse animation). Distant 3D landmarks add parallax depth.
import * as THREE from 'three';
import * as M from './models.js';

const STYLE = { keyboard: 0, aio: 1, gpu: 2, ram: 3, io: 4, monitor: 5, cpu: 6, caseOut: 7, caseIn: 8 };

/* ------------------------------------------------------------------ bake shader */
const BAKE_FS = `precision highp float;
uniform int uStyle; uniform float uSeed; varying vec2 vUv;
#define PI 3.14159265
float h1(float n){ return fract(sin(n*127.1+uSeed*31.7)*43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7))+uSeed*17.3)*43758.5453); }
float h3(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7))+uSeed*11.1)*43758.5453); }
float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float s=0., a=.5; for(int i=0;i<6;i++){ s+=a*n3(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s; }
float ridge(vec3 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*(1.-abs(n3(p)*2.-1.)); p=p*2.1+vec3(3.1,1.7,5.3); a*=.5; } return s; }
vec3 hsv(float h,float s,float v){ vec3 k=clamp(abs(mod(h*6.+vec3(0,4,2),6.)-3.)-1.,0.,1.); return v*mix(vec3(1),k,s); }
float box(vec2 p, vec2 b, float r){ vec2 d=abs(p)-b+r; return length(max(d,0.))+min(max(d.x,d.y),0.)-r; }
void main(){
  float az=(vUv.x-.5)*2.*PI, el=(vUv.y-.5)*PI;
  vec3 d=vec3(cos(el)*cos(az), sin(el), cos(el)*sin(az));
  float h=d.y, up=smoothstep(-.05,.6,h);
  vec3 c=vec3(0.); float pm=0.;   // rgb = added light (HDR), a = animated pulse mask
  if(uStyle==0){ // KEYBOARD: RGB light strips across a dark gaming room, soft bokeh from LEDs
    for(int k=0;k<4;k++){ float fk=float(k); float y=.12+fk*.11+.05*sin(az*(2.+fk)+uSeed+fk*1.7)+.04*(fbm(d*3.+fk)-.5);
      float b=exp(-pow((h-y)*(26.-fk*3.),2.)); c+=hsv(fract(az/(2.*PI)*(1.+fk*.5)+fk*.25+uSeed*.1),.85,.55)*b; pm+=b*.7; }
    vec2 g=vec2(az*9.,h*14.); vec2 id=floor(g); vec2 f=fract(g)-.5; float r=h2(id);
    if(r>.78){ vec2 o=vec2(h2(id+3.),h2(id+7.))-.5; float dd=length(f-o*.5); c+=hsv(h2(id+1.),.7,.35)*smoothstep(.32,.08,dd)*smoothstep(.95,.8,h)*smoothstep(0.,.1,h); }
    c+=vec3(.08,.03,.16)*fbm(d*2.5)*up;
  } else if(uStyle==1){ // AIO: coolant ceiling with caustics, god rays and bubbles
    vec2 q=d.xz/(max(h,.02)+.25);
    float ca=pow(ridge(vec3(q*1.6,uSeed)),3.2); c+=vec3(.12,.85,.95)*ca*up*.9; pm+=ca*up;
    float rays=pow(max(0.,n3(vec3(az*14.,0.,uSeed))*1.4-.4),2.5)*smoothstep(0.,.9,h); c+=vec3(.2,.9,1.)*rays*.35;
    vec2 g=vec2(az*20.,h*30.); vec2 id=floor(g), f=fract(g)-.5; if(h2(id)>.93){ float r=length(f); c+=vec3(.5,1.,1.)*(smoothstep(.22,.17,r)-smoothstep(.15,.1,r)*.6)*.8*up; }
    c+=vec3(0.,.08,.1)*fbm(d*3.)*up;
  } else if(uStyle==2){ // GPU: circuit traces with vias, green haze
    vec2 g=vec2(az*34.,h*22.); vec2 id=floor(g), f=fract(g)-.5; float r=h2(id), r2=h2(id+9.);
    float t=0.; if(r<.45) t=smoothstep(.06,.02,abs(f.y)); else if(r<.8) t=smoothstep(.06,.02,abs(f.x)); if(r2>.9) t=max(t,smoothstep(.18,.12,length(f))-smoothstep(.09,.05,length(f))*.7);
    t*=smoothstep(.02,.25,h)*step(.35,fbm(d*4.)); c+=vec3(.2,1.,.45)*t*.9; pm+=t;
    c+=vec3(.02,.14,.06)*pow(fbm(d*2.2+vec3(uSeed)),2.)*2.*up;
    float neb=pow(fbm(d*1.4+9.),3.)*up; c+=vec3(.1,.5,.2)*neb*.6;
  } else if(uStyle==3){ // RAM: falling data columns and a faint memory-cell lattice
    float col=floor(az*70.), cr=h1(col); float y=fract(h*24.+cr*7.); float cell=step(.25,fract(h*48.))*step(.2,fract(az*70.));
    float tr=smoothstep(.0,1.,y)*step(.55,cr)*cell; c+=vec3(.95,.3,1.)*tr*.55*up; pm+=tr*up;
    vec2 gg=fract(vec2(az*24.,h*16.)); float lat=max(smoothstep(.04,.0,abs(gg.x-.5)),smoothstep(.04,.0,abs(gg.y-.5))); c+=vec3(.35,.18,.8)*lat*.12*up;
    c+=vec3(.12,.04,.2)*fbm(d*2.6)*up;
  } else if(uStyle==4){ // REAR I/O: industrial dusk - hazy sun, layered smog clouds, tower lights
    vec3 sd=normalize(vec3(-.35,.08,-1.)); float sun=max(0.,dot(d,sd));
    c+=vec3(1.6,.6,.18)*pow(sun,90.)*2.5+vec3(1.,.35,.12)*pow(sun,8.)*.5;
    float cl=fbm(vec3(az*2.,h*7.,uSeed)); float band=smoothstep(.02,.18,h)*smoothstep(.55,.15,h);
    c+=mix(vec3(.25,.08,.06),vec3(.9,.4,.16),pow(sun,4.))*pow(cl,2.2)*band*1.2;
    vec2 g=vec2(az*60.,h*80.); vec2 id=floor(g), f=fract(g)-.5; if(h2(id)>.985 && h<.12){ float l=smoothstep(.25,.0,length(f)); c+=vec3(1.4,.35,.1)*l; pm+=l; }
  } else if(uStyle==5){ // MONITOR: giant subpixel grid, scanlines, glowing windows, a few dead pixels
    vec2 g=vec2(az*240.,h*160.); vec2 f=fract(g); float sub=floor(fract(g.x/3.)*3.);
    vec3 px=sub<1.?vec3(1.,.1,.1):sub<2.?vec3(.1,1.,.1):vec3(.2,.2,1.); float m=smoothstep(.0,.2,f.x)*smoothstep(1.,.8,f.x)*smoothstep(0.,.25,f.y)*smoothstep(1.,.75,f.y);
    c+=px*m*.05*up*(.6+.4*fbm(d*3.));
    for(int k=0;k<5;k++){ float fk=float(k); vec2 ce=vec2((h1(fk)-.5)*5.,.2+h1(fk+9.)*.45); vec2 p=vec2(az,h)-ce; float bx=box(p,vec2(.35+h1(fk+3.)*.3,.09+h1(fk+5.)*.08),.03);
      float win=smoothstep(.02,-.01,bx); float edge=smoothstep(.015,0.,abs(bx)); vec3 wc=hsv(.55+h1(fk+2.)*.2,.5,1.); c+=wc*(win*.12+edge*.6); pm+=edge; }
    vec2 dg=floor(vec2(az*240.,h*160.)); if(h2(dg)>.99985) c+=vec3(1.,.2,.8)*2.;
  } else if(uStyle==6){ // CPU: hex wafer lattice, glowing dies, electron arcs
    vec2 p=vec2(az*18.,h*22.); vec2 r=vec2(1.,1.732); vec2 a=mod(p,r)-r*.5, b=mod(p-r*.5,r)-r*.5; vec2 hx=dot(a,a)<dot(b,b)?a:b;
    float hexl=smoothstep(.05,.0,abs(max(abs(hx.x)*.866+abs(hx.y)*.5,abs(hx.y))-.45)); c+=vec3(.2,.6,1.)*hexl*.25*up;
    float arc=pow(ridge(vec3(az*3.,h*6.,uSeed)),6.)*smoothstep(.05,.4,h); c+=vec3(.5,.85,1.4)*arc*1.3; pm+=arc;
    c+=vec3(.02,.08,.18)*fbm(d*2.)*up;
  } else if(uStyle==7){ // OUTSIDE THE CASE: night sky over the city - milky way, moon, thin clouds
    vec3 mw=normalize(vec3(.3,.9,.3)); float band=exp(-pow(dot(d,mw)*3.2,2.)); float mwn=fbm(d*5.+uSeed);
    c+=vec3(.35,.3,.55)*band*pow(mwn,1.6)*1.1*up; c-=vec3(.08)*band*pow(fbm(d*9.),3.)*up;
    vec3 md=normalize(vec3(.55,.42,-1.)); float mm=dot(d,md); float disc=smoothstep(.9994,.9997,mm);
    c+=vec3(1.4,1.35,1.2)*disc*(.75+.25*fbm(d*60.))+vec3(.35,.38,.5)*pow(max(0.,mm),400.)*1.2+vec3(.1,.12,.2)*pow(max(0.,mm),20.);
    float cl=smoothstep(.55,.85,fbm(vec3(az*3.,h*10.,uSeed+3.)))*smoothstep(.05,.3,h)*smoothstep(.7,.3,h); c+=vec3(.14,.14,.22)*cl;
    c+=vec3(.25,.12,.05)*smoothstep(.12,0.,h)*up*.8;  // city light dome on the horizon
  } else { // INSIDE THE CASE: tempered glass reflections, RGB haze and dust
    float st=pow(max(0.,sin((az*.8+h*1.6)*3.+fbm(d*2.)*2.)),40.)*smoothstep(.0,.5,h); c+=vec3(.5,.6,.8)*st*.35;
    float hz=fbm(d*1.8+uSeed); c+=hsv(fract(az/(2.*PI)+uSeed*.1),.8,.25)*pow(hz,3.)*up*1.6; pm+=pow(hz,3.)*up;
    vec2 g=vec2(az*40.,h*50.); vec2 id=floor(g), f=fract(g)-.5; if(h2(id)>.96){ c+=vec3(.6,.6,.7)*smoothstep(.3,.0,length(f))*.25*up; }
  }
  gl_FragColor=vec4(max(c,vec3(0.)), clamp(pm,0.,1.));
}`;

let bakeScene = null, bakeCam = null, bakeMat = null, bakeRT = null;
export function bakeSky(renderer, name, high = true) {
  const w = high ? 2048 : 1024;
  if (!bakeRT || bakeRT.width !== w) {
    if (bakeRT) bakeRT.dispose();
    bakeRT = new THREE.WebGLRenderTarget(w, w / 2, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    bakeRT.texture.wrapS = THREE.RepeatWrapping;
  }
  if (!bakeScene) {
    bakeMat = new THREE.ShaderMaterial({ uniforms: { uStyle: { value: 0 }, uSeed: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: BAKE_FS, depthTest: false, depthWrite: false });
    bakeScene = new THREE.Scene(); bakeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bakeMat); q.frustumCulled = false; bakeScene.add(q);
  }
  bakeMat.uniforms.uStyle.value = STYLE[name] ?? 0; bakeMat.uniforms.uSeed.value = Math.random() * 100;
  const prev = renderer.getRenderTarget ? renderer.getRenderTarget() : null;
  renderer.setRenderTarget(bakeRT); renderer.render(bakeScene, bakeCam); renderer.setRenderTarget(prev);
  return bakeRT.texture;
}

/* ------------------------------------------------------------------ sky dome (runtime) */
// per-stage runtime look: twinkle star density, star tint, texture drift, pulse speed
const LOOK = {
  keyboard: { stars: .35, star: [1, .9, 1.2], drift: .0015, pulse: 1.2 }, aio: { stars: 0, star: [.6, 1, 1], drift: .004, pulse: 2.2 },
  gpu: { stars: .25, star: [.7, 1.2, .8], drift: .001, pulse: 3 }, ram: { stars: .2, star: [1, .6, 1.2], drift: 0, pulse: 4 },
  io: { stars: .45, star: [1.2, .9, .7], drift: .0025, pulse: 1.5 }, monitor: { stars: 0, star: [1, 1, 1], drift: 0, pulse: 1.8 },
  cpu: { stars: .3, star: [.8, 1, 1.3], drift: .0012, pulse: 5 }, caseOut: { stars: 1, star: [1, 1, 1.15], drift: .0006, pulse: .8 },
  caseIn: { stars: .4, star: [.9, .9, 1.1], drift: .001, pulse: 1 },
};
export function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, bot: { value: new THREE.Color() }, uDetail: { value: null }, uT: { value: 0 }, uDrift: { value: 0 }, uPulse: { value: 1 }, uStars: { value: 0 }, uStarCol: { value: new THREE.Color(1, 1, 1) }, uHas: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform vec3 top,mid,bot,uStarCol; uniform sampler2D uDetail; uniform float uT,uDrift,uPulse,uStars,uHas; varying vec3 vP;
      float hs(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
      void main(){ vec3 d=normalize(vP); float h=d.y;
        vec3 c = h>0. ? mix(mid,top,smoothstep(0.,.5,h)) : mix(mid,bot,smoothstep(0.,.2,-h));
        if(uHas>.5){
          vec2 uv=vec2(atan(d.z,d.x)/6.2831853+.5+uT*uDrift, asin(clamp(h,-1.,1.))/3.14159265+.5);
          vec4 t=texture2D(uDetail,uv); float fade=smoothstep(-.03,.1,h);
          float pulse=.5+.5*sin(uT*uPulse - uv.y*40. + uv.x*25.);
          c+=t.rgb*fade*(1.+t.a*(pulse*1.3-.55));
          if(uStars>0.){ vec3 g=d*210.; vec3 id=floor(g); float r=hs(id); if(r>1.-.012*uStars){ vec3 f=fract(g)-.5; float s=smoothstep(.22,.0,length(f.xy+f.z*.3)); float tw=.55+.45*sin(uT*(2.+r*6.)+r*60.); c+=uStarCol*s*tw*1.6*smoothstep(.05,.3,h); } }
        }
        gl_FragColor=vec4(c,1.); }`,
  });
}
export function setSkyLook(mat, name, tex) {
  const L = LOOK[name] || LOOK.keyboard, u = mat.uniforms;
  u.uDetail.value = tex; u.uHas.value = tex ? 1 : 0; u.uDrift.value = L.drift; u.uPulse.value = L.pulse; u.uStars.value = L.stars; u.uStarCol.value.setRGB(...L.star);
}

/* ------------------------------------------------------------------ distant landmarks */
const rnd = (a, b) => a + Math.random() * (b - a);
const pickN = (arr, n) => arr.slice().sort(() => Math.random() - .5).slice(0, n);
const sil = (col, emi = 0x000000, k = 0) => new THREE.MeshBasicMaterial({ color: col, fog: false });
const glo = (col, k = 1.6) => new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), fog: false, toneMapped: false });
// place on a ring around/ahead of the viewer; z negative = ahead
function ringPos(o, distMin, distMax, yMin, yMax, spread = 1.1) { const a = rnd(-spread, spread), r = rnd(distMin, distMax); o.position.set(Math.sin(a) * r, rnd(yMin, yMax), -Math.cos(a) * r); o.lookAt(0, o.position.y, 0); return o; }

const PROPS = {
  keyboard: [
    (g, A, c) => { for (let i = 0; i < 7; i++) { const k = new THREE.Group(); const s = rnd(25, 60); k.add(new THREE.Mesh(M.rbox(s, s * .5, s, s * .12), sil(c.dark))); k.add(new THREE.Mesh(new THREE.BoxGeometry(s * .9, s * .04, s * .9), glo(new THREE.Color().setHSL(Math.random(), .9, .55), 1.2))); k.children[1].position.y = -s * .27; ringPos(k, 650, 1000, 60, 320); k.rotation.set(rnd(-.6, .6), rnd(0, 6), rnd(-.5, .5)); g.add(k); A.push(t => { k.rotation.y += .0006; k.position.y += Math.sin(t * .3 + i) * .02; }); } },
    (g, A, c) => { for (let i = 0; i < 3; i++) { const arc = new THREE.Mesh(new THREE.TorusGeometry(rnd(500, 800), 3, 6, 120, Math.PI), glo(new THREE.Color().setHSL(i / 3, 1, .55), 1.5)); arc.position.set(rnd(-200, 200), -40, -rnd(900, 1200)); arc.rotation.z = rnd(-.1, .1); g.add(arc); A.push(t => arc.material.color.setHSL((t * .05 + i / 3) % 1, 1, .55).multiplyScalar(1.5)); } },
    (g, A, c) => { const mon = new THREE.Group(); mon.add(new THREE.Mesh(new THREE.BoxGeometry(900, 420, 20), sil(c.dark))); const sc = new THREE.Mesh(new THREE.PlaneGeometry(860, 380), glo(c.accent, .55)); sc.position.z = 11; mon.add(sc); mon.position.set(rnd(-300, 300), 260, -1300); g.add(mon); A.push(t => sc.material.color.copy(c.accent).multiplyScalar(.45 + .1 * Math.sin(t * .7))); },
  ],
  aio: [
    (g, A, c) => { for (let i = 0; i < 4; i++) { const tb = new THREE.Mesh(new THREE.TorusGeometry(rnd(140, 260), rnd(14, 24), 12, 64, Math.PI * rnd(1, 1.6)), sil(c.dark)); ringPos(tb, 700, 1100, 80, 300); tb.rotation.z = rnd(0, 6); g.add(tb); } },
    (g, A, c) => { const n = 60, im = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), glo(0x9ff8ff, .9), n); const B = []; for (let i = 0; i < n; i++) B.push({ x: rnd(-900, 900), y: rnd(0, 600), z: -rnd(500, 1100), s: rnd(3, 12), v: rnd(6, 18) }); g.add(im); const d = new THREE.Object3D(); A.push((t, dt) => { B.forEach((b, i) => { b.y += b.v * dt; if (b.y > 650) b.y = -20; d.position.set(b.x + Math.sin(t + i) * 6, b.y, b.z); d.scale.setScalar(b.s); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }); im.instanceMatrix.needsUpdate = true; }); },
    (g, A, c) => { for (let i = 0; i < 2; i++) { const rad = new THREE.Group(); for (let k = 0; k < 24; k++) { const f = new THREE.Mesh(new THREE.BoxGeometry(6, 260, 80), sil(c.dark)); f.position.x = k * 14; rad.add(f); } ringPos(rad, 900, 1150, 100, 160, .9); g.add(rad); } },
  ],
  gpu: [
    (g, A, c) => { for (let i = 0; i < 3; i++) { const fan = new THREE.Group(); const R = rnd(120, 200); fan.add(new THREE.Mesh(new THREE.TorusGeometry(R, R * .07, 8, 64), sil(c.dark))); const ring = new THREE.Mesh(new THREE.TorusGeometry(R * .93, R * .012, 6, 64), glo(c.accent, 1.3)); fan.add(ring); const hub = new THREE.Group(); for (let b = 0; b < 9; b++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(R * .2, R * .85, 4), sil(c.dark)); bl.position.y = R * .45; const p = new THREE.Group(); p.rotation.z = b / 9 * Math.PI * 2; bl.rotation.y = .5; p.add(bl); hub.add(p); } fan.add(hub); ringPos(fan, 800, 1100, 150, 380); g.add(fan); const sp = rnd(.4, 1.2) * (Math.random() < .5 ? 1 : -1); A.push((t, dt) => { hub.rotation.z += sp * dt; }); } },
    (g, A, c) => { for (let i = 0; i < 3; i++) { const hs = new THREE.Group(); for (let k = 0; k < 30; k++) { const f = new THREE.Mesh(new THREE.BoxGeometry(4, rnd(160, 240), 120), sil(c.dark)); f.position.x = k * 12; hs.add(f); } ringPos(hs, 950, 1200, 60, 110, 1.2); g.add(hs); } },
  ],
  ram: [
    (g, A, c) => { for (let i = 0; i < 9; i++) { const st = new THREE.Group(); const H = rnd(300, 520); st.add(new THREE.Mesh(new THREE.BoxGeometry(70, H, 10), sil(c.dark))); const bar = new THREE.Mesh(new THREE.BoxGeometry(72, 14, 12), glo(new THREE.Color().setHSL(i / 9, 1, .55), 1.6)); bar.position.y = H / 2 + 6; st.add(bar); ringPos(st, 750, 1100, H / 2 - 40, H / 2 - 10, 1.2); g.add(st); A.push(t => bar.material.color.setHSL((t * .08 + i / 9) % 1, 1, .55).multiplyScalar(1.6)); } },
    (g, A, c) => { const n = 40, im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), glo(c.accent, 1.2), n); const D = []; for (let i = 0; i < n; i++) D.push({ x: rnd(-1000, 1000), y: rnd(100, 700), z: -rnd(700, 1200), v: rnd(40, 110) }); g.add(im); const d = new THREE.Object3D(); A.push((t, dt) => { D.forEach((p, i) => { p.y -= p.v * dt; if (p.y < 40) p.y = 720; d.position.set(p.x, p.y, p.z); d.scale.set(6, 40, 6); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }); im.instanceMatrix.needsUpdate = true; }); },
  ],
  io: [
    (g, A, c) => { for (let i = 0; i < 5; i++) { const x0 = rnd(-1100, 200), x1 = x0 + rnd(500, 1000), y = rnd(250, 520), z = -rnd(650, 1100), sag = rnd(80, 220); const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x0, y, z), new THREE.Vector3((x0 + x1) / 2, y - sag * 2, z + rnd(-80, 80)), new THREE.Vector3(x1, y + rnd(-60, 60), z)); g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, rnd(5, 10), 8), sil(c.dark))); } },
    (g, A, c) => { for (let i = 0; i < 4; i++) { const pl = new THREE.Group(); const w = rnd(60, 110); pl.add(new THREE.Mesh(M.rbox(w, w * 1.6, w * .7, w * .1), sil(c.dark))); const tip = new THREE.Mesh(new THREE.BoxGeometry(w * .5, w * .5, w * .4), sil(c.dark)); tip.position.y = -w; pl.add(tip); const led = new THREE.Mesh(new THREE.SphereGeometry(w * .06, 8, 6), glo(0xff5a1f, 2.5)); led.position.set(w * .3, w * .5, w * .36); pl.add(led); ringPos(pl, 800, 1100, 200, 420); g.add(pl); A.push(t => led.visible = Math.sin(t * 2 + i * 2) > -.2); } },
    (g, A, c) => { for (let i = 0; i < 5; i++) { const TH = rnd(200, 380), tw = new THREE.Mesh(new THREE.CylinderGeometry(rnd(8, 16), rnd(18, 30), TH, 8), sil(c.dark)); ringPos(tw, 950, 1200, 60, 140, 1.3); g.add(tw); const bl = new THREE.Mesh(new THREE.SphereGeometry(6, 8, 6), glo(0xff2a1a, 3)); bl.position.copy(tw.position); bl.position.y += TH / 2; g.add(bl); A.push(t => bl.visible = (t + i * .37) % 1.6 < .25); } },
  ],
  monitor: [
    (g, A, c) => { for (let i = 0; i < 6; i++) { const w = rnd(160, 320), hgt = w * rnd(.5, .75); const win = new THREE.Group(); win.add(new THREE.Mesh(new THREE.PlaneGeometry(w, hgt), new THREE.MeshBasicMaterial({ color: c.dark, fog: false, transparent: true, opacity: .75 }))); const bar = new THREE.Mesh(new THREE.PlaneGeometry(w, hgt * .1), glo(new THREE.Color().setHSL(.55 + Math.random() * .25, .7, .5), 1.1)); bar.position.set(0, hgt * .45, 1); win.add(bar); const fr = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(w, hgt)), new THREE.LineBasicMaterial({ color: new THREE.Color(.5, .8, 1.4), fog: false, toneMapped: false })); win.add(fr); ringPos(win, 700, 1050, 150, 420); g.add(win); const ph = rnd(0, 6); A.push(t => { win.position.y += Math.sin(t * .4 + ph) * .05; }); } },
    (g, A, c) => { const cur = new THREE.Shape(); cur.moveTo(0, 0); cur.lineTo(0, -100); cur.lineTo(26, -76); cur.lineTo(44, -116); cur.lineTo(60, -108); cur.lineTo(42, -70); cur.lineTo(76, -70); cur.closePath(); const m = new THREE.Mesh(new THREE.ExtrudeGeometry(cur, { depth: 10, bevelEnabled: false }), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 1.2, 1.3), fog: false, toneMapped: false })); m.scale.setScalar(rnd(1.2, 2)); ringPos(m, 800, 950, 300, 450, .8); g.add(m); const x0 = m.position.x; A.push(t => { m.position.x = x0 + Math.sin(t * .2) * 120; }); },
  ],
  cpu: [
    (g, A, c) => { for (let i = 0; i < 8; i++) { const tw = new THREE.Group(); const H = rnd(260, 600), W = rnd(50, 120); tw.add(new THREE.Mesh(new THREE.BoxGeometry(W, H, W), sil(c.dark))); for (let k = 0; k < 4; k++) { const ln = new THREE.Mesh(new THREE.BoxGeometry(W * 1.02, 3, W * 1.02), glo(c.accent, 1.8)); ln.position.y = -H / 2 + (k + 1) * H / 5; tw.add(ln); } ringPos(tw, 750, 1150, H / 2 - 30, H / 2, 1.25); g.add(tw); } },
    (g, A, c) => { for (let i = 0; i < 3; i++) { const w = new THREE.Mesh(new THREE.CylinderGeometry(rnd(90, 160), rnd(90, 160), 4, 48), sil(c.dark)); ringPos(w, 700, 1000, 300, 520); w.rotation.x = rnd(.5, 1.3); g.add(w); const sp = rnd(.05, .15); A.push((t, dt) => { w.rotation.y += sp * dt; }); } },
  ],
  caseOut: [
    (g, A, c) => { // city skyline with lit windows
      const n = 90, geo = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0);
      const winTex = M.ctex(M.cvs(64, 128, x => { x.fillStyle = '#05070c'; x.fillRect(0, 0, 64, 128); for (let yy = 4; yy < 128; yy += 8) for (let xx = 4; xx < 64; xx += 8) if (Math.random() < .35) { x.fillStyle = Math.random() < .8 ? '#ffd38a' : '#9fd8ff'; x.fillRect(xx, yy, 4, 4); } }), [1, 1]);
      const im = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: winTex, color: new THREE.Color(1.3, 1.25, 1.2), fog: false, toneMapped: false }), n); const d = new THREE.Object3D();
      for (let i = 0; i < n; i++) { const a = rnd(-1.35, 1.35), r = rnd(1050, 1250); d.position.set(Math.sin(a) * r, -30, -Math.cos(a) * r); d.lookAt(0, -30, 0); const w = rnd(30, 80); d.scale.set(w, rnd(60, 280) * (Math.random() < .12 ? 2 : 1), w); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }
      g.add(im);
      const beacons = []; for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(4, 8, 6), glo(0xff3020, 3)); const a = rnd(-1.2, 1.2), r = 1150; b.position.set(Math.sin(a) * r, rnd(300, 520), -Math.cos(a) * r); g.add(b); beacons.push(b); }
      A.push(t => beacons.forEach((b, i) => b.visible = (t * .8 + i * .31) % 1.5 < .3));
    },
    (g, A, c) => { const pl = new THREE.Group(); const body = new THREE.Mesh(new THREE.BoxGeometry(40, 6, 8), sil(0x0a0c12)); pl.add(body); const l1 = new THREE.Mesh(new THREE.SphereGeometry(2, 6, 4), glo(0xff2a2a, 3)), l2 = new THREE.Mesh(new THREE.SphereGeometry(2, 6, 4), glo(0x2aff6a, 3)); l1.position.x = -20; l2.position.x = 20; pl.add(l1, l2); pl.position.set(-900, 560, -1100); g.add(pl); A.push((t, dt) => { pl.position.x += 30 * dt; if (pl.position.x > 900) pl.position.x = -900; l1.visible = l2.visible = (t % 1.2) < .2; }); },
  ],
  caseIn: [
    (g, A, c) => { for (let i = 0; i < 5; i++) { const R = rnd(90, 170); const ring = new THREE.Mesh(new THREE.TorusGeometry(R, R * .05, 8, 72), glo(0xffffff, 1.6)); const blades = new THREE.Group(); for (let b = 0; b < 7; b++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(R * .26, R * .8, 3), sil(c.dark)); bl.position.y = R * .42; const p = new THREE.Group(); p.rotation.z = b / 7 * Math.PI * 2; bl.rotation.y = .6; p.add(bl); blades.add(p); } const fan = new THREE.Group(); fan.add(ring, blades); ringPos(fan, 750, 1100, 120, 460); g.add(fan); const sp = rnd(1, 2.2), ph = i / 5; A.push((t, dt) => { blades.rotation.z += sp * dt; ring.material.color.setHSL((t * .07 + ph) % 1, 1, .55).multiplyScalar(1.6); }); } },
    (g, A, c) => { const n = 120, im = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), glo(0xbfc8e0, .5), n); const P = []; for (let i = 0; i < n; i++) P.push({ x: rnd(-700, 700), y: rnd(20, 500), z: -rnd(300, 900), s: rnd(1, 3), p: rnd(0, 6) }); g.add(im); const d = new THREE.Object3D(); A.push(t => { P.forEach((p, i) => { d.position.set(p.x + Math.sin(t * .2 + p.p) * 20, p.y + Math.sin(t * .15 + p.p * 2) * 15, p.z); d.scale.setScalar(p.s); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }); im.instanceMatrix.needsUpdate = true; }); },
  ],
};
// Build a random selection of this stage's distant landmarks. Returns { group, update(t, dt), dispose() }.
export function buildSkyProps(name, skyMid, accent) {
  const g = new THREE.Group(), A = [];
  const dark = new THREE.Color(skyMid).multiplyScalar(.35); const c = { dark, accent: new THREE.Color(accent) };
  const list = PROPS[name] || [];
  for (const f of pickN(list, Math.max(1, list.length - (Math.random() < .5 ? 0 : 1)))) f(g, A, c);
  g.traverse(o => { if (o.isMesh || o.isLine) { o.frustumCulled = false; o.renderOrder = -9; } });
  return { group: g, update: (t, dt) => { for (const f of A) f(t, dt); }, dispose: () => g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }) };
}
