import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as M from './models.js';
import { bakeSky, skyMaterial, setSkyLook, buildSkyProps } from './sky.js';
import { STAGES, CHUNK_L, makeEnv, makeHazard } from './stages.js';
import { OBSTACLES, warmObstacles } from './obstacles.js';
import { PRIMARY, SECONDARY, PASSIVE } from './weapons.js';
import { Sound } from './audio.js';
import { NEW_DEFS, NEW_BUILD } from './enemies2.js';
import { PIECES } from './pieces.js';

/* ============================================================ basics */
const $ = id => document.getElementById(id);
const V3 = THREE.Vector3, TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a), pick = a => a[(Math.random() * a.length) | 0];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const tmp = new V3(), tmp2 = new V3(), tmp3 = new V3(), ZAX = new V3(0, 0, 1), YAX = new V3(0, 1, 0), XAX = new V3(1, 0, 0);
const BX = 17, BY0 = 1.8, BY1 = 15, LEN = 100, GROUND_Y = -2.3;
const SND = new Sound();
let save = {}; try { save = JSON.parse(localStorage.getItem('rigrunner') || '{}'); } catch (e) { }
const persist = () => { try { localStorage.setItem('rigrunner', JSON.stringify(save)); } catch (e) { } };
function compact(arr, keep) { let j = 0; for (let i = 0; i < arr.length; i++) { const x = arr[i]; if (keep(x)) arr[j++] = x; } arr.length = j; }
function segSphere(a, b, c, r) {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z, ab2 = abx * abx + aby * aby + abz * abz;
  let t = ab2 > 0 ? ((c.x - a.x) * abx + (c.y - a.y) * aby + (c.z - a.z) * abz) / ab2 : 0; t = clamp(t, 0, 1);
  const dx = a.x + abx * t - c.x, dy = a.y + aby * t - c.y, dz = a.z + abz * t - c.z;
  return dx * dx + dy * dy + dz * dz <= r * r;
}

/* ============================================================ renderer */
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
let quality = save.quality || 'high';
const maxPR = () => quality === 'high' ? Math.min(devicePixelRatio || 1, 1.75) : Math.min(devicePixelRatio || 1, 1);
let pr = maxPR();
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, .1, 1800);
scene.add(camera);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
// Safety net: any NaN/Inf pixel (from a bad shader or degenerate normal) is zeroed before bloom can smear it into a black box.
composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c=texture2D(tDiffuse,vUv); bool bad=!(c.r==c.r&&c.g==c.g&&c.b==c.b)||max(max(c.r,c.g),c.b)>6.5e4; gl_FragColor=bad?vec4(0.,0.,0.,1.):max(c,vec4(0.)); }' }));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .42, .35, 1.05);
composer.addPass(bloom);
// Lens pass: chromatic aberration pulses, vignette, hurt tint, Ctrl+Alt+Del blue-screen wash, fine grain.
const fxPass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uCA: { value: .0015 }, uVig: { value: .38 }, uTime: { value: 0 }, uHurt: { value: 0 }, uBsod: { value: 0 }, uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) }, uSharp: { value: .22 }, uLift: { value: new THREE.Vector3() }, uGain: { value: new THREE.Vector3(1, 1, 1) }, uSat: { value: 1.06 }, uLow: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uCA,uVig,uTime,uHurt,uBsod,uSharp,uSat,uLow; uniform vec2 uTexel; uniform vec3 uLift,uGain; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+uTime*7.)*43758.5453); }
    void main(){ vec2 d=vUv-.5; float r2=dot(d,d); vec2 o=d*uCA*(1.+r2*6.);
      vec3 c=vec3(texture2D(tDiffuse,vUv+o).r, texture2D(tDiffuse,vUv).g, texture2D(tDiffuse,vUv-o).b);
      // contrast-adaptive sharpening: stronger on soft edges, gentle on already-crisp detail
      vec3 nb=texture2D(tDiffuse,vUv+vec2(uTexel.x,0.)).rgb+texture2D(tDiffuse,vUv-vec2(uTexel.x,0.)).rgb+texture2D(tDiffuse,vUv+vec2(0.,uTexel.y)).rgb+texture2D(tDiffuse,vUv-vec2(0.,uTexel.y)).rgb;
      vec3 hp=c-nb*.25; float edge=clamp(1.-length(hp)*3.,0.,1.); c=max(c+hp*uSharp*(.4+.6*edge)*2.,vec3(0.));
      // per-stage colour grade: lift (shadows), gain (highlights), saturation
      float lum=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(lum),c,uSat); c=c*uGain+uLift*(1.-clamp(lum,0.,1.));
      c*=1.-uVig*smoothstep(.06,.6,r2);
      c=mix(c, c*vec3(1.5,.35,.35)+vec3(.06,0.,0.), uHurt*smoothstep(.04,.42,r2));
      c=mix(c, c*vec3(1.35,.3,.3)+vec3(.09,0.,.01), uLow*smoothstep(.12,.55,r2));
      c=mix(c, vec3(.05,.22,.95)*(.55+.6*dot(c,vec3(.3,.5,.2))), uBsod*.85);
      c+=(h(vUv*913.)-.5)*.014;
      gl_FragColor=vec4(c,1.); }`,
});
composer.addPass(fxPass); composer.addPass(new OutputPass());

const hemi = new THREE.HemisphereLight(0xffffff, 0x8899aa, 1); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.6);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 180 });
sun.shadow.bias = -.0005; sun.shadow.normalBias = .04; sun.shadow.camera.updateProjectionMatrix();
scene.add(sun, sun.target);
const fxLights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffaa55, 0, 60, 2); scene.add(l); return l; }); let fxLI = 0;

const skyMat = skyMaterial();
let skyProps = null;
const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), skyMat); sky.renderOrder = -10; scene.add(sky);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(440, 900), new THREE.MeshStandardMaterial());
ground.rotation.x = -Math.PI / 2; ground.position.set(0, GROUND_Y, -380); ground.receiveShadow = true; scene.add(ground);

/* ============================================================ particles */
const PM = 6000;
const pPos = new Float32Array(PM * 3), pCol = new Float32Array(PM * 3), pSize = new Float32Array(PM), pAl = new Float32Array(PM);
const pVel = new Float32Array(PM * 3), pLife = new Float32Array(PM), pMax = new Float32Array(PM), pDrag = new Float32Array(PM), pGrav = new Float32Array(PM), pS0 = new Float32Array(PM), pS1 = new Float32Array(PM), pDrift = new Float32Array(PM);
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage));
pGeo.setAttribute('pcol', new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage));
pGeo.setAttribute('psize', new THREE.BufferAttribute(pSize, 1).setUsage(THREE.DynamicDrawUsage));
pGeo.setAttribute('palpha', new THREE.BufferAttribute(pAl, 1).setUsage(THREE.DynamicDrawUsage));
const pMat = new THREE.ShaderMaterial({
  uniforms: { uScale: { value: 600 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: 'attribute vec3 pcol; attribute float psize; attribute float palpha; uniform float uScale; varying vec3 vC; varying float vA; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=min(psize*uScale/max(.5,-mv.z),120.); vC=pcol; vA=palpha*smoothstep(5.,11.,-mv.z); gl_Position=projectionMatrix*mv; }',
  fragmentShader: 'varying vec3 vC; varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,0.,r); a*=a; if(vA*a<.003) discard; gl_FragColor=vec4(vC, a*vA); }',
});
const points = new THREE.Points(pGeo, pMat); points.frustumCulled = false; scene.add(points);
let pI = 0, pColDirty = false, pAlive = 0, pWasAlive = 0;
function emit(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, drag = 2, grav = 0, drift = 0) {
  const i = pI; pI = (pI + 1) % PM; const j = i * 3; pColDirty = true;
  pPos[j] = x; pPos[j + 1] = y; pPos[j + 2] = z; pVel[j] = vx; pVel[j + 1] = vy; pVel[j + 2] = vz;
  pCol[j] = r; pCol[j + 1] = g; pCol[j + 2] = b; pLife[i] = life; pMax[i] = life; pS0[i] = s0; pS1[i] = s1; pDrag[i] = drag; pGrav[i] = grav; pDrift[i] = drift; pSize[i] = s0; pAl[i] = 1;
}
const moteC = new THREE.Color();
function updParticles(dt) {
  pAlive = 0;
  const sp = G.speed;
  for (let i = 0; i < PM; i++) {
    if (pLife[i] <= 0) { if (pAl[i] !== 0) pAl[i] = 0; continue; } pAlive++;
    pLife[i] -= dt; const j = i * 3, k = 1 - Math.max(0, pLife[i]) / pMax[i], dr = Math.exp(-pDrag[i] * dt);
    pVel[j] *= dr; pVel[j + 1] = pVel[j + 1] * dr - pGrav[i] * dt; pVel[j + 2] *= dr;
    pPos[j] += pVel[j] * dt; pPos[j + 1] += pVel[j + 1] * dt; pPos[j + 2] += (pVel[j + 2] + sp * pDrift[i]) * dt;
    pSize[i] = pS0[i] + (pS1[i] - pS0[i]) * k; pAl[i] = pLife[i] > 0 ? (1 - k) : 0;
  }
  if (pAlive || pWasAlive) for (const n of ['position', 'psize', 'palpha']) pGeo.attributes[n].needsUpdate = true;
  if (pColDirty) { pGeo.attributes.pcol.needsUpdate = true; pColDirty = false; }
  pWasAlive = pAlive;
}
const C3 = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
// Fades effects that happen right in front of the ship, so kills at point-blank range never white out the cockpit.
function nearK(z) { const d = z - P.pos.z; return d > -6 ? .28 : d > -30 ? .28 + .72 * (-6 - d) / 24 : 1; }
function burst(pos, n, col, spd = 20, life = .6, size = .6, k = 2) {
  k *= nearK(pos.z);
  for (let i = 0; i < n; i++) { tmp.randomDirection().multiplyScalar(rand(.3, 1) * spd); emit(pos.x, pos.y, pos.z, tmp.x, tmp.y, tmp.z, rand(.6, 1) * life, size, 0, col[0] * k, col[1] * k, col[2] * k, 2.5, 4, .5); }
}

/* ============================================================ debris, rings, beams */
const DMAX = 320;
const debris = new THREE.InstancedMesh(new THREE.BoxGeometry(.34, .34, .34), M.std(0xffffff, .3, .7), DMAX);
debris.count = 0; debris.frustumCulled = false; debris.castShadow = true; debris.setColorAt(0, new THREE.Color()); scene.add(debris);
const dList = [];
function addDebris(pos, n, col) {
  for (let i = 0; i < n && dList.length < DMAX; i++) dList.push({ p: pos.clone(), v: tmp.randomDirection().multiplyScalar(rand(8, 22)).clone(), r: new THREE.Euler(rand(0, 6), rand(0, 6), 0), rv: rand(-12, 12), life: rand(.7, 1.3), s: rand(.6, 1.5), c: new THREE.Color(col).offsetHSL(0, 0, rand(-.15, .15)) });
}
const ringGeo = new THREE.RingGeometry(.88, 1, 64);
const RINGS = Array.from({ length: 28 }, () => { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })); m.visible = false; scene.add(m); return { m, life: 0 }; });
let ringI = 0;
function ringFx(pos, r1, col, life = .45, r0 = .5, k = 2) {
  const R = RINGS[ringI]; ringI = (ringI + 1) % RINGS.length;
  R.m.position.copy(pos); R.m.material.color.set(col).multiplyScalar(k); R.life = life; R.max = life; R.r0 = r0; R.r1 = r1; R.m.visible = true; R.m.rotation.set(0, 0, rand(0, 6));
}
const SMAX = 1400;
const segs = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), SMAX);
segs.count = 0; segs.frustumCulled = false; segs.setColorAt(0, new THREE.Color()); scene.add(segs);
const sList = [];
const sFree = [];
function beam(a, b, w, col, life = .05) { if (sList.length >= SMAX) return; const s = sFree.pop() || { a: new V3(), b: new V3(), c: new THREE.Color() }; s.a.copy(a); s.b.copy(b); s.w = w; if (Array.isArray(col)) s.c.setRGB(col[0], col[1], col[2]); else s.c.set(col); s.life = life; s.max = life; sList.push(s); }
const boltA = new V3(), boltB = new V3();
function bolt(a, b, col, w = .14, life = .16, n = 7, jit = .05) {
  const prev = boltA.copy(a);
  for (let i = 1; i <= n; i++) { const p = boltB.copy(a).lerp(b, i / n); if (i < n) p.add(tmp.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(a.distanceTo(b) * jit)); beam(prev, p, w, col, life); beam(prev, p, w * 3, [col[0] * .25, col[1] * .25, col[2] * .25], life); prev.copy(p); }
}

/* ============================================================ instanced projectile pools */
// Upload only the live part of an instanced buffer (was: the whole max-size buffer every frame).
function flushIM(im, n) {
  im.count = n; const last = im.userData.lastN || 0; im.userData.lastN = n;
  if (!n && !last) return;
  const a = im.instanceMatrix; a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, n) * 16); a.needsUpdate = true;
  const c = im.instanceColor; if (c) { c.clearUpdateRanges(); c.addUpdateRange(0, Math.max(1, n) * 3); c.needsUpdate = true; }
}
const dummy = new THREE.Object3D();
const tmpC = new THREE.Color();
function ipool(geo, max, { additive = false, lit = false } = {}) {
  const mat = lit ? M.std(0xffffff, .3, .6) : new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: additive, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: !additive });
  const im = new THREE.InstancedMesh(geo, mat, max); im.count = 0; im.frustumCulled = false; im.setColorAt(0, new THREE.Color()); scene.add(im);
  return { im, n: 0, max };
}
const bladeShape = new THREE.Shape(); bladeShape.moveTo(0, -1.4); bladeShape.quadraticCurveTo(1.1, -.3, .2, 1.4); bladeShape.quadraticCurveTo(-.6, .2, 0, -1.4);
function mineGeo() {
  const parts = [new THREE.IcosahedronGeometry(.62, 1)];
  for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [.7, .7, 0], [-.7, -.7, 0]]) { const c = new THREE.ConeGeometry(.16, .55, 6); c.translate(0, .82, 0); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(YAX, new V3(...d).normalize())); parts.push(c); }
  return mergeGeometries(parts.map(g => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k); return n; }), false);
}
function sawGeo() {
  const sh = new THREE.Shape(), N = 12;
  for (let i = 0; i <= N * 2; i++) { const a = i / (N * 2) * TAU, r = i % 2 ? .62 : .95; const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? sh.lineTo(x, y) : sh.moveTo(x, y); }
  const hole = new THREE.Path(); hole.absarc(0, 0, .22, 0, TAU, true); sh.holes.push(hole);
  return new THREE.ShapeGeometry(sh);
}
const POOLS = {
  bolt: ipool(new THREE.CapsuleGeometry(.24, 5.5, 3, 8).rotateX(Math.PI / 2), 700),
  orb: ipool(new THREE.SphereGeometry(.42, 12, 8), 400),
  lance: ipool(new THREE.CapsuleGeometry(.36, 3.4, 4, 10).rotateX(Math.PI / 2), 80),
  missile: ipool(new THREE.CylinderGeometry(.14, .26, 1.3, 8).rotateX(Math.PI / 2), 120, { lit: true }),
  disc: ipool(new THREE.TorusGeometry(1, .2, 8, 28), 50),
  mine: ipool(mineGeo(), 60),
  dart: ipool(new THREE.ConeGeometry(.2, 1.3, 6).rotateX(Math.PI / 2), 500),
  drop: ipool(new THREE.SphereGeometry(.55, 12, 8).scale(1, 1, 2.1), 120),
  phalo: ipool(new THREE.SphereGeometry(1, 12, 8), 2200, { additive: true }),
  flame: ipool(new THREE.ConeGeometry(.32, 1.8, 8, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -.9), 140, { additive: true }),
  saw: ipool(sawGeo(), 50, { additive: true }),
  bladeG: ipool(new THREE.ExtrudeGeometry(bladeShape, { depth: .12, bevelEnabled: false }).rotateX(Math.PI / 2), 120, { additive: true }),
  flash: ipool(new THREE.SphereGeometry(1, 16, 12), 120, { additive: true }),
  blade: ipool(new THREE.ExtrudeGeometry(bladeShape, { depth: .12, bevelEnabled: false }).rotateX(Math.PI / 2), 24),
  ecore: ipool(new THREE.SphereGeometry(.5, 14, 10), 900),
  ehalo: ipool(new THREE.SphereGeometry(.8, 14, 10), 900, { additive: true }),
  dred: ipool(new THREE.IcosahedronGeometry(.55, 1), 4200),
  dhalo: ipool(new THREE.IcosahedronGeometry(1, 1), 4200, { additive: true }),
  bit: ipool(new THREE.OctahedronGeometry(.42), 1600),
  heal: ipool(new THREE.IcosahedronGeometry(.85, 1), 20),
};
const WHITE3 = new THREE.Color(3.4, 3.4, 3.4);
// Visual size boost per projectile pool (does not change hitboxes)
const VIS = { bolt: 1.3, orb: 1.3, lance: 1.25, dart: 1.35, drop: 1.25, missile: 1.25, disc: 1.15, mine: 1.2 };
const coreOf = c => c.core || (c.core = c.clone().lerp(WHITE3, .12));   // keep each weapon's own colour readable
// Glow near the ship is dimmed so a big build never washes out the player's view.
const prox = z => z > -4 ? .22 : z > -26 ? .22 + .78 * (-4 - z) / 22 : 1;
// Hot-core, soft-halo look: [halo radius, halo length along flight, halo strength]
const HALO = { bolt: [.72, 3.7, .3], orb: [1.2, 1.7, .36], lance: [1.5, 3.6, .42], dart: [.5, 1.7, .45], drop: [1, 2.4, .4], mine: [1.15, 1.15, .14], missile: [.55, .9, .25] };
function putX(pool, pos, dir, sx, sy, sz, col, rz = 0) {
  if (pool.n >= pool.max) return;
  dummy.position.copy(pos);
  if (dir && dir.lengthSq() > 1e-4) dummy.quaternion.setFromUnitVectors(ZAX, tmp3.copy(dir).normalize()); else dummy.quaternion.identity();
  if (rz) dummy.rotateZ(rz);
  dummy.scale.set(sx, sy, sz); dummy.updateMatrix(); pool.im.setMatrixAt(pool.n, dummy.matrix); pool.im.setColorAt(pool.n, col); pool.n++;
}
const FLP = [];
function flash(pos, r, col, life = .15) {
  if (flashes.length >= 110 || G.calm && Math.random() < .5) return;
  const near = nearK(pos.z); r *= .45 + .55 * near;
  const f = FLP.pop() || { pos: new V3(), c: new THREE.Color() }; if (typeof col === 'number') f.c.set(col).multiplyScalar(2.2 * near); else f.c.copy(col).multiplyScalar(near);
  f.pos.copy(pos); f.r = r; f.life = life; f.max = life; flashes.push(f);
}
function put(pool, p, sMul = 1, col = null) {
  if (pool.n >= pool.max) return;
  dummy.position.copy(p.pos);
  if (p.orient && p.vel.lengthSq() > 1e-4) dummy.quaternion.setFromUnitVectors(ZAX, tmp3.copy(p.vel).normalize());
  else dummy.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0);
  dummy.scale.setScalar((p.scale || 1) * sMul); dummy.updateMatrix();
  pool.im.setMatrixAt(pool.n, dummy.matrix); pool.im.setColorAt(pool.n, col || p.col); pool.n++;
}
const COL = {
  pulse: new THREE.Color(.8, 3.4, 4.2), scatter: new THREE.Color(3.2, 1.6, .4), lance: new THREE.Color(2.6, .9, 3.4),
  twin: new THREE.Color(3.2, 1, 2.6), drone: new THREE.Color(1, 1.8, 3.4), missile: new THREE.Color(1, 1, 1), disc: new THREE.Color(.8, 3.2, 2.8),
  mine: new THREE.Color(3.4, 1.4, .3), flak: new THREE.Color(3.4, 2.6, .8), blade: new THREE.Color(1.6, 3, 3.4),
  tesla: new THREE.Color(1.3, 2.6, 4.2), cluster: new THREE.Color(3.6, 1.2, .4), bomblet: new THREE.Color(3.4, 1.7, .5), packet: new THREE.Color(.6, 3.6, 2.6),
  solder: new THREE.Color(3.8, 2.6, .7), helix: new THREE.Color(2.4, 3.8, .7), cryo: new THREE.Color(1.6, 3, 3.8), sawC: new THREE.Color(.8, 2, 1.8), bladeG: new THREE.Color(.25, .55, .65), flame: new THREE.Color(3.6, 1.6, .5),
  sonar: new THREE.Color(.7, 3.2, 3.8), ricochet: new THREE.Color(3.8, 3.2, .5), ghost: new THREE.Color(.45, 2.1, 1.65), ripper: new THREE.Color(3.8, 1.5, .4), fork: new THREE.Color(2.6, 1.4, 3.8), ray: new THREE.Color(3.6, 3.2, 1.6),
  fw: [new THREE.Color(3.6, 1.2, 2.8), new THREE.Color(1, 3.6, 2.8), new THREE.Color(3.6, 3, .6), new THREE.Color(1.4, 1.8, 3.8)],
  redOn: new THREE.Color(1.25, .02, .03), redOff: new THREE.Color(.7, .015, .02), redHalo: new THREE.Color(.5, .01, .015),
  ecore: new THREE.Color(3.2, .35, 1.4), ehalo: new THREE.Color(1.4, .1, .6), ebig: new THREE.Color(3.4, .9, .2), bit: new THREE.Color(.35, 2.1, 1), heal: new THREE.Color(3.4, .5, .9),
};

/* ============================================================ state */
const G = { calm: !!save.calm, resumeT: 0, graze: 0, motesT: 0, preBoss: null, seen: new Set(), heavyT: 0, bossDmg: 0, mkN: 0, mkLast: 0, dispScore: 0, cine: 0, beatT: 0, loop: 0, ca: 0, hurtFx: 0, bsod: 0, hitstop: 0, lvlT: 0, spdMul: 1, baseFov: 62, goblinT: 40, paint: save.paint || 'classic', bright: save.bright ?? 1, state: 'boot', time: 0, si: 0, speed: 62, stageT: 0, introT: 0, warnT: 0, shake: 0, timeScale: 1, pending: 0, resume: null, auto: save.auto ?? true, rerolls: 2, spawnT: 0, hazT: 0, ringT: 0, eliteT: 0, queue: [], envPhase: 0, kills: 0, dmgTaken: 0, afterUp: null, deathT: 0, boomT: 0, stageKills: 0, stageStart: 0 };
const P = { pos: new V3(0, 6, 0), vel: new V3() };
// Per-stage health tuning for the first loop (stage 1, stage 2, ...).
const ENEMY_HP_STAGE = [.5, .9], BOSS_HP_STAGE = [.85, .95], DENSITY_STAGE = [.5, .8, .9];
const density = () => G.loop ? 1 : DENSITY_STAGE[G.si] ?? 1;
const DL = () => G.si + G.loop * 7;  // difficulty level (stage + endless loops)
// Glitch mods: optional run modifiers chosen on the title screen. Each changes the score multiplier.
const MODS = [
  { id: 'turbo', name: 'Turbo', desc: 'Everything 30% faster', mul: 1.3 },
  { id: 'bighead', name: 'Big Head Mode', desc: 'Enemies are 60% bigger', mul: .9 },
  { id: 'glass', name: 'Glass Cannon', desc: 'Double damage, half hull', mul: 1.4 },
  { id: 'hell', name: 'Bullet Hell', desc: 'Enemies fire 60% more', mul: 1.6 },
  { id: 'disco', name: 'Disco Rig', desc: 'The sky will not stop partying', mul: 1 },
];
G.mods = new Set(save.mods || []);
const mod = id => G.mods.has(id);
const scoreMul = () => MODS.reduce((m, x) => m * (G.mods.has(x.id) ? x.mul : 1), 1);
function addScore(v) { P.score += Math.round(v * scoreMul()); }
const ERRCODES = ['0x0000DEAD', 'SEGFAULT!', 'KERNEL PANIC', 'STACK OVERFLOW', 'ERROR 404: ENEMY', 'BLUE-SCREENED', 'NULL POINTER!', 'EXIT CODE 137', 'UNPLUGGED!', 'CTRL+Z DENIED', 'DIVIDE BY ZERO', 'OUT OF MEMORY', 'FATAL EXCEPTION', 'THERMAL SHUTDOWN'];
const TIPS = ['Graze bullets on purpose: near misses charge your Ctrl+Alt+Del bomb.', 'Barrel roll (Shift) destroys bullets that touch you while spinning.', 'Every boss overheats at 66% and 33% health: unload everything for double damage.', 'Pick the passive shown on a weapon\'s card as its evolution partner to unlock a gold EVO upgrade.', 'Red blinking bullets are harmless for a split second after they appear.', 'Boosting (B) pulls XP bits in from twice as far.', 'Pause (P) shows your whole build and which passives evolve which weapons.', 'Catch the golden Free RAM stick for a free upgrade and a mountain of XP.'];
const MOTES = { keyboard: [.7, .9, 1.8], aio: [.5, 1.5, 2], gpu: [.5, 1.8, 1.1], ram: [1.3, .7, 2], io: [2, 1.1, .5], cpu: [.6, 2, 1.8], caseOut: [1.8, 1.4, 1], caseIn: [1.1, 1.1, 2] };
const KAI = {
  stage: ['Mom said one more game. This IS one more game.', "Whoa, the cooler is huge. Don't touch the fans. Don't touch the fans.", 'This GPU cost more than my bike. Try not to scratch it.', "RAM sticks this tall? So THAT's where my 32 gigs went.", 'Every port is a door. Every door is trouble.', "I'm INSIDE my monitor. Hi, past me. Stop doom-scrolling!", 'The CPU. Sixty-four cores of pure attitude.', 'Last level. Then homework. Probably.'],
  evo: ['It EVOLVED. I am so proud of this weapon.', 'Firmware update: maximum chaos.', 'That is not a weapon. That is a lifestyle.', 'Patch notes: everything explodes more.'],
  clutch: ['Running on 1% battery and pure spite!', 'Never in doubt. Okay, slightly in doubt.', 'My life flashed before my eyes. It was mostly loading screens.'],
  spike: ['Level up! Bullets? Deleted.', 'Personal space, enforced.', 'Shockwave! Mom, did you see that?'],
  bossHit: ['First hit! That one is going in the highlight reel.', 'Bonk. Sounds expensive.', 'Found the weak spot. It is everywhere.'],
  win: ['GG! Too easy. ...Okay, it was a little hard.', 'Boss deleted. Recycle bin emptied.', 'And THAT is why you dust your PC.', 'Achievement unlocked: hardware tamer.'],
  milestone: ['Level {n}! I am becoming the overclock.', 'Level {n}! My parents would be so confused.', 'Level {n}. Somebody stop me. Actually don\'t.'],
  level: ['Ooh, shiny upgrade!', "Patch notes: I'm better now.", 'New gear unlocked!', 'Installing awesome.exe...'],
  low: ["Hull's cooked! I need repairs!", 'This is fine. This is FINE.', 'Low health! Like my phone battery!'],
  bomb: ['Ctrl! Alt! DELETE!', 'Have you tried turning it off and on again?', 'End task. ALL the tasks.'],
  goblin: ['FREE RAM?! Get it get it get it!', "That's a legendary drop! Chase it!"],
  boss: ['Big one incoming. Hands on the keyboard!', "Boss fight! Somebody pause the... oh, I can't.", 'Okay. Deep breath. Gamer mode.'],
  multi: ['Did you SEE that?!', 'Clip it! Somebody clip that!', "I'm cracked. Officially cracked."],
  graze: ['Too close!', 'Matrix dodge!', 'Missed me! Missed me!', 'That one parted my hair.'],
  overheat: ['It\'s overheating! Unload everything!', 'Thermal throttle! Hit it NOW!', 'It\'s cooking! Free damage!'],
};
let kaiT = 0;
function kai(kind, force = false) { if (!force && G.time < kaiT) return; kaiT = G.time + 9; const l = KAI[kind]; say('Kai', kind === 'stage' ? l[G.si] : pick(l)); }
save.rec ||= { best: 0, far: 0, kills: 0, runs: 0, wins: 0 }; save.ach ||= {}; save.ranks ||= {};
const ST = {};
const keys = {};
let enemies = [], pShots = [], eShots = [], bits = [], heals = [], hazards = [], dataRings = [], wells = [], novas = [], sweeps = [], ions = [], lasers = [], walls = [], flashes = [];
let boss = null, env = null, envName = '', chunks = [], reserve = [], groundTile = 50;
const skyBase = [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()];
const TG = [];

function resetPlayer() {
  G.bk = 0; G.statK = 0; G.echo = []; G.bossMarkT = 0;
  Object.assign(P, { hp: 100, maxHp: 100, inv: 0, roll: 0, rollCd: 0, rollDir: 1, lvl: 1, xp: 0, prim: [1, 0, 0], active: 0, sec: Array(SECONDARY.length).fill(0), pas: Array(PASSIVE.length).fill(0), secT: Array(SECONDARY.length).fill(1.5), fireT: 0, score: 0, combo: 0, comboT: 0, bladeA: 0, droneT: [0, 0, 0, 0, 0, 0], boost: 1, bomb: 0, restore: 1, maxCombo: 0 });
  P.pos.set(0, 6, 0); P.vel.set(0, 0, 0); G.surgeT = 0; recompute();
}
function recompute() {
  const p = P.pas;
  Object.assign(ST, { dmg: 1 + .12 * p[0], rate: 1 + .1 * p[1], armor: 1 - .06 * p[2], regen: .9 * p[3], speed: 1 + .1 * p[4], magnet: 1 + .4 * p[5], crit: .05 + .06 * p[6], cd: 1 - .08 * p[7] });
  Object.assign(ST, { pierce: p[8], area: 1 + .12 * p[9], xp: 1 + .12 * p[10], critM: 2 + .35 * p[11], threads: p[12], dur: 1 + .15 * p[13], recycle: .15 * p[14], surge: p[15] ? 24 - 4 * p[15] : 0, bombC: 1 + .3 * p[16], bombD: 1 + .25 * p[16], streak: .1 * p[17], bossD: 1 + .12 * p[18], burn: .1 * p[19] });
  Object.assign(ST, { dual: .12 * p[20], overflow: .3 * p[21], gc: p[22] ? 2 + 1.5 * p[22] : 0, ray: .15 * p[23], exec: .07 * p[24], backup: .12 * p[25], statN: p[26] ? 14 - 2 * p[26] : 0, statArcs: 1 + p[26], loot: .015 * p[27], zero: .4 * p[28], clutch: p[29] });
  if (mod('glass')) ST.dmg *= 2;
  ST.dmgBase = ST.dmg; ST.rateBase = ST.rate;
  P.maxHp = Math.round((100 + 25 * p[2]) * (mod('glass') ? .5 : 1)); P.hp = Math.min(P.hp, P.maxHp);
}
const xpReq = l => Math.floor(14 + l * 6 + l * l * .4);

/* ============================================================ environment */
function disposeTree(o) { o.traverse(c => { if (c.geometry && !c.geometry.userData.keep) c.geometry.dispose(); }); }
// Per-stage colour grades: subtle split-toning so each world has its own filmic look.
const GRADE = {
  def: { lift: [0, 0, .006], gain: [1, 1, 1], sat: 1.06 },
  keyboard: { lift: [.004, 0, .012], gain: [1.03, 1, .98], sat: 1.08 }, aio: { lift: [0, .008, .014], gain: [.97, 1.01, 1.04], sat: 1.07 },
  gpu: { lift: [0, .01, .004], gain: [.99, 1.03, .98], sat: 1.08 }, ram: { lift: [.01, 0, .012], gain: [1.03, .98, 1.02], sat: 1.08 },
  io: { lift: [.01, .006, 0], gain: [1.04, 1.01, .96], sat: 1.06 }, monitor: { lift: [.006, 0, .016], gain: [.98, 1, 1.04], sat: 1.1 },
  cpu: { lift: [0, .004, .016], gain: [.97, 1, 1.05], sat: 1.06 }, caseOut: { lift: [.008, .004, 0], gain: [1.04, 1.01, .97], sat: 1.05 }, caseIn: { lift: [0, .004, .012], gain: [.99, 1, 1.03], sat: 1.06 },
};
// Real reflections: once per stage, capture the world around the ship into a cube map so its clearcoat reflects the actual stage.
const reflRT = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
const cubeCam = new THREE.CubeCamera(1, 900, reflRT); scene.add(cubeCam);
let shipEnv = null; const shipMats = new Set();
function captureReflections() {
  try {
    if (!renderer || quality !== 'high') return;
    const vis = []; for (const o of [PL.ship, points, streakIM, brIM, hpBg, hpFg]) { vis.push(o.visible); o.visible = false; }
    cubeCam.position.set(P.pos.x, P.pos.y + 1, P.pos.z); cubeCam.update(renderer, scene);
    [PL.ship, points, streakIM, brIM, hpBg, hpFg].forEach((o, i) => o.visible = vis[i]);
    if (!shipMats.size) PL.ship.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) shipMats.add(o.material); });
    const pm = pmrem.fromCubemap(reflRT.texture); if (shipEnv) shipEnv.dispose(); shipEnv = pm;
    for (const m of shipMats) { m.envMap = pm.texture; m.envMapIntensity = m.transparent ? .35 : 1.15; m.needsUpdate = true; }
  } catch (e) { console.warn('reflection capture skipped', e); }
}
// Floor readability: everything at floor level is dimmed and made less mirror-like so the ship stands out.
const TAMED = new WeakSet(), twp = new V3();
function tameEnv(root) {
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (!o.isMesh) return; o.getWorldPosition(twp); const low = twp.y < 1.2;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m || TAMED.has(m)) continue; TAMED.add(m);
      if (m.isMeshStandardMaterial) {
        m.envMapIntensity = (m.envMapIntensity ?? 1) * (low ? .38 : .6);
        if (m.metalness > .4) m.roughness = Math.max(m.roughness, low ? .5 : .35);
        if (m.clearcoat) m.clearcoat *= .35;
        if (low) { m.color.multiplyScalar(.74); if (m.emissive) m.emissiveIntensity = (m.emissiveIntensity ?? 1) * .6; }
      } else if (m.isMeshBasicMaterial && !m.map) m.color.multiplyScalar(low ? .7 : .85);
      if (!low && m.isMeshStandardMaterial && m.emissive && m.emissiveIntensity > 1) m.emissiveIntensity *= .8;
    }
  });
}
function loadEnv(name) {
  for (const c of chunks) { scene.remove(c); disposeTree(c); } for (const c of reserve) disposeTree(c); chunks = []; reserve = [];
  env = makeEnv(name); envName = name;
  const gr = env.ground; groundTile = gr.tile;
  const map = M.ctex(gr.canvas, [440 / gr.tile, 900 / gr.tile]);
  const old = ground.material; if (old.map) old.map.dispose(); old.dispose();
  ground.material = new THREE.MeshStandardMaterial({ map, color: new THREE.Color(gr.color ?? 0xffffff).multiplyScalar(.72), roughness: Math.max(.6, gr.rough), metalness: gr.metal * .45, envMapIntensity: .4, emissiveMap: gr.emissive ? map : null, emissive: gr.emissive ? new THREE.Color(gr.emissive, gr.emissive, gr.emissive) : new THREE.Color(0) });
  skyMat.uniforms.top.value.set(env.sky[0]); skyMat.uniforms.mid.value.set(env.sky[1]); skyMat.uniforms.bot.value.set(env.sky[2]);
  scene.fog = new THREE.Fog(env.fog[0], env.fog[1], env.fog[2]);
  renderer.toneMappingExposure = env.exposure * G.bright;
  sun.color.set(env.light.sun); sun.intensity = env.light.sunI; hemi.color.set(env.light.hs); hemi.groundColor.set(env.light.hg); hemi.intensity = env.light.hi;
  skyBase[0].set(env.sky[0]); skyBase[1].set(env.sky[1]); skyBase[2].set(env.sky[2]); skyBase[3].set(env.fog[0]);
  // themed sky: bake the detail layer once, then add a random selection of distant landmarks
  { let tex = null; try { tex = bakeSky(renderer, name, quality === 'high'); } catch (e) { console.warn('sky bake skipped', e); } setSkyLook(skyMat, name, tex);
    if (skyProps) { scene.remove(skyProps.group); skyProps.dispose(); skyProps = null; }
    try { const acc = new THREE.Color(env.sky[1]).offsetHSL(0, .15, .22); skyProps = buildSkyProps(name, env.sky[1], acc); scene.add(skyProps.group); } catch (e) { console.warn('sky props skipped', e); } }
  { const gd = GRADE[name] || GRADE.def, u = fxPass.uniforms; u.uLift.value.set(...gd.lift); u.uGain.value.set(...gd.gain); u.uSat.value = gd.sat; }

  const pieces = PIECES[name] || [];
  for (let i = 0; i < 20; i++) {
    const c = env.chunk(i);
    if (pieces.length && i % 5 !== 0) { const a = (i + Math.floor(Math.random() * pieces.length)) % pieces.length; pieces[a](c); if (i % 3 === 0 && pieces.length > 2) pieces[(a + 1 + Math.floor(Math.random() * (pieces.length - 1))) % pieces.length](c); }
    tameEnv(c); if (i < 8) { c.position.z = 60 - i * CHUNK_L; scene.add(c); chunks.push(c); } else reserve.push(c);
    if (i === 7) { G.chunkQ = { n: 8, name, pieces }; break; }
  }
  captureReflections();
}
function buildQueuedChunk() {
  const q = G.chunkQ; if (!q || q.name !== envName) { G.chunkQ = null; return; }
  const c = env.chunk(q.n), P2 = q.pieces;
  if (P2.length && q.n % 5 !== 0) { const a = (q.n + Math.floor(Math.random() * P2.length)) % P2.length; P2[a](c); if (q.n % 3 === 0 && P2.length > 2) P2[(a + 1 + Math.floor(Math.random() * (P2.length - 1))) % P2.length](c); }
  tameEnv(c); reserve.push(c); if (++q.n >= 20) G.chunkQ = null;
}
function scrollWorld(dt) {
  const d = G.speed * dt;
  if (ground.material.map) ground.material.map.offset.y += d / groundTile;
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i]; c.position.z += d;
    if (c.position.z - CHUNK_L > 40) {
      let back = Infinity; for (const o of chunks) back = Math.min(back, o.position.z);
      if (reserve.length < 1) { c.position.z = back - CHUNK_L; continue; }
      scene.remove(c); reserve.push(c);
      const n = reserve.splice((Math.random() * (reserve.length - 1)) | 0, 1)[0];
      n.position.z = back - CHUNK_L; if (env.mirror !== false) n.scale.x = Math.random() < .5 ? -1 : 1; scene.add(n); chunks[i] = n;
    }
  }
  env.tick && env.tick(dt, G.time, chunks);
}

/* ============================================================ player */
const PL = M.buildPlayer(); scene.add(PL.ship);
// Hero readability: a cool fresnel rim on every ship surface + a thin dark outline around the hull, so the ship
// separates from bright floors (outline) and dark skies (rim) alike.
const SHIP_RIM = { uRimCol: { value: new THREE.Color(.55, .85, 1.25) }, uRimK: { value: .85 } };
const outlineMat = new THREE.MeshBasicMaterial({ color: 0x04060c, side: THREE.BackSide });
outlineMat.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normalize(objectNormal) * .045;'); };
{
  const outl = [];
  PL.ship.traverse(o => {
    if (!o.isMesh) return; const m = o.material;
    if (m.transparent) { m.envMapIntensity = .35; if (m.clearcoat) m.clearcoat = .25; if (m.iridescence) m.iridescence = .2; return; }
    if (m.isMeshStandardMaterial && !m.userData.heroRim) {
      m.userData.heroRim = true;
      m.onBeforeCompile = sh => { sh.uniforms.uRimCol = SHIP_RIM.uRimCol; sh.uniforms.uRimK = SHIP_RIM.uRimK;
        sh.fragmentShader = 'uniform vec3 uRimCol; uniform float uRimK;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n float hrF = 1. - clamp(dot(normalize(normal), normalize(vViewPosition)), 0., 1.);\n totalEmissiveRadiance += uRimCol * uRimK * pow(hrF, 3.);'); };
      m.customProgramCacheKey = () => 'heroRim'; m.needsUpdate = true;
    }
    // outline only the big merged hull parts (direct children of the ship body), not tiny details or glass
    if (o.parent === PL.body && m.isMeshStandardMaterial && !m.transparent) outl.push(o);
  });
  for (const o of outl) { const ol = new THREE.Mesh(o.geometry, outlineMat); ol.position.copy(o.position); ol.rotation.copy(o.rotation); ol.scale.copy(o.scale); ol.castShadow = false; ol.renderOrder = -1; o.parent.add(ol); }
}
const hitDot = new THREE.Mesh(new THREE.SphereGeometry(.32, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3, 3.4), toneMapped: false, depthTest: false, transparent: true }));
hitDot.renderOrder = 30; PL.ship.add(hitDot); hitDot.position.set(0, .35, .3);
const engLight = new THREE.PointLight(0x5fd8ff, 16, 12, 2); engLight.position.set(0, .4, 5); PL.ship.add(engLight);
// Muzzle light flashes on the hull with every primary volley; a cool kicker light from ahead rims the ship and enemies.
const muzzleL = new THREE.PointLight(0x9fe8ff, 0, 9, 2); muzzleL.position.set(0, .3, -3.2); PL.ship.add(muzzleL);
// (the old kicker light caused clearcoat glare toward the camera; ship and enemy rims are now done in-shader instead)
const kicker = { position: new V3(), target: { position: new V3() } };
// Boost speed streaks: thin additive bars that rush past the camera.
const streakIM = new THREE.InstancedMesh(new THREE.BoxGeometry(.035, .035, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), 70);
streakIM.frustumCulled = false; streakIM.count = 0; scene.add(streakIM);
const streaks = Array.from({ length: 70 }, () => ({ x: 0, y: 0, z: 1, len: 1 }));
const reticleTex = (() => { const c = M.cvs(128, 128, (g, w) => { g.strokeStyle = '#fff'; g.lineWidth = 8; const a = 14, b = 44; for (const [x, y, sx, sy] of [[a, a, 1, 1], [w - a, a, -1, 1], [a, w - a, 1, -1], [w - a, w - a, -1, -1]]) { g.beginPath(); g.moveTo(x, y + sy * b); g.lineTo(x, y); g.lineTo(x + sx * b, y); g.stroke(); } g.fillStyle = '#fff'; g.fillRect(60, 60, 8, 8); }); const t = new THREE.CanvasTexture(c); return t; })();
const reticles = [2.4, 1.8].map(s => { const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: reticleTex, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false, color: new THREE.Color(.5, 2.2, 2.6) })); m.renderOrder = 20; scene.add(m); return m; });
const droneMeshes = Array.from({ length: 6 }, () => {
  const g = new THREE.Group();
  M.mk(new THREE.ConeGeometry(.4, 1.4, 12).rotateX(-Math.PI / 2), M.phys(0xf5f7fb, { metalness: .3 }), 0, 0, 0, g);
  M.mk(new THREE.TorusGeometry(.55, .05, 8, 24), M.glow(0x59a8ff, 1.3), 0, 0, .3, g, false);
  M.mk(new THREE.SphereGeometry(.13, 10, 8), M.glow(0x9fe8ff, 1.8), 0, 0, .75, g, false);
  g.visible = false; scene.add(g); return g;
});
const DRONE_OFF = [[-3.4, 1, 1.2], [3.4, 1, 1.2], [-5.2, -.6, 2.4], [5.2, -.6, 2.4], [-7, 1.6, 3.6], [7, 1.6, 3.6]];

function readInput() {
  let x = 0, y = 0, gpFire = false, gpRoll = false;
  if (keys.KeyA || keys.ArrowLeft) x -= 1; if (keys.KeyD || keys.ArrowRight) x += 1;
  if (keys.KeyW || keys.ArrowUp) y += 1; if (keys.KeyS || keys.ArrowDown) y -= 1;
  const gp = navigator.getGamepads ? navigator.getGamepads()[0] : null;
  if (gp) {
    if (Math.abs(gp.axes[0]) > .15) x = gp.axes[0]; if (Math.abs(gp.axes[1]) > .15) y = -gp.axes[1];
    gpFire = !!(gp.buttons[0]?.pressed || gp.buttons[7]?.pressed); gpRoll = !!(gp.buttons[1]?.pressed || gp.buttons[5]?.pressed);
    G.gpBoost = !!gp.buttons[3]?.pressed; G.gpBrake = !!gp.buttons[2]?.pressed; G.gpBomb = !!gp.buttons[6]?.pressed;
    const sw = !!gp.buttons[4]?.pressed; if (sw && !G.gpSw) cyclePrimary(1); G.gpSw = sw;
    const pa = !!gp.buttons[9]?.pressed; if (pa && !G.gpPa) togglePause(); G.gpPa = pa;
  }
  if (touch.active) { x = touch.x; y = touch.y; }
  const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  const r = keys.ShiftLeft || keys.ShiftRight || keys.KeyK || gpRoll || touch.roll; touch.roll = false;
  const bomb = keys.KeyX || (gp && G.gpBomb) || touch.bomb; touch.bomb = false;
  return { x, y, fire: G.auto || G.touch || keys.Space || keys.KeyJ || gpFire, roll: r, boost: keys.KeyB || touch.boost || (gp && G.gpBoost), brake: keys.KeyV || (gp && G.gpBrake), bomb };
}
function updatePlayer(dt) {
  const inp = readInput(), spd = 26 * ST.speed;
  P.vel.x += (inp.x * spd - P.vel.x) * Math.min(1, dt * 9);
  P.vel.y += (inp.y * spd * .85 - P.vel.y) * Math.min(1, dt * 9);
  P.pos.x = clamp(P.pos.x + P.vel.x * dt, -BX, BX); P.pos.y = clamp(P.pos.y + P.vel.y * dt, BY0, BY1);
  P.inv = Math.max(0, P.inv - dt); P.rollCd -= dt; SND.pan = P.pos.x / BX;
  if (inp.roll && P.rollCd <= 0 && P.roll <= 0) { P.roll = .55; P.rollCd = 1.1 / ST.speed; P.rollDir = inp.x ? -Math.sign(inp.x) : (Math.random() < .5 ? 1 : -1); P.vel.x += -P.rollDir * 16; SND.play('roll'); }
  if (P.roll > 0) P.roll -= dt;
  if (ST.regen && P.hp > 0) P.hp = Math.min(P.maxHp, P.hp + ST.regen * dt);
  const low = ST.clutch && P.hp < P.maxHp * .35 && P.hp > 0;
  ST.dmg = ST.dmgBase * (1 + ST.streak * Math.min(1, P.combo / 60)) * (low ? 1 + .15 * ST.clutch : 1); ST.rate = ST.rateBase * (low ? 1 + .1 * ST.clutch : 1);
  if (G.bk > 0 && P.hp > 0) { const r = Math.min(G.bk, dt * Math.max(3, G.bk * .45)); P.hp = Math.min(P.maxHp, P.hp + r); G.bk -= r; } if (ST.surge && G.surgeT > 0) { G.surgeT -= dt; if (G.surgeT <= 0) { ringFx(P.pos, 3.5, 0xffe66b, .35, .8, 2); SND.play('select'); } }
  if (P.comboT > 0) { P.comboT -= dt; if (P.comboT <= 0) { if (P.combo >= 25) toast(`Chain broken at ${P.combo}`); P.combo = 0; } }
  const want = inp.boost && P.boost > .04 ? 1.7 : inp.brake && P.boost > .04 ? .55 : 1;
  if (want !== 1) P.boost = Math.max(0, P.boost - dt * .4); else P.boost = Math.min(1, P.boost + dt * .2);
  G.spdMul += (want - G.spdMul) * Math.min(1, dt * 4);
  if (want > 1 && !G.boosting) { SND.play('boost'); G.ca += .004; } G.boosting = want > 1;
  if (inp.bomb && P.bomb >= 1) bomb();
  firePrimary(dt, inp.fire);
  shipVisual(dt);
}
function shipVisual(dt) {
  PL.ship.position.copy(P.pos);
  const ra = P.roll > 0 ? (1 - P.roll / .55) * TAU * P.rollDir : 0;
  PL.ship.rotation.set(P.vel.y * .022, -P.vel.x * .012, -P.vel.x * .035 + ra);
  PL.ship.visible = P.inv > 0 && G.state !== 'title' ? Math.floor(G.time * 22) % 2 === 0 : true;
  PL.head.rotation.y = -P.vel.x * .02;
  hitDot.visible = G.state !== 'title'; hitDot.material.opacity = .65 + Math.sin(G.time * 10) * .3;
  const bo = Math.min(1, Math.max(0, (G.spdMul - 1) * 2.5));
  if (G.shipGlow > 0 || G.glowOn) { G.shipGlow = Math.max(0, (G.shipGlow || 0) - dt * 1.6); const k = G.shipGlow * G.shipGlow; for (const m of [PL.mats.white, PL.mats.blue, PL.mats.orange]) if (m.emissive) m.emissive.setRGB(1 * k, .75 * k, .2 * k); G.glowOn = G.shipGlow > 0; }
  for (const f of PL.flames) { f.scale.z = .85 + bo * .75 + Math.random() * .12; f.scale.x = f.scale.y = 1 + bo * .15; f.material.uniforms.uT.value = G.time % 100; f.material.uniforms.uBoost.value = bo; }
  for (const f of PL.fans) f.rotation.z += dt * (28 + bo * 30);
  engLight.intensity = 14 + bo * 22 + Math.random() * 3; muzzleL.intensity *= Math.exp(-dt * 28);
  kicker.position.set(P.pos.x - 8, P.pos.y + 16, P.pos.z - 60); kicker.target.position.copy(P.pos);
  if (G.state !== 'title' && PL.ship.visible) {
    // wingtip vapor trails while banking hard or boosting
    const bank = Math.min(1, Math.abs(P.vel.x) / 22 + Math.abs(P.vel.y) / 30 + bo);
    if (bank > .25) for (const tp of PL.tips) { tp.getWorldPosition(tmp3); emit(tmp3.x, tmp3.y, tmp3.z + .3, rand(-.2, .2), rand(-.2, .2), rand(6, 9), rand(.14, .2), .12, .22, .55 * bank, .62 * bank, .72 * bank, 1.6, 0, .1); }
    // damaged hull: smoke and sparks
    const hf = P.hp / P.maxHp;
    if (hf < .35 && Math.random() < .6 - hf) { emit(P.pos.x + rand(-.8, .8), P.pos.y + .3, P.pos.z + 1, rand(-1, 1), rand(1, 3), rand(10, 16), rand(.5, .9), .6, 2.4, .32, .3, .3, 1, -2, .3); if (Math.random() < .25) emit(P.pos.x + rand(-1.5, 1.5), P.pos.y, P.pos.z + rand(-.5, 1), rand(-6, 6), rand(2, 8), rand(4, 10), rand(.2, .35), .25, 0, 3.4, 1.8, .4, 1.5, 22, .3); }
  }
  // boost speed streaks
  const want = G.state !== 'title' && bo > .05 ? Math.round(70 * bo) : 0;
  streakIM.count = want; streakIM.material.opacity = .55 * bo;
  for (let i = 0; i < want; i++) { const k = streaks[i]; k.z += dt * 260; if (k.z > 10 || k.len === 1) { k.x = P.pos.x + rand(-30, 30); k.y = P.pos.y + rand(-12, 16); if (Math.abs(k.x - P.pos.x) < 4 && Math.abs(k.y - P.pos.y) < 3) k.x += 8; k.z = rand(-160, -40); k.len = rand(6, 16); }
    dummy.position.set(k.x, k.y, k.z); dummy.quaternion.identity(); dummy.scale.set(1, 1, k.len); dummy.updateMatrix(); streakIM.setMatrixAt(i, dummy.matrix); }
  if (want) streakIM.instanceMatrix.needsUpdate = true;
  for (const n of PL.nav) n.scale.setScalar(.8 + Math.sin(G.time * 3.2) * .2);
  { const sp = G.time % 1.4; for (const sb of PL.strobes) sb.visible = sp < .045 || (sp > .13 && sp < .175); }
  for (const s of [-1.08, 1.08]) emit(P.pos.x + s, P.pos.y - .05, P.pos.z + 2.6, rand(-.6, .6), rand(-.6, .6), rand(10, 14), rand(.12, .2), .4, .05, .3, 1.2, 2, 1, 0, .2);
  if (G.state !== 'title') { const n = G.spdMul > 1.2 ? 4 : Math.random() < .7 ? 1 : 0; for (let k = 0; k < n; k++) emit(rand(-34, 34), rand(-1, 26), -140, 0, 0, 200 * G.spdMul, .7, .35, G.spdMul > 1.2 ? .5 : .35, .5, .55, .6, 0); }
  if (G.paint === 'rgb') { PL.mats.white.color.setHSL((G.time * .15) % 1, .75, .6); PL.mats.blue.color.setHSL((G.time * .15 + .5) % 1, .9, .5); }
  let near = false; for (const t of TG) if (t.pos.z < -4 && Math.hypot(t.pos.x - P.pos.x, t.pos.y - P.pos.y) < t.r + 1.6) { near = true; break; }
  reticles.forEach((r, i) => { r.position.set(P.pos.x + P.vel.x * .05 * (i + 1), P.pos.y + P.vel.y * .04 * (i + 1), -22 - i * 22); r.lookAt(camera.position); r.material.color.setRGB(near ? 3.2 : .5, near ? .9 : 2.2, near ? .5 : 2.6); r.visible = G.state !== 'title'; });
}

/* ============================================================ primary weapons */
function cyclePrimary(d) {
  for (let k = 1; k <= 3; k++) { const i = (P.active + d * k + 3) % 3; if (P.prim[i] > 0) { setActive(i); return; } }
}
function setActive(i) { if (P.prim[i] > 0 && P.active !== i) { P.active = i; SND.play('select'); refreshLoadout(); } }
function shot(o) { const p = { t: 0, life: 2, scale: 1, pierce: 0, r: .5, orient: true, ...o }; p.pierce += ST.pierce || 0; if (ST.area > 1) { p.r *= ST.area; p.scale *= 1 + (ST.area - 1) * .6; if (p.blast) p.blast *= ST.area; } p.prev = p.pos.clone(); pShots.push(p); return p; }
function firePrimary(dt, fire) {
  P.fireT = Math.max(-.05, P.fireT - dt);
  if (!fire || P.fireT > 0 || G.state === 'title') return;
  const i = P.active, l = P.prim[i]; if (!l) return;
  const w = PRIMARY[i], s = w.stat(l); P.fireT += 1 / (s.rate * ST.rate);
  const ox = P.pos.x, oy = P.pos.y - .1, oz = P.pos.z - 2.6;
  if (w.id === 'pulse') {
    for (let k = 0; k < s.streams; k++) { const off = (k - (s.streams - 1) / 2) * .62; shot({ prim: 1, pool: 'bolt', pos: new V3(ox + off, oy, oz), vel: new V3(off * 1.5, 0, -240), dmg: s.dmg, r: .5, life: 1.8, col: COL.pulse, home: s.home || 1.5, ht: 0 }); }
    SND.play('pulse');
  } else if (w.id === 'scatter') {
    const n = s.count;
    for (let k = 0; k < n; k++) { const a = n > 1 ? (k - (n - 1) / 2) / ((n - 1) / 2) * s.spread : 0; const b = (k % 2 ? 1 : -1) * .04 * (n > 5 ? 1 : 0); shot({ prim: 1, pool: 'orb', pos: new V3(ox, oy, oz), vel: new V3(Math.sin(a) * 190, Math.sin(b) * 190, -Math.cos(a) * 190), dmg: s.dmg, r: .6, life: 1.4, col: COL.scatter, orient: false }); }
    SND.play('scatter');
  } else {
    shot({ prim: 1, pool: 'lance', pos: new V3(ox, oy, oz - 1), vel: new V3(0, 0, -200), dmg: s.dmg, r: .9 * s.size, pierce: s.pierce, blast: s.blast, scale: s.size, life: 2.2, col: COL.lance });
    SND.play('lance');
  }
  const c = w.id === 'pulse' ? [.6, 2.6, 3.2] : w.id === 'scatter' ? [3.2, 1.6, .4] : [2.6, .9, 3.4];
  muzzleL.color.setRGB(c[0] / 3.4, c[1] / 3.4, c[2] / 3.4); muzzleL.intensity = w.id === 'lance' ? 12 : 6;
  emit(ox, oy, oz - .6, 0, 0, -12, .05, 1.1, .3, c[0] * .5, c[1] * .5, c[2] * .5, 0); emit(ox, oy, oz - 1.2, 0, 0, -30, .05, .8, 2.5, c[0] * .35, c[1] * .35, c[2] * .35, 0);
}

/* ============================================================ targeting + damage */
function buildTargets() {
  TG.length = 0;
  for (const e of enemies) if (!e.dead && e.pos.z < 10 && e.pos.z > -270) TG.push(e.tg);
  if (boss && boss.enter <= 0 && boss.hp > 0) for (const h of boss.hits) TG.push(h);
}
function alive(t) { return t && (t.boss ? boss && boss.hp > 0 && boss.hits.includes(t) : !t.e.dead); }
function nearestTarget(pos, maxXY = 1e9) {
  let best = null, bd = 1e18;
  for (const t of TG) { if (t.pos.z > pos.z + 4) continue; const dxy = Math.hypot(t.pos.x - pos.x, t.pos.y - pos.y); if (dxy > maxXY) continue; const d = dxy * dxy * 3 + (t.pos.z - pos.z) ** 2 * .2; if (d < bd) { bd = d; best = t; } }
  return best;
}
function hitTarget(t, dmg, at) {
  const crit = Math.random() < ST.crit, d = dmg * ST.dmg * (crit ? ST.critM || 2 : 1);
  if (t.boss) hurtBoss(d); else { if (ST.burn && !t.e.dead) { t.e.burnD = Math.max(t.e.burnT > G.time ? t.e.burnD : 0, d * ST.burn); t.e.burnT = G.time + 2; } hurtEnemy(t.e, d); }
  dmgNum(at || t.pos, d, crit, t.e || t);
}
function explode(pos, radius, dmg, col = 0xffa53a, sfx = true) {
  for (const t of TG) if (alive(t) && t.pos.distanceTo(pos) < radius + t.r) hitTarget(t, dmg, t.pos);
  const c = C3(col);
  ringFx(pos, radius, col, .4); burst(pos, 14, c, radius * 4, .45, .9);
  const pz = prox(pos.z), rr = Math.min(radius, 6);
  for (let k = 0; k < 8; k++) { tmp.randomDirection().multiplyScalar(rr * rand(5, 9)); emit(pos.x, pos.y, pos.z, tmp.x, tmp.y, tmp.z, rand(.18, .3), .35, 0, 3.6 * pz, 3.2 * pz, 2.6 * pz, 5, 0, .3); }
  emit(pos.x, pos.y, pos.z, 0, 0, 0, .14, rr * 1.1, rr * 2, c[0] * 2.4 * pz, c[1] * 2.4 * pz, c[2] * 2.4 * pz, 0, 0, .3);
  flash(pos, radius * .75, col, .16); if (sfx) SND.play('boom', .6);
}

/* ============================================================ secondary weapons */
function secStat(i) {
  const l = P.sec[i], s = SECONDARY[i].stat(Math.min(6, l));
  if (l >= 7) { for (const k of ['dmg', 'dps']) if (s[k]) s[k] = Math.round(s[k] * 1.8); if (s.count) s.count += 2; if (s.cd) s.cd *= .7; if (s.radius) s.radius *= 1.35; if (s.chains) s.chains += 5; if (s.streams) s.streams += 1; if (s.width) s.width *= 1.6; if (s.maxR) s.maxR *= 1.4; if (s.dur) s.dur *= 1.4; if (s.gens) s.gens = Math.min(5, s.gens + 1); if (s.bounces) s.bounces += 4; if (s.amp) s.amp *= 1.5; if (s.hops) s.hops += 3; if (s.rate) s.rate *= 1.4; }
  const A = ST.area || 1, th = ST.threads || 0;
  for (const k of ['radius', 'width', 'maxR', 'range']) if (s[k]) s[k] *= A;
  if (s.dur) s.dur *= ST.dur || 1;
  if (s.count) s.count += Math.floor((th + 1) / 2);
  if (s.chains) s.chains += th;
  if (s.streams && th >= 4) s.streams += 1;
  return s;
}
function updateSecondaries(dt) {
  for (let i = 0; i < SECONDARY.length; i++) {
    const l = P.sec[i]; if (!l) continue; const w = SECONDARY[i];
    if (w.id === 'blades' || w.id === 'drones') continue;
    P.secT[i] -= dt;
    if (P.secT[i] <= 0) { const s = secStat(i), ok = fireSec(w.id, s); P.secT[i] = ok ? s.cd * ST.cd : .25; if (ok && ST.dual && Math.random() < ST.dual) G.echo.push([i, .16]); }
  }
  if (G.echo.length) { for (const e of G.echo) { e[1] -= dt; if (e[1] <= 0 && fireSec(SECONDARY[e[0]].id, secStat(e[0]))) ringFx(P.pos, 2.2, 0x7af0ff, .2, .5, 1.2); } compact(G.echo, e => e[1] > 0); }
  updPings(dt); updGhosts(dt); updScans(dt); updCuts(dt);
  updBlades(dt); updDrones(dt); updWells(dt); updSweeps(dt); updNovas(dt); updIons(dt); updLasers(dt); updWalls(dt);
}
function fireSec(id, s) {
  const o = P.pos;
  switch (id) {
    case 'missiles': {
      if (!TG.length) return false;
      for (let k = 0; k < s.count; k++) { const side = k % 2 ? 1 : -1; shot({ pool: 'missile', kind: 'missile', pos: new V3(o.x + side * 1.3, o.y + .2, o.z), vel: new V3(side * rand(10, 20), rand(4, 12), -25), dmg: s.dmg, r: .8, life: 4, col: COL.missile, tgt: pick(TG), speed: 135, turn: 4.5, aoe: 2.6 }); }
      SND.play('missile'); return true;
    }
    case 'lightning': {
      let cur = nearestTarget(o, 40); if (!cur || cur.pos.z < -160) return false;
      const hit = new Set(); let from = tmp2.set(o.x, o.y, o.z - 2).clone();
      // plasma charge at the ship (kept small and dim so the ship stays readable)
      for (let k2 = 0; k2 < 8; k2++) { tmp.randomDirection().multiplyScalar(rand(3, 7)); emit(from.x, from.y, from.z - 1.5, tmp.x, tmp.y, tmp.z, .16, .4, 0, 1.8, 1.7, .6, 3, 0, .2); }
      G.hitstop = Math.max(G.hitstop, .02);
      for (let k = 0; k < s.chains && cur; k++) {
        hit.add(cur);
        // main arc: wide electric glow, bright core, white-hot filament; each re-drawn with fresh jitter for a crackling look
        bolt(from, cur.pos, [2.8, 2.6, .8], .42, .24, 10, .09); bolt(from, cur.pos, [4, 4, 3.6], .1, .16, 10, .06);
        hitTarget(cur, s.dmg, cur.pos);
        burst(cur.pos, 18, [3, 2.8, .9], 22, .4, .7); flash(cur.pos, 3.6, 0xfff36b, .2); ringFx(cur.pos, 3.2, 0xfff36b, .28, .7, 2.6);
        for (let k2 = 0; k2 < 6; k2++) { tmp.randomDirection().multiplyScalar(rand(10, 26)); emit(cur.pos.x, cur.pos.y, cur.pos.z, tmp.x, tmp.y, tmp.z, rand(.15, .3), .5, 0, 4, 3.8, 1.6, 4, 0, .3); }
        // forks: 2-3 branches per jump, each with its own sub-fork
        for (let f = 0, nf = k < 5 ? 2 + (Math.random() < .5 ? 1 : 0) : 1; f < nf; f++) {
          const m = tmp3.copy(from).lerp(cur.pos, rand(.2, .8)).clone(), e2 = m.clone().add(tmp.randomDirection().multiplyScalar(rand(4, 9)));
          bolt(m, e2, [3, 2.9, 1.2], .16, .18, 6, .12);
          const m2 = m.clone().lerp(e2, rand(.4, .8)), e3 = m2.clone().add(tmp.randomDirection().multiplyScalar(rand(2, 4))); bolt(m2, e3, [1.6, 1.5, .4], .1, .14, 4, .15);
        }
        from = cur.pos.clone(); let nb = null, nd = s.range;
        for (const t of TG) { if (hit.has(t) || !alive(t)) continue; const d = t.pos.distanceTo(from); if (d < nd) { nd = d; nb = t; } }
        cur = nb;
      }
      SND.play('zap'); return true;
    }
    case 'shock': {
      if (!TG.some(t => t.pos.distanceTo(o) < s.radius + 6) && !eShots.some(e => e.pos.distanceTo(o) < s.radius)) return false;
      ringFx(o, s.radius, 0x7dffb5, .5, 1, 2.5); ringFx(o, s.radius * .7, 0xffffff, .35, 1, 1.5); flash(o, 3, 0x7dffb5, .15);
      for (let k = 0; k < 40; k++) { const a = k / 40 * TAU; emit(o.x, o.y, o.z, Math.cos(a) * s.radius * 3, Math.sin(a) * s.radius * 3, rand(-3, 3), .32, .7, 0, 1, 3.4, 2, 3, 0, .3); }
      for (const t of TG) if (t.pos.distanceTo(o) < s.radius + t.r) hitTarget(t, s.dmg, t.pos);
      for (const e of eShots) if (e.pos.distanceTo(o) < s.radius) { e.life = 0; emit(e.pos.x, e.pos.y, e.pos.z, 0, 0, 0, .3, 1.2, 0, 1, 3, 2); }
      flashFx(.15); SND.play('shock'); return true;
    }
    case 'twin': {
      for (const side of [-1, 1]) emit(o.x + side * 2.6, o.y, o.z - 1.2, 0, 0, -6, .06, 1.6, .3, 3.2, 1, 2.6, 0);
      for (const side of [-1, 1]) for (let k = 0; k < s.streams; k++) { const a = side * (.22 + k * .11); shot({ pool: 'bolt', pos: new V3(o.x + side * 2.6, o.y, o.z - 1), vel: new V3(Math.sin(a) * 210, 0, -Math.cos(a) * 210), dmg: s.dmg, r: .5, life: 1.5, col: COL.twin }); }
      return true;
    }
    case 'mines': {
      for (let k = 0; k < s.count; k++) shot({ pool: 'mine', kind: 'mine', noHit: true, orient: false, pos: new V3(o.x, o.y, o.z - 2), vel: new V3(rand(-14, 14), rand(-4, 7), rand(-95, -70)), dmg: s.dmg, radius: s.radius, life: 7, col: COL.mine });
      return true;
    }
    case 'rail': {
      if (!TG.length) return false;
      const a = new V3(o.x, o.y, o.z - 2), b = new V3(o.x, o.y, -420);
      beam(a, b, s.width * .48, [3.5, 3.5, 4], .3); beam(a, b, s.width * 1.5, [.45, .9, 2.2], .35); beam(a, b, s.width * 3.2, [.14, .26, .7], .45);
      for (let k = 0; k < 70; k++) { const z = a.z - k * 3.2, an = k * .55, rr = s.width * .7; emit(a.x + Math.cos(an) * rr, a.y + Math.sin(an) * rr, z, Math.cos(an) * 3, Math.sin(an) * 3, 0, rand(.35, .6), .5, .1, 1.6, 2.4, 4, 1.2, 0, .3); }
      ringFx(a, 3, 0xe6f1ff, .25, .6, 2.6); flash(a, 1.8, 0xe6f1ff, .12);
      for (const t of TG) if (t.pos.z < 0 && Math.hypot(t.pos.x - o.x, t.pos.y - o.y) < s.width + t.r * .6) hitTarget(t, s.dmg, t.pos);
      G.shake += .25; SND.play('rail'); return true;
    }
    case 'flak': {
      if (!TG.length) return false;
      for (let k = 0; k < s.count; k++) { const t = TG[(Math.random() * Math.min(TG.length, 6)) | 0]; const d = t.pos.distanceTo(o); tmp.subVectors(t.pos, o).normalize().multiplyScalar(130); shot({ pool: 'orb', kind: 'flak', pos: o.clone(), vel: tmp.clone(), dmg: s.dmg, r: .7, aoe: s.radius, det: d / 130 + .05, life: 3, col: COL.flak, orient: false, scale: 1.3 }); }
      SND.play('scatter'); return true;
    }
    case 'disc': {
      for (let k = 0; k < s.count; k++) shot({ pool: 'disc', kind: 'disc', orient: false, pos: new V3(o.x, o.y, o.z - 2), vel: new V3((k - (s.count - 1) / 2) * 14, 0, -95), dmg: s.dmg, r: 1.5, hitMap: new Map(), life: 4, out: true, col: COL.disc, scale: 1.2 });
      return true;
    }
    case 'sweep': if (!TG.length) return false; sweeps.push({ t: 0, dur: s.dur, dps: s.dps, arc: s.arc, dir: pick([-1, 1]) }); return true;
    case 'nova': {
      if (!TG.length) return false;
      const m = new THREE.Mesh(novaGeo, M.glowAdd(0xb58cff, 2, .9)); m.position.copy(o); scene.add(m);
      novas.push({ m, t: 0, x: o.x, y: o.y, z: o.z - 2, dmg: s.dmg, maxR: Math.min(40, s.maxR), hit: new Set() }); SND.play('ring'); return true;
    }
    case 'gravity': {
      if (!TG.length) return false;
      const g = new THREE.Group(); M.mk(new THREE.SphereGeometry(1.4, 24, 16), new THREE.MeshBasicMaterial({ color: 0x05020c }), 0, 0, 0, g, false);
      const disk = M.mk(new THREE.TorusGeometry(3, .5, 10, 48), M.glowAdd(0x8a7bff, 2, .8), 0, 0, 0, g, false); disk.rotation.x = 1.2;
      const lens = M.mk(new THREE.TorusGeometry(1.75, .07, 6, 64), M.glowAdd(0xffffff, 3, .9), 0, 0, 0, g, false); lens.name = 'lens';
      const p = new V3(clamp(o.x, -12, 12), clamp(o.y, 4, 12), -60); g.position.copy(p); scene.add(g);
      wells.push({ g, disk, pos: p, t: 0, dur: s.dur, dps: s.dps, radius: s.radius }); SND.play('shock'); return true;
    }
    case 'ion': {
      if (!TG.length) return false;
      const sorted = [...TG].sort((a, b) => (b.e ? b.e.hp : 9e9) - (a.e ? a.e.hp : 9e9));
      for (let k = 0; k < s.count; k++) { const t = sorted[k % sorted.length]; ions.push({ t, pos: t.pos.clone(), time: 0, dmg: s.dmg, radius: s.radius, delay: k * .12 }); }
      return true;
    }
    case 'tesla': {
      const near = [];
      for (const t of TG) { if (!alive(t)) continue; const d = t.pos.distanceTo(o); if (d < s.radius + t.r) near.push([d, t]); }
      if (!near.length) return false;
      near.sort((a, b) => a[0] - b[0]);
      const from = new V3(o.x, o.y + .9, o.z + .3);
      for (let k = 0; k < Math.min(s.count, near.length); k++) {
        const t = near[k][1]; bolt(from, t.pos, [1.2, 2.4, 4], .3, .22, 9, .08); bolt(from, t.pos, [3.6, 3.9, 4.4], .09, .14, 9, .06);
        hitTarget(t, s.dmg, t.pos); burst(t.pos, 7, [.6, 1.4, 2.2], 14, .3, .5); ringFx(t.pos, 2.4, 0x6bc7ff, .22, .4, 2.4); flash(t.pos, 1.6, COL.tesla, .12);
      }
      for (let k = 0; k < 12; k++) { tmp.randomDirection().multiplyScalar(rand(4, 11)); emit(from.x, from.y, from.z, tmp.x, tmp.y, tmp.z, .2, .55, 0, 1.4, 2.8, 4.2, 4); }
      SND.play('zap'); return true;
    }
    case 'cluster': {
      if (!TG.length) return false;
      const t = densestTarget(); if (!t) return false;
      const d = t.pos.distanceTo(o), T = Math.min(1.5, d / 95 + .05); tmp.subVectors(t.pos, o).divideScalar(T); tmp.y += 11 * T;
      shot({ pool: 'orb', kind: 'cluster', noHit: true, orient: false, pos: new V3(o.x, o.y + .4, o.z - 2), vel: tmp.clone(), dmg: s.dmg, r: .9, det: T, life: 3, col: COL.cluster, scale: 1.9, n: s.count, rad: s.radius });
      emit(o.x, o.y + .4, o.z - 2, 0, 0, -10, .12, 3.4, .5, 3.4, 1.4, .5, 0); SND.play('missile'); return true;
    }
    case 'laser': {
      if (!TG.length) return false;
      for (let k = 0; k < s.count; k++) lasers.push({ t: 0, dur: s.dur, dps: s.dps, tgt: null, off: (k - (s.count - 1) / 2) * 1.7, fl: rand(0, 6) });
      SND.play('rail'); return true;
    }
    case 'firewall': {
      if (!TG.length && !eShots.length) return false;
      const m = WALLFREE.pop(); if (!m) return false;
      const z = o.z - 5; m.scale.set(s.width, 6, 1); m.position.set(o.x, o.y, z);
      walls.push({ m, x: o.x, y: o.y, z, w: s.width, h: 6, t: 0, dur: s.dur, dmg: s.dmg, hit: new Set() });
      ringFx(tmp.set(o.x, o.y, z), 4, 0xff8c2e, .3, 1, 2); SND.play('shock'); return true;
    }
    case 'packets': {
      if (!TG.length) return false;
      for (let k = 0; k < s.count; k++) { const a = k / s.count * TAU + G.time; shot({ pool: 'dart', kind: 'dart', pos: new V3(o.x, o.y, o.z - 6), vel: new V3(Math.cos(a) * 60, Math.sin(a) * 42, -25), dmg: s.dmg, r: .6, life: 2.6, col: COL.packet, tgt: null, delay: .13 + k * .006 }); }
      ringFx(tmp.set(o.x, o.y, o.z - 6), 3, 0x59ffd0, .25, .6, 1.4); SND.play('missile'); return true;
    }
    case 'solder': {
      if (!TG.length) return false;
      for (let k = 0; k < s.count; k++) {
        const t = k % 3 !== 2 ? TG[(Math.random() * TG.length) | 0] : null, ok = t && alive(t) && t.pos.z < -15;
        const tx = ok ? t.pos.x + rand(-1.5, 1.5) : clamp(P.pos.x + rand(-20, 20), -BX - 4, BX + 4), tz = ok ? t.pos.z : rand(-130, -40), ty = ok ? t.pos.y : rand(BY0, BY1 - 3);
        const h = 40 + k * 2.5, vz = ok && t.e ? t.e.spd * .9 : 0;
        shot({ pool: 'drop', kind: 'drop', noHit: true, pos: new V3(tx, ty + h, tz - vz * h / 95), vel: new V3(0, -95, vz), dmg: s.dmg, radius: s.radius, ty, life: 3, col: COL.solder });
      }
      SND.play('scatter'); return true;
    }
    case 'helix': {
      if (!TG.length) return false;
      for (const ph of [0, Math.PI]) shot({ pool: 'orb', kind: 'helix', orient: false, pos: new V3(o.x, o.y, o.z - 2), vel: new V3(), ax: o.x, ay: o.y, az: o.z - 2, ph, R: s.radius, dmg: s.dmg, r: .7, pierce: s.pierce, life: 2.2, col: COL.helix, scale: .95 });
      emit(o.x, o.y, o.z - 2.4, 0, 0, -8, .1, 2.6, .4, 1.8, 3.4, .5, 0); SND.play('lance'); return true;
    }
    case 'sonar': {
      if (!TG.length) return false;
      pings.push({ x: o.x, y: o.y, z: o.z - 2, r: 0, max: s.range, mark: s.mark, amp: s.amp, dmg: s.dmg, hit: new Set() });
      ringFx(tmp.set(o.x, o.y, o.z - 4), 5, 0x5cf2ff, .3, .6, 1.4); SND.play('ring'); return true;
    }
    case 'ricochet': {
      if (!TG.length) return false;
      for (let k = 0; k < s.count; k++) { const t = nearestTarget(o) && k ? TG[(Math.random() * TG.length) | 0] : nearestTarget(o); if (!alive(t)) continue;
        tmp.subVectors(t.pos, o).normalize().multiplyScalar(270); shot({ pool: 'dart', kind: 'bounce', pos: new V3(o.x + (k - (s.count - 1) / 2) * 1.2, o.y + .3, o.z - 2), vel: tmp.clone(), dmg: s.dmg, r: .7, life: 1.6, col: COL.ricochet, bounces: s.bounces, scale: 1.35 }); }
      SND.play('graze'); return true;
    }
    case 'ghost': {
      if (!TG.length) return false;
      if (!GHOSTS.length) buildGhosts();
      let made = 0;
      for (let k = 0; k < s.count && ghosts.length < GHOSTS.length; k++) {
        const used = new Set(ghosts.map(g => g.slot)), slot = GHOSTS.findIndex((_, i) => !used.has(i)); if (slot < 0) break;
        const side = ghosts.some(g => g.side === -1) ? 1 : -1, lane = Math.floor(ghosts.length / 2);
        const m = GHOSTS[slot]; m.position.set(P.pos.x, P.pos.y, P.pos.z); m.visible = true;
        ghosts.push({ m, slot, side, lane, t: 0, dur: s.dur, rate: s.rate, dmg: s.dmg, fireT: .2 + k * .1 }); made++;
        burst(P.pos, 16, [.5, 2.4, 1.9], 14, .4, .6);
      }
      if (made) SND.play('restore', .5); return made > 0;
    }
    case 'scanline': {
      if (!TG.length && !eShots.length) return false;
      scans.push({ t: 0, dur: s.dur, dps: s.dps }); SND.play('rail'); return true;
    }
    case 'ripper': {
      if (!TG.length) return false;
      for (let k = 0; k < s.count; k++) shot({ pool: 'disc', kind: 'ripper', noHit: true, orient: false, pos: new V3(o.x, o.y, o.z - 2), vel: new V3((k - (s.count - 1) / 2) * 22, 6, -120), dmg: s.dmg, r: 1.2, life: 6, col: COL.ripper, scale: 1.1, tgt: null, last: null, grind: s.grind, hops: s.hops, g: 0, tick: 0 });
      SND.play('missile'); return true;
    }
    case 'fireworks': {
      if (!TG.length) return false;
      const front = TG.filter(t => t.pos.z < -15); if (!front.length) return false;
      for (let k = 0; k < s.count; k++) {
        const t = front[(Math.random() * front.length) | 0], d = t.pos.distanceTo(o), T = Math.min(1.3, d / 90 + .3);
        tmp.subVectors(t.pos, o).divideScalar(T); tmp.y += 11 * T;
        shot({ pool: 'orb', kind: 'firework', noHit: true, orient: false, pos: new V3(o.x + rand(-1, 1), o.y + .5, o.z - 2), vel: tmp.clone(), det: T, dmg: s.dmg, radius: s.radius, life: 3, col: COL.fw[k % 4], hue: k % 4, scale: .85, delay: k * .07 });
      }
      SND.play('missile'); return true;
    }
    case 'cutpaste': {
      const cand = TG.filter(t => t.e && alive(t) && t.pos.z < -14 && t.pos.z > -260);
      if (!cand.length) { if (boss && boss.hp > 0 && TG.length) { cuts.push({ a: null, b: TG[0], t: 0, dmg: s.dmg, radius: s.radius, k: 0 }); SND.play('select'); return true; } return false; }
      cand.sort((a, b) => b.e.hp - a.e.hp);
      for (let k = 0; k < Math.min(s.count, cand.length); k++) {
        const a = cand[k]; let b = null, bd = 1e9; for (const t of TG) { if (t === a || !alive(t) || t.pos.z > -10) continue; const d = t.pos.distanceToSquared(a.pos); if (d < bd) { bd = d; b = t; } }
        cuts.push({ a, b: b || a, t: 0, dmg: s.dmg, radius: s.radius, k });
      }
      SND.play('select'); return true;
    }
    case 'forkbomb': {
      if (!TG.length) return false;
      const t = densestTarget(); if (!t) return false;
      const d = t.pos.distanceTo(o), T = Math.min(1.1, d / 120 + .05); tmp.subVectors(t.pos, o).divideScalar(T);
      shot({ pool: 'orb', kind: 'fork', noHit: true, orient: false, pos: new V3(o.x, o.y + .3, o.z - 2), vel: tmp.clone(), det: T * .85, gen: s.gens, dmg: s.dmg, radius: s.radius, life: 4, col: COL.fork, scale: 1.45 });
      SND.play('missile'); return true;
    }
    case 'cryo': {
      const hitL = [], cone = dz => 3 + dz * .42;
      for (const t of TG) { if (!alive(t)) continue; const dz = o.z - t.pos.z; if (dz < 0 || dz > s.range) continue; if (Math.hypot(t.pos.x - o.x, t.pos.y - o.y) < cone(dz) + t.r) hitL.push(t); }
      if (!hitL.length) return false;
      for (const t of hitL) { hitTarget(t, s.dmg, t.pos); if (t.e) t.e.slowT = G.time + s.slow; burst(t.pos, 7, [1.2, 2.2, 2.7], 10, .45, .6); }
      for (const e of eShots) { if (e.cold) continue; const dz = o.z - e.pos.z; if (dz > 0 && dz < s.range && Math.hypot(e.pos.x - o.x, e.pos.y - o.y) < cone(dz)) { e.cold = true; e.vel.multiplyScalar(.5); } }
      const sp0 = s.range * 2.4;
      for (let k = 0; k < 60; k++) { const sp = rand(.45, 1) * sp0; tmp.set(rand(-.4, .4), rand(-.4, .4), -1).normalize().multiplyScalar(sp); emit(o.x, o.y, o.z - 6, tmp.x, tmp.y, tmp.z, rand(.3, .5), rand(.2, .4), rand(1, 1.8), .5, .95, 1.25, 2.2, 0, 0); }
      for (let k = 0; k < 16; k++) { tmp.set(rand(-.25, .25), rand(-.25, .25), -1).normalize().multiplyScalar(rand(.6, 1) * sp0); emit(o.x, o.y, o.z - 6, tmp.x, tmp.y, tmp.z, rand(.4, .6), .22, .22, 2.6, 3, 3.2, 1.6, 6, 0); }
      ringFx(tmp.set(o.x, o.y, o.z - 4), 3.4, 0x9fe8ff, .25, .6, 2.2); flash(tmp, 1.6, COL.cryo, .1); SND.play('shock'); return true;
    }
  }
  return false;
}

// ---------- state for the newer secondaries
const pings = [], scans = [], cuts = [], ghosts = [], GHOSTS = [];
function nextFree(pos, used, maxD) { let best = null, bd = maxD * maxD; for (const t of TG) { if (used.has(t) || !alive(t)) continue; const d = t.pos.distanceToSquared(pos); if (d < bd) { bd = d; best = t; } } return best; }
function reflect(p, from) {
  const n = nextFree(from.pos, new Set([from]), 45); if (!n) return;
  tmp.subVectors(n.pos, p.pos).normalize().multiplyScalar(250);
  shot({ pool: 'bolt', pos: p.pos.clone(), vel: tmp.clone(), dmg: p.dmg * .6, r: .5, life: 1, col: COL.ray, hitSet: new Set([from]) });
  ringFx(p.pos, 1.4, 0xffe28a, .14, .3, 1.4);
}
function updPings(dt) {
  for (const g of pings) {
    g.r += 150 * dt; const z = g.z - g.r, R = 9 + g.r * .22, k = Math.min(1, (g.max - g.r) / 20);
    if (g.r > 18) for (let i = 0; i < 28; i++) { const a0 = i / 28 * TAU, a1 = (i + 1) / 28 * TAU; beam(tmp.set(g.x + Math.cos(a0) * R, g.y + Math.sin(a0) * R * .7, z), tmp2.set(g.x + Math.cos(a1) * R, g.y + Math.sin(a1) * R * .7, z), .14, [.4 * k, 2.2 * k, 2.6 * k], .03); }
    for (const t of TG) {
      if (g.hit.has(t) || !alive(t) || Math.abs(t.pos.z - z) > 6 + t.r || Math.hypot(t.pos.x - g.x, (t.pos.y - g.y) / .7) > R + t.r) continue;
      g.hit.add(t); hitTarget(t, g.dmg, t.pos); ringFx(t.pos, t.r * 1.6 + 1, 0x5cf2ff, .3, .5, 1.6);
      if (t.e) { t.e.markT = G.time + g.mark; t.e.markA = g.amp; } else { G.bossMarkT = G.time + g.mark; G.bossMarkA = g.amp; }
    }
    if (g.r > g.max) g.dead = true;
  }
  compact(pings, g => !g.dead);
  if (G.frameN % 3 === 0) for (const e of enemies) if (e.markT > G.time && !e.dead && e.pos.z < -8) emit(e.pos.x, e.pos.y + e.r + .8, e.pos.z, 0, 1.5, 0, .3, .55, .1, .4, 2.6, 3, 0);
}
// Ghost Process: holographic copies of the jet, built once from the real ship's geometry.
const ghostMats = [];
function buildGhosts() {
  PL.ship.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(PL.ship.matrixWorld).invert(), parts = [];
  PL.ship.traverse(o => { if (!o.isMesh || o.isInstancedMesh || !o.geometry || !o.material || o.material.isShaderMaterial || o.material.side === THREE.BackSide || !o.visible) return; parts.push(o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld))); });
  for (let i = 0; i < 4; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x2fae94, transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false }); ghostMats.push(mat);
    const g = new THREE.Group(); for (const geo of parts) g.add(new THREE.Mesh(geo, mat)); g.scale.setScalar(.85); g.visible = false; scene.add(g); GHOSTS.push(g);
  }
}
function updGhosts(dt) {
  for (const g of ghosts) {
    g.t += dt; const m = g.m, mat = ghostMats[g.slot];
    const tx = clamp(P.pos.x + g.side * (5.5 + g.lane * 3.5), -BX - 2, BX + 2), ty = P.pos.y + 1 + g.lane * 1.3;
    m.position.x += (tx - m.position.x) * (1 - Math.exp(-7 * dt)); m.position.y += (ty - m.position.y) * (1 - Math.exp(-7 * dt)); m.position.z = P.pos.z - 3.5 - g.lane * 2;
    m.rotation.copy(PL.ship.rotation);
    const fade = Math.min(1, g.t * 4, (g.dur - g.t) * 3); mat.opacity = Math.max(0, .16 * fade * (.85 + Math.random() * .3));
    g.fireT -= dt;
    if (g.fireT <= 0 && TG.length) { g.fireT += 1 / g.rate; const t = nearestTarget(m.position, 34); const v = t ? tmp.subVectors(t.pos, m.position).normalize().multiplyScalar(240) : tmp.set(0, 0, -240);
      shot({ pool: 'bolt', pos: new V3(m.position.x, m.position.y, m.position.z - 2), vel: v.clone(), dmg: g.dmg, r: .5, life: 1.6, col: COL.ghost }); }
    if (g.t >= g.dur) { g.dead = true; m.visible = false; burst(m.position, 14, [.4, 2, 1.6], 12, .35, .5); }
  }
  compact(ghosts, g => !g.dead);
}
// Refresh Scanline: a horizontal sheet that sweeps top to bottom through the lane.
const SCAN_Z = [-28, -52, -82, -120, -168, -225];
function updScans(dt) {
  for (const sc of scans) {
    sc.t += dt; const u = Math.min(1, sc.t / sc.dur), y = BY1 + 3 - u * (BY1 + 3 - (BY0 - 2)), x0 = -BX - 6, x1 = BX + 6;
    for (const z of SCAN_Z) { beam(tmp.set(x0, y, z), tmp2.set(x1, y, z), .16, [3, .8, 2.9], .03); beam(tmp.set(x0, y, z), tmp2.set(x1, y, z), .7, [.35, .08, .34], .03); }
    for (const x of [x0, x1]) beam(tmp.set(x, y, SCAN_Z[0]), tmp2.set(x, y, SCAN_Z[SCAN_Z.length - 1]), .2, [3, .8, 2.9], .03);
    for (const t of TG) if (alive(t) && t.pos.z < -8 && t.pos.z > -235 && Math.abs(t.pos.y - y) < 1.6 + t.r) hitTarget(t, sc.dps * dt, t.pos);
    for (const b of eShots) if (b.life > 0 && b.pos.z < -6 && Math.abs(b.pos.y - y) < .9) { b.life = 0; emit(b.pos.x, b.pos.y, b.pos.z, 0, 0, 0, .25, .8, 0, 3, .8, 2.8, 0); }
    if (G.frameN % 2 === 0) emit(rand(x0, x1), y, rand(-200, -20), 0, rand(-3, 3), 0, .3, .6, .1, 2.6, .7, 2.5, 0);
    if (u >= 1) sc.dead = true;
  }
  compact(scans, s => !s.dead);
}
// Cut & Paste: marching-ants selection around a victim, then it is pasted into another enemy.
function antsBox(c, r, phase, col) { const s = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let i = 0; i < 4; i++) { const [ax, ay] = s[i], [bx, by] = s[(i + 1) % 4]; for (let d = 0; d < 3; d++) { const f0 = (d / 3 + phase) % 1, f1 = Math.min(1, f0 + .18); beam(tmp.set(c.x + r * (ax + (bx - ax) * f0), c.y + r * (ay + (by - ay) * f0), c.z), tmp2.set(c.x + r * (ax + (bx - ax) * f1), c.y + r * (ay + (by - ay) * f1), c.z), .1, col, .03); } } }
function updCuts(dt) {
  for (const c of cuts) {
    c.t += dt; const A = c.a && alive(c.a) ? c.a : null, B = alive(c.b) ? c.b : A;
    if (!B && !A) { c.dead = true; continue; }
    if (c.t < .34) { if (A) antsBox(A.pos, A.r + 1.3, G.time * 1.6, [1, 1.8, 3.6]); if (B && B !== A) antsBox(B.pos, B.r + 1.3, -G.time * 1.6, [.5, .9, 1.8]); }
    else if (!c.done) {
      c.done = true; const to = (B || A).pos.clone();
      if (A) { for (let i = 0; i < 20; i++) emit(A.pos.x + rand(-1, 1) * A.r, A.pos.y + rand(-1, 1) * A.r, A.pos.z, rand(-6, 6), rand(-6, 6), rand(-4, 4), rand(.3, .5), .6, .2, 1, 1.8, 3.6, 2); beam(A.pos, to, .1, [1, 1.8, 3.6], .2); hitTarget(A, c.dmg, A.pos); }
      if (B && B !== A && alive(B)) hitTarget(B, c.dmg, B.pos);
      explode(to, c.radius, c.dmg * .5, 0x7ab8ff, c.k === 0); c.at = to; G.hitstop = Math.max(G.hitstop, .03);
      if (c.k === 0) quip(to, 'Ctrl+V', 'g');
    } else { const k = (c.t - .34) / .3; if (c.at) antsBox(c.at, 1.5 + k * 6, 0, [1.4 * (1 - k), 2.2 * (1 - k), 4 * (1 - k)]); if (k >= 1) c.dead = true; }
  }
  compact(cuts, c => !c.dead);
}
function densestTarget() {
  let best = null, bn = -1; const n = Math.min(TG.length, 24);
  for (let i = 0; i < n; i++) { const t = TG[(Math.random() * TG.length) | 0]; if (!alive(t) || t.pos.z > -12) continue; let c = 0; for (const u of TG) if (u.pos.distanceToSquared(t.pos) < 110) c++; if (c > bn) { bn = c; best = t; } }
  return best || nearestTarget(P.pos);
}
function laserTarget(L) {
  let best = null, bd = 1e18;
  for (const t of TG) { if (!alive(t) || t.pos.z > P.pos.z - 4 || t.pos.z < -200) continue; let taken = false; for (const o of lasers) if (o !== L && o.tgt === t) { taken = true; break; } const d = (t.pos.x - P.pos.x) ** 2 * 2 + (t.pos.y - P.pos.y) ** 2 * 2 + (t.pos.z - P.pos.z) ** 2 * .15 + (taken ? 4000 : 0); if (d < bd) { bd = d; best = t; } }
  return best;
}
function updLasers(dt) {
  for (const L of lasers) {
    L.t += dt;
    if (!alive(L.tgt) || L.tgt.pos.z > P.pos.z - 2) L.tgt = laserTarget(L);
    const a = tmp2.set(P.pos.x + L.off, P.pos.y + .05, P.pos.z - 2.4);
    if (L.tgt) {
      const b = L.tgt.pos, f = 1 + Math.sin(G.time * 70 + L.fl) * .18, ramp = Math.min(1, L.t * 8) * Math.min(1, (L.dur - L.t) * 6);
      beam(a, b, .2 * f * ramp, [4.2, 3.8, 4], .03); beam(a, b, .66 * f * ramp, [3.4, .45, 1.6], .03); beam(a, b, 1.8 * ramp, [.85, .07, .34], .03);
      if (L.tgt.boss) hurtBoss(L.dps * dt * ST.dmg); else hurtEnemyRaw(L.tgt.e, L.dps * dt * ST.dmg);
      for (let k = 0; k < 2; k++) { tmp.randomDirection().multiplyScalar(rand(6, 20)); emit(b.x, b.y, b.z + 1, tmp.x, tmp.y + 5, tmp.z, rand(.2, .4), .45, 0, 3.6, 1.1, 2, 2.5, 14, .4); }
      emit(b.x, b.y, b.z + .8, 0, 0, 0, .05, 2.6 * f, 1, 3.4, .8, 1.8, 0);
      emit(a.x, a.y, a.z, 0, 0, 0, .05, .7 * f, .3, 2.4, .6, 1.4, 0);
    }
    if (L.t >= L.dur) L.done = true;
  }
  compact(lasers, L => !L.done);
}
const WALL_VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const WALL_FS = `uniform float uT; uniform float uA; varying vec2 vUv;
float hexd(vec2 p){ p.x*=1.1547; p.y+=mod(floor(p.x),2.)*.5; p=abs(fract(p)-.5); return abs(max(p.x*1.5+p.y,p.y*2.)-1.); }
void main(){ vec2 uv=vUv; float ex=pow(abs(uv.x-.5)*2.,8.), ey=pow(abs(uv.y-.5)*2.,8.);
 float g=smoothstep(.14,0.,hexd(vec2(uv.x*16.,uv.y*6.-uT*1.4)));
 float fl=.5+.5*sin(uv.x*37.+uT*9.)*sin(uv.y*11.-uT*7.);
 float scan=smoothstep(.06,0.,abs(fract(uv.y*1.5-uT*1.8)-.5));
 vec3 c=mix(vec3(1.5,.3,.04),vec3(3.4,1.7,.45),fl)*(.3+g*1.3)+vec3(3.4,2.5,1.2)*(ex+ey)*1.3+vec3(2.4,1.2,.3)*scan*.6;
 float a=uA*clamp(.07+g*.38+(ex+ey)*.8+fl*.05+scan*.18,0.,1.);
 gl_FragColor=vec4(c*a*.6,a); }`;
const wallGeo = new THREE.PlaneGeometry(1, 1), WALLFREE = [];
for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(wallGeo, new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uA: { value: 0 } }, vertexShader: WALL_VS, fragmentShader: WALL_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false })); m.position.y = -500; m.frustumCulled = false; scene.add(m); WALLFREE.push(m); }
function updWalls(dt) {
  for (const W of walls) {
    W.t += dt; W.z -= 62 * dt; const u = W.t / W.dur, a = Math.min(1, W.t * 2.2) * Math.min(1, (1 - u) * 4);
    W.m.position.set(W.x, W.y, W.z); W.m.material.uniforms.uT.value = G.time % 100; W.m.material.uniforms.uA.value = a;
    const hw = W.w / 2, hh = W.h / 2;
    for (const e of eShots) if (e.life > 0 && Math.abs(e.pos.z - W.z) < 2.6 && Math.abs(e.pos.x - W.x) < hw && Math.abs(e.pos.y - W.y) < hh + .5) { e.life = 0; emit(e.pos.x, e.pos.y, e.pos.z, rand(-3, 3), rand(2, 8), 0, .3, .9, 0, 3.4, 1.4, .3, 2, -6); }
    for (const t of TG) { if (W.hit.has(t) || !alive(t)) continue; if (Math.abs(t.pos.z - W.z) < 3 + t.r && Math.abs(t.pos.x - W.x) < hw + t.r && Math.abs(t.pos.y - W.y) < hh + t.r) { W.hit.add(t); hitTarget(t, W.dmg, t.pos); burst(t.pos, 9, [1.7, .7, .15], 14, .4, .6); } }
    for (let k = 0; k < 2; k++) emit(W.x + rand(-hw, hw), W.y + hh * rand(.3, 1), W.z, rand(-1, 1), rand(3, 9), 0, rand(.3, .6), .7, 0, 3.4, 1.3, .3, 1, -4, 0);
    if (u >= 1) { W.m.position.y = -500; W.m.material.uniforms.uA.value = 0; W.done = true; WALLFREE.push(W.m); }
  }
  compact(walls, W => !W.done);
}
const novaGeo = new THREE.TorusGeometry(1, .22, 10, 64), bladeP = new V3(), bladeDraw = [];
function updBlades(dt) {
  bladeDraw.length = 0; const l = P.sec[1]; if (!l) return; const s = secStat(1);
  P.bladeA += dt * s.speed;
  for (let k = 0; k < s.count; k++) {
    const a = P.bladeA + k * TAU / s.count, p = bladeP.set(P.pos.x + Math.cos(a) * s.radius, P.pos.y + Math.sin(a) * s.radius * .35, P.pos.z + Math.sin(a) * s.radius * .9);
    bladeDraw.push({ pos: p.clone(), rx: 0, ry: -a * 3, rz: 0, scale: l >= 7 ? 1.3 : .9 });
    for (let g = 1; g <= 3; g++) { const b = a - g * .13 * Math.sign(s.speed); bladeDraw.push({ pos: new V3(P.pos.x + Math.cos(b) * s.radius, P.pos.y + Math.sin(b) * s.radius * .35, P.pos.z + Math.sin(b) * s.radius * .9), rx: 0, ry: -b * 3, rz: 0, scale: (l >= 7 ? 1.3 : .9) * (1 - g * .06), g: .75 - g * .2 }); }
    for (const t of TG) { if (!t.e || t.e.bladeT > G.time) continue; if (t.pos.distanceTo(p) < 1.6 + t.r) { t.e.bladeT = G.time + .25; hitTarget(t, s.dmg, t.pos); burst(p, 5, [.6, 1.4, 1.6], 10, .25, .4); } }
    for (const e of eShots) if (e.life > 0 && e.pos.distanceTo(p) < 1.5) { e.life = 0; burst(e.pos, 4, [1.6, .4, .8], 8, .2, .4); }
  }
}
function updDrones(dt) {
  const l = P.sec[4], n = l ? Math.min(6, secStat(4).count) : 0;
  droneMeshes.forEach((d, i) => {
    d.visible = i < n && G.state !== 'title'; if (!d.visible) return;
    const o = DRONE_OFF[i]; tmp.set(P.pos.x + o[0], P.pos.y + o[1] + Math.sin(G.time * 3 + i) * .3, P.pos.z + o[2]);
    d.position.lerp(tmp, 1 - Math.exp(-dt * 8)); d.rotation.z = Math.sin(G.time * 2 + i) * .3;
    if (Math.random() < .6) emit(d.position.x, d.position.y, d.position.z + .8, rand(-.5, .5), rand(-.5, .5), rand(10, 16), .14, .3, 0, .25, .7, 1.6, 1, 0, .2);
    const s = secStat(4); P.droneT[i] -= dt;
    if (P.droneT[i] <= 0 && TG.length) {
      const t = nearestTarget(d.position, 30); if (!t) return; P.droneT[i] = 1 / s.rate;
      tmp.subVectors(t.pos, d.position).normalize().multiplyScalar(220);
      shot({ pool: 'bolt', pos: d.position.clone(), vel: tmp.clone(), dmg: s.dmg, r: .5, life: 1.6, col: COL.drone, scale: .8 }); emit(d.position.x, d.position.y, d.position.z - .8, 0, 0, -6, .06, .7, .2, .5, .9, 1.7, 0);
    }
  });
}
function updWells(dt) {
  for (const w of wells) {
    w.t += dt; w.disk.rotation.z += dt * 4; emit(w.pos.x, w.pos.y, w.pos.z, 0, 0, 0, .06, 4.2, 2.5, .9, .6, 2.6, 0); const k = Math.min(1, w.t * 3) * (w.t > w.dur - .3 ? Math.max(0, (w.dur - w.t) / .3) : 1); w.g.scale.setScalar(k + .01);
    for (const e of enemies) { if (e.dead) continue; const d = e.pos.distanceTo(w.pos); if (d < w.radius) { tmp.subVectors(w.pos, e.pos).normalize().multiplyScalar(Math.min(d, 22 * dt)); e.pos.add(tmp); if (e.beh !== 'swoop') { e.ox += tmp.x; e.oy += tmp.y; } hurtEnemyRaw(e, w.dps * dt * ST.dmg); } }
    if (boss && boss.enter <= 0) for (const h of boss.hits) if (h.pos.distanceTo(w.pos) < w.radius + h.r) { hurtBoss(w.dps * dt * ST.dmg * .5); break; }
    for (const e of eShots) { const d = e.pos.distanceTo(w.pos); if (d < w.radius) { tmp.subVectors(w.pos, e.pos).normalize().multiplyScalar(30 * dt); e.pos.add(tmp); if (d < 2) e.life = 0; } }
    if (Math.random() < .8) { tmp.randomDirection().multiplyScalar(w.radius * .8); emit(w.pos.x + tmp.x, w.pos.y + tmp.y, w.pos.z + tmp.z, -tmp.x * 1.2, -tmp.y * 1.2, -tmp.z * 1.2, .6, .5, .1, 1, .7, 2.4, 0); }
    if (w.t >= w.dur) { scene.remove(w.g); disposeTree(w.g); w.done = true; }
  }
  compact(wells, w => !w.done);
}
function updSweeps(dt) {
  for (const s of sweeps) {
    s.t += dt; const u = s.t / s.dur, ang = s.dir * s.arc * (-1 + 2 * u);
    const a = tmp.set(P.pos.x, P.pos.y, P.pos.z - 2).clone(), b = new V3(a.x + Math.sin(ang) * 170, a.y, a.z - Math.cos(ang) * 170);
    beam(a, b, .62, [3.4, 1, 3], .03); beam(a, b, 1.9, [.85, .22, .85], .03); beam(a, b, .2, [4, 3.6, 4], .03);
    emit(a.x, a.y, a.z, 0, 0, 0, .05, 2.2, .8, 3.4, 1, 3, 0); if (Math.random() < .5) { const q = tmp3.copy(a).lerp(b, rand(.1, .9)); emit(q.x, q.y, q.z, rand(-3, 3), rand(-3, 3), 0, .25, .5, 0, 3, .8, 2.6, 2, 0, .3); }
    for (const t of TG) if (segSphere(a, b, t.pos, t.r + 1.4)) { if (t.boss) hurtBoss(s.dps * dt * ST.dmg); else hurtEnemyRaw(t.e, s.dps * dt * ST.dmg); if (Math.random() < .2) burst(t.pos, 3, [1.6, .5, 1.5], 10, .25, .4); }
    if (u >= 1) s.done = true;
  }
  compact(sweeps, s => !s.done);
}
function updNovas(dt) {
  for (const n of novas) {
    n.t += dt; n.z -= 75 * dt; const r = 1 + (n.maxR - 1) * Math.min(1, n.t / 1.1);
    n.m.position.set(n.x, n.y, n.z); n.m.scale.setScalar(r); n.m.material.opacity = Math.max(0, 1 - n.t / 1.6) * Math.min(1, .2 + (P.pos.z - n.z) / 30);
    if (n.t < 1.3) for (let k = 0; k < 5; k++) { const a = rand(0, TAU); emit(n.x + Math.cos(a) * r, n.y + Math.sin(a) * r, n.z, Math.cos(a) * 4, Math.sin(a) * 4, 0, .3, .6, 0, 2.2, 1.4, 3.6, 1, 0, .3); }
    for (const t of TG) { if (n.hit.has(t) || Math.abs(t.pos.z - n.z) > 3.5) continue; const dxy = Math.hypot(t.pos.x - n.x, t.pos.y - n.y); if (Math.abs(dxy - r) < 2 + t.r) { n.hit.add(t); hitTarget(t, n.dmg, t.pos); } }
    if (n.t > 1.6) { scene.remove(n.m); n.m.material.dispose(); n.done = true; }
  }
  compact(novas, n => !n.done);
}
function updIons(dt) {
  for (const s of ions) {
    s.time += dt; if (s.time < s.delay) continue;
    if (alive(s.t)) s.pos.copy(s.t.pos);
    const k = s.time - s.delay;
    if (k < .45) { beam(tmp.set(s.pos.x, 60, s.pos.z), s.pos, .1 + k * .2, [.4, 2, 2.4], .03); if (Math.random() < .5) ringFx(s.pos, 3, 0x5ff0ff, .15, 2.5); }
    else { beam(tmp.set(s.pos.x, 70, s.pos.z), s.pos, 1.6, [3, 3.6, 4], .25); beam(tmp.set(s.pos.x, 70, s.pos.z), s.pos, 3.4, [.4, 1.4, 2], .3); beam(tmp.set(s.pos.x, 70, s.pos.z), s.pos, 6, [.08, .3, .45], .4); for (let k = 0; k < 18; k++) emit(s.pos.x + rand(-1, 1), s.pos.y + rand(0, 20), s.pos.z + rand(-1, 1), rand(-2, 2), rand(8, 20), rand(-2, 2), rand(.4, .7), .7, 0, 1, 3, 3.4, 1, 0, .3); explode(s.pos, s.radius, s.dmg, 0x5ff0ff); G.shake += .15; s.done = true; }
  }
  compact(ions, s => !s.done);
}

/* ============================================================ player shots */
const KIND = {
  bounce(p) { if (Math.random() < .6 && p.pos.z < -6) emit(p.pos.x, p.pos.y, p.pos.z, 0, 0, 0, .14, .5, 0, 2.6, 2.2, .4, 0); },
  ripper(p, dt) {
    p.rz = (p.rz || 0) + dt * 34;
    if (!alive(p.tgt)) {
      p.tgt = nearestTarget(p.pos, 60); if (p.tgt === p.last) { const o = TG[(Math.random() * TG.length) | 0]; if (o !== p.last && alive(o)) p.tgt = o; }
      p.g = 0; if (!p.tgt) { p.vel.z -= 120 * dt; return; }
    }
    p.life = Math.max(p.life, .4); const t = p.tgt;
    if (p.pos.distanceTo(t.pos) > t.r + 1.2) { tmp.subVectors(t.pos, p.pos).normalize().multiplyScalar(175); p.vel.lerp(tmp, 1 - Math.exp(-10 * dt)); return; }
    p.vel.set(0, 0, 0); p.pos.set(t.pos.x, t.pos.y + t.r * .5, t.pos.z + t.r * .6); p.g += dt; p.tick -= dt;
    if (p.tick <= 0) { p.tick = .12; hitTarget(t, p.dmg, p.pos); }
    for (let k = 0; k < 2; k++) emit(p.pos.x, p.pos.y, p.pos.z, rand(-14, 14), rand(4, 16), rand(-4, 10), rand(.2, .4), .35, .1, 3.6, 1.6, .4, .5, 30, 0);
    if (p.g >= p.grind || !alive(t)) { p.last = t; p.tgt = null; if (--p.hops < 0) p.life = 0; else p.vel.set(rand(-20, 20), 10, -40); }
  },
  firework(p, dt) {
    if (p.delay > 0) { p.delay -= dt; p.vel.multiplyScalar(1); }
    p.vel.y -= 22 * dt; p.det -= dt; const c = p.col;
    emit(p.pos.x, p.pos.y, p.pos.z, rand(-1.5, 1.5), rand(-2, 1), rand(-1, 1), rand(.25, .45), .45, .05, c.r * .5, c.g * .5, c.b * .5, 1, 6, .3);
    if (p.det <= 0) {
      explode(p.pos, p.radius, p.dmg, [0xff86d0, 0x59ffd0, 0xffd23d, 0x6b8cff][p.hue], p.hue === 0);
      const k = nearK(p.pos.z);
      for (let i = 0; i < 34; i++) { tmp.randomDirection().multiplyScalar(rand(16, 24)); emit(p.pos.x, p.pos.y, p.pos.z, tmp.x, tmp.y, tmp.z, rand(.7, 1.1), .55, .1, c.r * .8 * k, c.g * .8 * k, c.b * .8 * k, 1.8, 14, .4); }
      for (let i = 0; i < 10; i++) { tmp.randomDirection().multiplyScalar(rand(6, 12)); emit(p.pos.x, p.pos.y, p.pos.z, tmp.x, tmp.y, tmp.z, rand(1.1, 1.5), .35, 0, 2.4 * k, 2.3 * k, 2 * k, 1, 9, .6); }
      p.life = 0;
    }
  },
  fork(p, dt) {
    p.det -= dt; if (Math.random() < .7) emit(p.pos.x, p.pos.y, p.pos.z, 0, 0, 0, .2, .55 * p.scale, 0, 2, 1, 3, 0);
    if (p.det > 0) return;
    explode(p.pos, p.radius * (p.gen > 1 ? .8 : 1), p.dmg, 0xc18bff, p.gen >= 3 || Math.random() < .2);
    if (p.gen > 1) { const a = rand(0, TAU); for (const side of [-1, 1]) shot({ pool: 'orb', kind: 'fork', noHit: true, orient: false, pos: p.pos.clone(), vel: new V3(p.vel.x * .35 + side * Math.cos(a) * 34, p.vel.y * .25 + side * Math.sin(a) * 22, p.vel.z * .5 - 12), det: .26, gen: p.gen - 1, dmg: p.dmg, radius: p.radius, life: 2, col: COL.fork, scale: Math.max(.7, p.scale * .82) }); }
    p.life = 0;
  },
  cluster(p, dt) {
    p.vel.y -= 22 * dt; p.rx = (p.rx || 0) + dt * 5; p.rz = (p.rz || 0) + dt * 3; p.det -= dt;
    emit(p.pos.x, p.pos.y, p.pos.z, rand(-2, 2), rand(-2, 2), rand(-2, 2), .35, .8, 1.6, 2.6, .9, .3, 1, 0, .3);
    if (p.det <= 0) {
      explode(p.pos, p.rad * 1.3, p.dmg, 0xff6a3d); flash(p.pos, p.rad * 1.2, COL.cluster, .18);
      for (let k = 0; k < p.n; k++) { tmp.randomDirection().multiplyScalar(rand(10, 22)); tmp.z -= 8; shot({ pool: 'orb', kind: 'flak', pos: p.pos.clone(), vel: tmp.clone(), dmg: p.dmg, r: .5, aoe: p.rad, det: rand(.2, .5), life: 2, col: COL.bomblet, orient: false, scale: .75, quiet: k % 3 !== 0 }); }
      p.life = 0;
    }
  },
  dart(p, dt) {
    p.delay -= dt;
    if (p.delay > 0) p.vel.multiplyScalar(Math.exp(-3.5 * dt));
    else {
      if (!alive(p.tgt)) { for (let k = 0; k < 4 && !alive(p.tgt); k++) { const t = TG[(Math.random() * TG.length) | 0]; if (t && t.pos.z < p.pos.z) p.tgt = t; } if (!alive(p.tgt)) p.tgt = nearestTarget(p.pos); }
      if (p.tgt) { tmp.subVectors(p.tgt.pos, p.pos).normalize().multiplyScalar(195); p.vel.lerp(tmp, 1 - Math.exp(-9 * dt)); } else p.vel.z -= 220 * dt;
    }
    if (Math.random() < .45 && p.pos.z < -8) emit(p.pos.x, p.pos.y, p.pos.z, 0, 0, 0, .16, .4, 0, .4, 2, 1.6, 0);
  },
  drop(p, dt) {
    if (Math.random() < .7) emit(p.pos.x, p.pos.y + .8, p.pos.z, rand(-1, 1), rand(4, 9), 0, .25, .55, 0, 3.4, 2, .4, 1, 0, 0);
    if (p.pos.y <= p.ty || p.pos.y < GROUND_Y + .5) {
      explode(p.pos, p.radius, p.dmg, 0xffb020, false); flash(p.pos, p.radius * .9, COL.solder, .14);
      for (let k = 0; k < 12; k++) { const a = rand(0, TAU), v = rand(6, 16); emit(p.pos.x, p.pos.y, p.pos.z, Math.cos(a) * v, rand(8, 18), Math.sin(a) * v, rand(.4, .7), .6, .2, 3.4, 2, .4, .6, 40, .4); }
      p.life = 0;
    }
  },
  helix(p, dt) {
    p.az -= 175 * dt; const a = p.ph + p.t * 16, R = p.R * Math.min(1, p.t * 6);
    tmp.set(p.ax + Math.cos(a) * R, p.ay + Math.sin(a) * R, p.az); p.vel.subVectors(tmp, p.pos).divideScalar(Math.max(dt, 1e-4));
    emit(p.pos.x, p.pos.y, p.pos.z, 0, 0, 0, .24, .75, .1, 1, 2.6, .35, 0);
  },
  missile(p, dt) {
    if (!alive(p.tgt)) p.tgt = nearestTarget(p.pos);
    if (p.tgt) { tmp.subVectors(p.tgt.pos, p.pos).normalize().multiplyScalar(p.speed); p.vel.lerp(tmp, 1 - Math.exp(-p.turn * dt)); } else p.vel.z -= 80 * dt;
    const clear = p.pos.z < P.pos.z - 7;   // no smoke right beside the ship
    if (clear || Math.random() < .3) emit(p.pos.x, p.pos.y, p.pos.z, rand(-1, 1), rand(-1, 1), rand(-1, 1), .35, clear ? .7 : .35, clear ? 1.4 : .5, 2.4, 1.1, .4, 1, 0, .35);
    if (clear && Math.random() < .6) emit(p.pos.x, p.pos.y, p.pos.z, rand(-1.5, 1.5), rand(-.5, 1.5), rand(-1.5, 1.5), rand(.6, .9), .9, 2.6, .22, .2, .22, 1.4, -1, .5);
  },
  mine(p, dt) {
    p.vel.multiplyScalar(Math.exp(-1.8 * dt)); if (p.pos.z < -30) p.pos.z += G.speed * .3 * dt; p.rz += dt * 3; p.rx = (p.rx || 0) + dt * 2; p.scale = 1 + Math.sin(p.t * 9) * .12;
    let boom = p.life < .05;
    if (p.t > .25) for (const t of TG) if (t.pos.distanceTo(p.pos) < 3.4 + t.r) { boom = true; break; }
    if (boom) { explode(p.pos, p.radius, p.dmg, 0xff9a2e); p.life = 0; }
  },
  flak(p, dt) { p.det -= dt; if (Math.random() < .3) emit(p.pos.x, p.pos.y, p.pos.z, 0, 0, 0, .18, .6, 0, 3, 2.2, .6, 0); if (p.det <= 0) { explode(p.pos, p.aoe, p.dmg, p.col === COL.bomblet ? 0xff6a3d : 0xffcf5a, !p.quiet); p.life = 0; } },
  disc(p, dt) {
    p.rz = (p.rz || 0) + dt * 22;
    if (p.out) { p.vel.z += 80 * dt; if (p.vel.z >= 0) p.out = false; }
    else { tmp.subVectors(P.pos, p.pos); const d = tmp.length(); tmp.normalize().multiplyScalar(120); p.vel.lerp(tmp, 1 - Math.exp(-6 * dt)); if (d < 2.2) p.life = 0; }
    if (Math.random() < .5) emit(p.pos.x, p.pos.y, p.pos.z, 0, 0, 0, .25, .8, 0, .5, 2, 1.8, 0);
  },
};
function updateShots(dt) {
  for (const p of pShots) {
    p.t += dt; p.life -= dt;
    if (p.pool === 'lance') { const a = p.t * 30; for (const sg of [1, -1]) emit(p.pos.x + Math.cos(a * sg) * .9 * p.scale, p.pos.y + Math.sin(a * sg) * .9 * p.scale, p.pos.z + 1.5, 0, 0, 0, .2, .6, 0, 2.6, .9, 3.4, 0); }
    else if (p.pool === 'orb' && !p.kind && Math.random() < .22) emit(p.pos.x, p.pos.y, p.pos.z, 0, 0, 0, .16, .55, 0, 3, 1.4, .35, 0);
    if (p.kind) KIND[p.kind](p, dt);
    else if (p.home) {
      p.ht -= dt; if (p.ht <= 0) { p.ht = .1; p.tgt = nearestTarget(p.pos, 14); }
      if (alive(p.tgt) && p.tgt.pos.z < p.pos.z) { tmp.subVectors(p.tgt.pos, p.pos).normalize().multiplyScalar(240); p.vel.lerp(tmp, Math.min(1, p.home * dt)); }
    }
    p.prev.copy(p.pos); p.pos.addScaledVector(p.vel, dt);
    if (p.life <= 0 || p.noHit) continue;
    for (const t of TG) {
      const dz = t.pos.z - p.pos.z; if (dz > t.r + p.r + 7 || dz < -(t.r + p.r + 7)) continue;
      if (!alive(t)) continue;
      if (p.hitMap) { const last = p.hitMap.get(t); if (last !== undefined && p.t - last < .22) continue; }
      else if (p.hitSet && p.hitSet.has(t)) continue;
      if (!segSphere(p.prev, p.pos, t.pos, t.r + p.r)) continue;
      hitTarget(t, p.dmg, p.pos); const c = p.col; burst(p.pos, 5, [c.r * .5, c.g * .5, c.b * .5], 14, .25, .45);
      if (p.prim && ST.ray && Math.random() < ST.ray) reflect(p, t);
      if (p.bounces !== undefined) {
        (p.hitSet ||= new Set()).add(t); const n = p.bounces-- > 0 ? nextFree(t.pos, p.hitSet, 46) : null;
        if (n) { p.vel.subVectors(n.pos, p.pos).normalize().multiplyScalar(270); p.life = Math.max(p.life, .9); ringFx(p.pos, 1.6, 0xffe14a, .16, .3, 1.6); emit(p.pos.x, p.pos.y, p.pos.z, 0, 0, 0, .1, 1.6, .4, 3.4, 2.8, .6, 0); }
        else p.life = 0;
        break;
      }
      if (p.blast) explode(p.pos, p.blast, p.dmg * .5, 0xd36bff);
      if (p.aoe) { explode(p.pos, p.aoe, p.dmg * .5, p.kind === 'flak' ? 0xffcf5a : 0xff7a3a); if (p.kind) { p.life = 0; break; } }
      if (p.hitMap) p.hitMap.set(t, p.t);
      else { p.pierce--; if (p.pierce < 0) { p.life = 0; break; } (p.hitSet ||= new Set()).add(t); }
    }
    if (p.pos.z < -430 || p.pos.z > 40 || Math.abs(p.pos.x) > 90 || p.pos.y < GROUND_Y - 1) p.life = 0;
  }
  compact(pShots, p => p.life > 0);
}

/* ============================================================ enemies */
const EDEF = {
  capacitor: { hp: 26, r: 1.7, spd: 34, beh: 'drift', xp: 1, sc: 100, col: 0x8f6bff, vars: ['a', 'b', 'c'] },
  resistor: { hp: 20, r: 1.8, spd: 40, beh: 'swoop', xp: 1, sc: 90, col: 0x6fb6ff },
  toroid: { hp: 56, r: 2.0, spd: 30, beh: 'hover', fire: 'aimed', rate: 1.7, xp: 2, sc: 180, col: 0xd9823f },
  transistor: { hp: 34, r: 1.7, spd: 32, beh: 'drift', fire: 'aimed', rate: 2.4, xp: 1, sc: 130, col: 0xff5a5a },
  chip: { hp: 44, r: 2.0, spd: 28, beh: 'spin', fire: 'ring', rate: 2.8, xp: 2, sc: 160, col: 0x39ff9e },
  led: { hp: 22, r: 1.5, spd: 30, beh: 'hover', fire: 'aimed3', rate: 2.2, xp: 1, sc: 120, col: 0xff2b4a, vars: ['r', 'g', 'b'] },
  fan: { hp: 30, r: 1.9, spd: 34, beh: 'kami', xp: 1, sc: 110, col: 0xff4fd8 },
  screw: { hp: 24, r: 1.5, spd: 38, beh: 'kami', xp: 1, sc: 100, col: 0xdfe4ea },
  crystal: { hp: 48, r: 1.8, spd: 30, beh: 'snake', fire: 'aimed', rate: 2.6, xp: 2, sc: 150, col: 0xe8edf2 },
  usb: { hp: 30, r: 1.8, spd: 44, beh: 'swoop', xp: 1, sc: 110, col: 0x2f8bff },
  cursor: { hp: 26, r: 1.7, spd: 40, beh: 'kami', xp: 1, sc: 110, col: 0xffffff },
  electron: { hp: 18, r: 1.4, spd: 42, beh: 'snake', xp: 1, sc: 90, col: 0x7fd8ff },
  goblin: { hp: 140, r: 3, spd: 30, beh: 'flee', xp: 1, sc: 500, col: 0xffd23d },
};
for (const d of NEW_DEFS) EDEF[d.id] = d;
const __EDEF_END = {
};
const PROTO = {}, FREE = {};
// Bake every static mesh of an enemy prototype into one mesh per material (animated parts stay separate).
function mergeProto(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), groups = new Map(), drop = [];
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.name || Array.isArray(o.material)) return;
    for (let p = o.parent; p && p !== root; p = p.parent) if (p.name) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.clearGroups && g.clearGroups(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const k = o.material.uuid + (o.castShadow ? 's' : '');
    if (!groups.has(k)) groups.set(k, { m: o.material, cast: o.castShadow, geos: [] });
    groups.get(k).geos.push(g); drop.push(o);
  });
  if (drop.length < 3) return root;
  for (const o of drop) o.parent.remove(o);
  for (const { m, cast, geos } of groups.values()) { const merged = geos.length > 1 ? mergeGeometries(geos, false) : geos[0]; if (!merged) continue; const mesh = new THREE.Mesh(merged, m); mesh.castShadow = cast; mesh.receiveShadow = true; root.add(mesh); }
  return root;
}
// Enemy readability: a warm fresnel rim on every enemy/boss surface, and enemies cut through distance haze.
const RIM = { uRimCol: { value: new THREE.Color(1.0, .42, .14) }, uRimK: { value: 1.3 } };
function rimify(root) {
  root.traverse(o => {
    if (!o.isMesh) return;
    for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!mat || !mat.isMeshStandardMaterial || mat.userData.rim) continue;
      mat.userData.rim = true; mat.fog = false;
      mat.onBeforeCompile = sh => {
        sh.uniforms.uRimCol = RIM.uRimCol; sh.uniforms.uRimK = RIM.uRimK;
        sh.fragmentShader = 'uniform vec3 uRimCol; uniform float uRimK;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n float rimF = 1. - clamp(dot(normalize(normal), normalize(vViewPosition)), 0., 1.);\n totalEmissiveRadiance += uRimCol * uRimK * pow(rimF, 2.6);');
      };
      mat.customProgramCacheKey = () => 'rim'; mat.needsUpdate = true;
    }
  });
  return root;
}
function getModel(key) {
  if (FREE[key] && FREE[key].length) return FREE[key].pop();
  if (!PROTO[key]) { const [t, v] = key.split(':'); PROTO[key] = rimify(t === 'electron' ? M.ENEMY[t](v) : mergeProto((M.ENEMY[t] || NEW_BUILD[t])(v))); }
  return PROTO[key].clone();
}
const haloGeo = new THREE.TorusGeometry(2.6, .14, 8, 48), haloMat = M.glowAdd(0xffd23d, 2.4, .9);
function setShadow(e, on) { if (e.sh === on) return; e.sh = on; e.model.traverse(o => { if (o.isMesh && !o.material.blending) o.castShadow = on; }); }
function freeModel(e) { scene.remove(e.model); if (e.halo) { e.model.remove(e.halo); e.halo = null; } (FREE[e.key] ||= []).push(e.model); }
function spawnEnemy(type, x, y, z, o = {}) {
  const d = EDEF[type], si = DL(), elite = !!o.elite;
  const key = type + (d.vars ? ':' + pick(d.vars) : '');
  const model = getModel(key); const base = (elite ? 1.7 : 1) * 1.3 * (mod('bighead') ? 1.6 : 1); model.scale.setScalar(base); model.rotation.set(0, 0, 0); model.position.set(x, y, z); scene.add(model);
  const hp = d.hp * Math.pow(1.45, Math.min(si, 7)) * Math.pow(1.2, Math.max(0, si - 7)) * (elite ? 8 : 1) * (1 + Math.min(1, G.stageT / LEN) * .35) * 1.92 * (G.loop ? 1 : ENEMY_HP_STAGE[G.si] ?? 1);
  const e = { type, d, key, model, base, pos: model.position, vel: new V3(), hp, max: hp, r: d.r * base, beh: o.beh || d.beh, t: 0, ph: o.ph ?? rand(0, TAU), fireT: rand(.6, 1.6) * (d.rate || 2), elite, hold: o.hold ?? rand(-72, -48), side: o.side || 1, ox: x, oy: y, oz: z, spd: (o.spd || d.spd) * (1 + Math.min(si, 10) * .04) * (mod('turbo') ? 1.15 : 1), sh: true, ang: o.ang || 0, cx: o.cx ?? x, cy: o.cy ?? y, hitT: 0, bladeT: 0, dead: false, gone: false, fire: d.fire || (elite ? 'aimed3' : null), rate: d.rate || 1.6, rot: model.getObjectByName('rot') };
  if (e.beh === 'swoop' || e.beh === 'weave') e.fireT = rand(.5, 1.1);
  e.goblin = type === 'goblin'; e.fireI = 0; e.burstQ = 0; e.las = null; e.tx = x; e.ty = y; e.dashT = .6; e.spawnT = 3;
  e.spins = []; model.traverse(o => { if (o.name === 'spin' || o.name === 'spinY') e.spins.push(o); });
  e.born = 0; if (z > -220) ringFx(model.position, e.r * 1.5, elite ? 0xff4a3a : 0xff9a4a, .32, .6, 1.6);
  if (d.tier && !G.seen.has(type)) { G.seen.add(type); setTimeout(() => toast(`NEW THREAT: ${d.name}`, true), 300); }
  setShadow(e, false);
  e.tg = { pos: e.pos, r: e.r, e };
  if (elite) { const h = new THREE.Mesh(haloGeo, haloMat); h.scale.setScalar(1 / base * 1.15); model.add(h); e.halo = h; }
  enemies.push(e); return e;
}
const SPIN = {
  capacitor: (m, e, dt) => { m.rotation.x += dt * 1.2; m.rotation.z += dt * .7; },
  resistor: (m, e, dt) => { m.rotation.x += dt * 4; },
  toroid: (m, e, dt) => { m.rotation.z += dt * 1.5; m.rotation.y = Math.sin(e.t) * .5; },
  transistor: (m, e) => { m.rotation.y = Math.sin(e.t * 2) * .6; },
  chip: (m, e, dt) => { m.rotation.z += dt * 2.5; },
  led: (m, e, dt) => { m.rotation.y += dt * 2; },
  fan: (m, e, dt) => { if (e.rot) e.rot.rotation.z += dt * 18; m.rotation.z += dt * .6; },
  screw: (m, e, dt) => { m.rotation.z += dt * 10; },
  crystal: (m, e, dt) => { m.rotation.y += dt * 1.6; },
  usb: (m, e) => { m.rotation.y = Math.atan2(-e.side * 1.2, 1) * .5; },
  cursor: (m, e) => { m.rotation.z = Math.sin(e.t * 3) * .3; },
  electron: (m, e, dt) => { m.children[2].rotation.z += dt * 4; m.children[3].rotation.x += dt * 4; },
  goblin: (m, e, dt) => { m.rotation.y += dt * 2.2; m.rotation.z = Math.sin(e.t * 5) * .25; if (Math.random() < .6) emit(e.pos.x + rand(-3, 3), e.pos.y + rand(-1.5, 1.5), e.pos.z, 0, rand(1, 4), 0, .6, .6, 0, 3, 2.4, .6, 1, -2, .2); if (Math.random() < .03) SND.play('goblin'); },
};
function updateEnemies(dt0) {
  for (const e of enemies) {
    if (e.dead) continue;
    const cold = e.slowT > G.time, dt = cold ? dt0 * .45 : dt0;
    if (cold && Math.random() < .25) emit(e.pos.x + rand(-1, 1) * e.r, e.pos.y + rand(-1, 1) * e.r, e.pos.z, 0, rand(-2, 1), 0, .5, .5, .2, 1.2, 2.2, 2.8, 1, 2, .5);
    if (e.burnT > G.time) { if (Math.random() < .4) emit(e.pos.x + rand(-.6, .6) * e.r, e.pos.y + rand(-.3, .6) * e.r, e.pos.z, rand(-1, 1), rand(3, 7), 0, rand(.25, .45), .9, .1, 3.2, 1.1, .2, 1, -6, .5); hurtEnemyRaw(e, e.burnD * dt0); if (e.dead) continue; }
    e.t += dt; const sp = e.spd, p = e.pos;
    switch (e.beh) {
      case 'drift': p.z += sp * dt; p.x = e.ox + Math.sin(e.t * 1.3 + e.ph) * 3; p.y = e.oy + Math.cos(e.t * 1.1 + e.ph) * 1.2; break;
      case 'snake': p.z += sp * dt; p.x = e.ox + Math.sin(e.t * 2 + e.ph) * 8; p.y = e.oy + Math.sin(e.t * 1.4 + e.ph) * 3; break;
      case 'swoop': { const u = e.t / 3.2; p.x = e.side * (34 - 68 * u); p.z = e.oz + 55 * e.t; p.y = e.oy + Math.sin(u * Math.PI) * 5; if (u > 1.25) e.gone = true; break; }
      case 'hover':
        if (p.z < e.hold && !e.leave) p.z += sp * 1.5 * dt;
        else { e.held = (e.held || 0) + dt; p.x = clamp(p.x + Math.sin(e.t * 1.2 + e.ph) * 9 * dt, -BX - 4, BX + 4); p.y = clamp(p.y + Math.cos(e.t * .9 + e.ph) * 5 * dt, BY0, BY1 + 2); if (e.held > (e.elite ? 14 : 7)) { e.leave = true; p.z += sp * 1.6 * dt; } }
        break;
      case 'kami':
        if (!e.lock && p.z < -78) { p.z += sp * dt; p.x = e.ox + Math.sin(e.t * 2 + e.ph) * 2; }
        else { if (!e.lock) { e.lock = true; e.vel.set(P.pos.x - p.x, P.pos.y - p.y, 4 - p.z).normalize().multiplyScalar(sp * 1.9); e.lockT = .55; } p.addScaledVector(e.vel, dt); }
        break;
      case 'spin': p.z += (p.z < -95 ? sp : sp * .4) * dt; p.x = e.ox + Math.sin(e.t * .8 + e.ph) * 5; break;
      case 'circle': { const a = e.ang + e.t * 1.7; p.x = e.cx + Math.cos(a) * 7; p.y = e.cy + Math.sin(a) * 4.5; p.z = e.oz + sp * e.t; break; }
      case 'zigzag': p.z += sp * dt; p.x = clamp(e.ox + Math.asin(Math.sin(e.t * 1.8 + e.ph)) * 7, -BX - 3, BX + 3); p.y = e.oy + Math.sin(e.t * 2.3) * 1.5; break;
      case 'weave': p.z += sp * 1.25 * dt; p.x = e.ox + Math.sin(e.t * 2.6 + e.ph) * 9; p.y = clamp(e.oy + Math.sin(e.t * 5.2 + e.ph) * 3, BY0, BY1); break;
      case 'orbit':
        if (p.z < e.hold && !e.leave) p.z += sp * 1.6 * dt;
        else { e.held = (e.held || 0) + dt; const a = e.t * 1.3 + e.ph, k = Math.min(1, dt * 2); p.x += (Math.cos(a) * 11 - p.x) * k; p.y += (8.5 + Math.sin(a) * 5 - p.y) * k; if (e.held > 9) { e.leave = true; p.z += sp * 1.8 * dt; } }
        break;
      case 'dash':
        if (p.z < e.hold && !e.leave) p.z += sp * 1.6 * dt;
        else { e.held = (e.held || 0) + dt; e.dashT -= dt; if (e.dashT <= 0) { e.dashT = rand(1, 1.5); e.tx = rand(-BX, BX); e.ty = rand(BY0, BY1); } const k = Math.min(1, dt * 7); if (Math.abs(e.tx - p.x) > 1) emit(p.x, p.y, p.z, 0, 0, 0, .25, e.r, 0, 1.2, .5, 1.6, 0); p.x += (e.tx - p.x) * k; p.y += (e.ty - p.y) * k; if (e.held > 8) { e.leave = true; p.z += sp * 1.8 * dt; } }
        break;
      case 'show': p.x = e.ox; p.y = e.oy; p.z = e.oz; break;
      case 'flee': if (p.z < -95 && !e.leave) p.z += sp * 2 * dt; else { e.held = (e.held || 0) + dt; p.x = Math.sin(e.t * 1.6 + e.ph) * 15; p.y = 8 + Math.sin(e.t * 2.3) * 5; if (e.held > 7) { e.leave = true; p.z -= sp * 3 * dt; if (p.z < -300) { e.gone = true; toast('The Free RAM got away...'); } } } break;
    }
    if (e.fire && p.z > -200 && p.z < -24 && e.fireT < .45 && Math.random() < .7) { const k = 1 - Math.max(0, e.fireT) / .45; emit(p.x, p.y, p.z + e.r * .6, 0, 0, 0, .08, .8 + k * 2.6, .4, 3, .4, 1.4, 0); }
    if ((p.z > -75) !== e.sh) setShadow(e, p.z > -75);
    if (e.lockT > 0) { e.lockT -= dt; beam(p, tmp.copy(p).addScaledVector(e.vel, .7), .09, [3, .4, .4], .03); }
    if (e.fire && p.z > -200 && p.z < -24 && !(DL() === 0 && G.stageT < 14)) { e.fireT -= dt * (mod('hell') ? 1.6 : 1) * (DL() === 0 ? .7 : 1); if (e.fireT <= 0) { e.fireT = e.rate * rand(.8, 1.25) * Math.max(.55, 1 - G.si * .04) * (e.elite ? .6 : 1); enemyFire(e); } }
    const m = e.model; if (SPIN[e.type]) SPIN[e.type](m, e, dt); else animNew(m, e, dt);
    for (const s of e.spins) { if (s.name === 'spinY') s.rotation.y += dt * 1.6; else s.rotation.z += dt * 5; }
    if (e.burstQ > 0) { e.burstT -= dt; if (e.burstT <= 0) { e.burstQ--; e.burstT = .13; aimShot(p, eSpeed() * 1.15); SND.play('eshot'); } }
    if (e.las) {
      e.las.t += dt; const L = e.las;
      if (L.t < .9) beam(tmp.set(L.x, L.y, p.z), tmp2.set(L.x, L.y, 15), .07 + .05 * Math.sin(L.t * 40), [3, .2, .5], .03);
      else if (L.t < 1.3) { beam(tmp.set(L.x, L.y, p.z), tmp2.set(L.x, L.y, 15), .7, [4, 3.4, 3.6], .03); beam(tmp.set(L.x, L.y, p.z), tmp2.set(L.x, L.y, 15), 1.6, [2.4, .2, .6], .03); if (!L.fired) { L.fired = true; SND.play('rail'); } if (P.roll <= 0 && Math.hypot(P.pos.x - L.x, P.pos.y - L.y) < 1.5) hurtPlayer(16 + Math.min(DL(), 10) * 2); }
      else e.las = null;
    }
    if (e.d.spawner && p.z > -160 && p.z < -30) { e.spawnT -= dt; if (e.spawnT <= 0) { e.spawnT = 4.5; spawnEnemy(e.d.spawner, p.x + rand(-3, 3), p.y + rand(-2, 2), p.z + 3, { beh: 'kami' }); } }
    if (e.hitT > 0) e.hitT -= dt; if (e.born < 1) e.born = Math.min(1, e.born + dt0 * 3.2); const bk = e.born >= 1 ? 1 : 1 + 2.7 * Math.pow(e.born - 1, 3) + 1.7 * Math.pow(e.born - 1, 2);
    m.scale.setScalar(e.base * bk * (1 + Math.max(0, e.hitT) * 2.2));
    if (e.halo) e.halo.rotation.z += dt * 2;
    const d = p.distanceTo(P.pos);
    if (d < e.r * .7 + .9) {
      if (P.roll > 0) { hurtEnemyRaw(e, 80 * ST.dmg); }
      else if (P.inv <= 0) { hurtPlayer(14 + G.si * 2); if (!e.elite) killEnemy(e, false); }
    }
    if (p.z > 26) e.gone = true;
  }
  compact(enemies, e => { if (e.dead || e.gone) { freeModel(e); return false; } return true; });
}
function animNew(m, e, dt) {
  switch (e.d.anim) {
    case 'tumble': m.rotation.x += dt * 1.1; m.rotation.z += dt * .6; break;
    case 'yaw': m.rotation.y = Math.sin(e.t * 2) * .6; break;
    case 'bank': m.rotation.z = Math.sin(e.t * 2.4) * .35 + (e.beh === 'swoop' ? -e.side * .4 : 0); m.rotation.y = Math.sin(e.t * 1.3) * .25; break;
    case 'face': m.rotation.y = Math.sin(e.t * .9) * .3; m.rotation.x = Math.sin(e.t * .7) * .15; break;
    case 'point': if (e.lock && e.vel.lengthSq() > 1) m.lookAt(tmp.copy(e.pos).add(e.vel)); else m.lookAt(P.pos.x, P.pos.y, P.pos.z + 4); break;
    case 'bob': m.rotation.y += dt * .8; m.rotation.z = Math.sin(e.t * 3) * .2; break;
    case 'spinZ': m.rotation.z += dt * 2.5; break;
    case 'roll': m.rotation.z += dt * 4; m.rotation.x = Math.sin(e.t * 2) * .4; break;
    case 'slither': m.rotation.y = Math.sin(e.t * 3) * .5; m.rotation.z = Math.sin(e.t * 1.5) * .2; break;
  }
}
// Late-stage bullets fly a little faster to keep the finale tense (sizes and counts unchanged).
const BSPD_STAGE = [1, 1, 1, 1, 1, 1.08, 1.12, 1.16];
const eSpeed = () => (32 + Math.min(DL(), 12) * 2.4) * (mod('hell') ? 1.15 : 1) * (mod('turbo') ? 1.15 : 1) * (G.loop ? 1 : BSPD_STAGE[Math.min(7, G.si)] || 1);
const eFree = [];
// All enemy and boss bullets (including red death bullets) are drawn and collide at ~71% size.
const ESIZE = .70875;
// Late stages get slightly bigger bullets: stage 6 +5%, stage 7 +8%, stage 8 +10%.
const BSIZE_STAGE = [1, 1, 1, 1, 1, 1.05, 1.08, 1.1];
function eShot(pos, vel, size = 1, col = COL.ecore) { const s = eFree.pop() || { pos: new V3(), vel: new V3() }; s.pos.copy(pos); s.vel.copy(vel); const k = ESIZE * (BSIZE_STAGE[Math.min(7, G.si)] || 1); s.r = .5 * size * k; s.scale = size * k; s.life = 8; s.col = col; s.fuse = 0; s.home = 0; s.red = false; s.ph = Math.random() < .5; s.arm = 0; s.grazed = false; s.cold = false; eShots.push(s); return s; }
function aimShot(o, speed, yaw = 0, pitch = 0) { tmp.set(P.pos.x - o.x, P.pos.y - o.y, P.pos.z - o.z).normalize(); if (yaw) tmp.applyAxisAngle(YAX, yaw); if (pitch) tmp.applyAxisAngle(XAX, pitch); return eShot(o, tmp.multiplyScalar(speed)); }
function enemyFire(e) {
  const o = e.pos, sp = eSpeed();
  const f = Array.isArray(e.fire) ? e.fire[e.fireI++ % e.fire.length] : e.fire;
  if (f === 'spread5') for (let k = -2; k <= 2; k++) aimShot(o, sp, k * .11);
  else if (f === 'burst') { e.burstQ = 3; e.burstT = 0; }
  else if (f === 'spiral') { const n = 10; for (let k = 0; k < n; k++) { const a = k / n * TAU + e.t * 2.5; eShot(o, tmp.set(Math.cos(a) * 10, Math.sin(a) * 10, sp * .75)); } }
  else if (f === 'homing') { tmp.set(P.pos.x - o.x, P.pos.y - o.y, P.pos.z - o.z).normalize().multiplyScalar(17); const s = eShot(o, tmp, 1.4, COL.ebig); s.home = 2.8; }
  else if (f === 'laser') { e.las = { x: P.pos.x, y: P.pos.y, t: 0 }; }
  else if (f === 'mines') { for (let k = 0; k < 3; k++) { const s = eShot(o, tmp.set(P.pos.x + rand(-7, 7) - o.x, P.pos.y + rand(-3, 3) - o.y, -35 - o.z).normalize().multiplyScalar(16), 2, COL.ebig); s.fuse = rand(1.5, 2.1); } }
  else if (f === 'aimed') aimShot(o, sp);
  else if (f === 'aimed3') for (let k = -1; k <= 1; k++) aimShot(o, sp, k * .09);
  else if (f === 'ring') { const n = 8 + Math.min(6, G.si); for (let k = 0; k < n; k++) { const a = k / n * TAU + e.t; eShot(o, tmp.set(Math.cos(a) * 9, Math.sin(a) * 9, sp * .8)); } }
  emit(o.x, o.y, o.z, 0, 0, 0, .12, 3, 0, 2, .3, 1, 0); SND.play('eshot');
}
function hurtEnemyRaw(e, d) { if (e.dead) return; if (e.elite) d *= ST.bossD || 1; if (e.d.armored) d *= .55; e.hp -= d; if (e.hp <= 0) killEnemy(e, true); }
function hurtEnemy(e, d) { if (e.dead) return; if (e.markT > G.time) d *= 1 + e.markA; if (ST.zero && !e.hit0) { e.hit0 = 1; d *= 1 + ST.zero; } if (e.elite) d *= ST.bossD || 1; if (e.d.armored) { d *= .55; if (Math.random() < .3) burst(e.pos, 3, [1.4, 1.4, 1.5], 14, .2, .35); } e.hp -= d; e.hitT = .08; if (Math.random() < .5) emit(e.pos.x, e.pos.y, e.pos.z + e.r * .5, 0, 0, 0, .05, e.r * .8, e.r * .3, 1.1, 1.1, 1.2, 0); SND.play('hit');
  if (e.hp <= 0) { if (ST.overflow) spill(e, -e.hp * ST.overflow); killEnemy(e, true); }
  else if (ST.exec && !e.goblin && e.hp < e.max * ST.exec * (e.elite ? .5 : 1)) { e.hp = 0; burst(e.pos, 12, [3.4, .6, 1.4], 18, .35, .5); quip(e.pos, 'FORMATTED', 'g'); killEnemy(e, true); }
}
// Buffer Overflow: overkill damage jumps to the nearest living enemy.
function spill(from, amt) {
  if (amt < 1) return; let best = null, bd = 30 * 30;
  for (const e of enemies) { if (e.dead || e === from) continue; const d = e.pos.distanceToSquared(from.pos); if (d < bd) { bd = d; best = e; } }
  if (!best) return; beam(from.pos, best.pos, .12, [3.4, 1.8, .8], .14); burst(best.pos, 6, [3, 1.5, .5], 12, .25, .4); hurtEnemyRaw(best, amt);
}
// Static Discharge: every N kills, free arcs jump from the kill to nearby enemies.
function staticZap(pos) {
  const near = []; for (const t of TG) { if (!alive(t)) continue; const d = t.pos.distanceTo(pos); if (d < 34 && d > .1) near.push([d, t]); }
  near.sort((a, b) => a[0] - b[0]);
  for (let k = 0; k < Math.min(ST.statArcs, near.length); k++) { const t = near[k][1]; bolt(pos, t.pos, [3.4, 3.2, 1], .22, .2, 8, .1); bolt(pos, t.pos, [4, 4, 3.6], .07, .14, 8, .06); hitTarget(t, 30 + 22 * ST.statArcs, t.pos); }
  if (near.length) SND.play('zap', .5);
}
// Every destroyed enemy releases red blinking bullets; the count climbs stage by stage.
const DEATH_SHOTS = [1, 2, 4, 5, 7, 10, 14, 18];
let redN = 0;
function deathBurst(pos) {
  const n = DEATH_SHOTS[Math.min(7, G.si)]; if (redN + n > 900 || pos.z > -16) return;
  const sp = eSpeed() * .8;
  if (n === 1) { tmp.set(P.pos.x - pos.x, P.pos.y - pos.y, P.pos.z - pos.z).normalize().multiplyScalar(sp); const s = eShot(pos, tmp, .8, COL.redOn); s.red = true; s.arm = .3; s.ph = Math.random() < .5; redN++; return; }
  const rings = n <= 8 ? 1 : n <= 16 ? 2 : 3, per = Math.ceil(n / rings); let made = 0;
  for (let r = 0; r < rings && made < n; r++) for (let k = 0; k < per && made < n; k++, made++) {
    const a = k / per * TAU + r * .5 + G.time, rad = 6 + r * 4;
    const s = eShot(pos, tmp.set(Math.cos(a) * rad, Math.sin(a) * rad, sp * (1 - r * .12)), .8, COL.redOn); s.red = true; s.arm = .3; s.ph = (k + r) % 2 === 0; redN++;
  }
}
function killEnemy(e, reward = true) {
  if (e.dead) return; e.dead = true;
  if (!G.bombing && !G.lineup && G.state !== 'bossdeath' && G.state !== 'cleared') deathBurst(e.pos);
  if (e.d.popshot) { for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; eShot(e.pos, tmp.set(Math.cos(a) * 9, Math.sin(a) * 9, 14)); } }
  if (e.d.split && reward) { const [t, n] = e.d.split; for (let k = 0; k < n; k++) { const a = k / n * TAU; spawnEnemy(t, clamp(e.pos.x + Math.cos(a) * 3, -BX, BX), clamp(e.pos.y + Math.sin(a) * 2, BY0, BY1), Math.min(e.pos.z, -30), { beh: pick(['kami', 'drift']) }); } }
  boom(e.pos, e.elite ? 2.2 : .9, e.d.col);
  if (!reward) return;
  if (e.elite) { G.hitstop = Math.max(G.hitstop, .07); burst(e.pos, 30, [3.2, 2.4, .6], 26, .5, .8); ringFx(e.pos, e.r * 3, 0xffd23d, .45, 1, 2); quip(e.pos, pick(ERRCODES), 'g'); dropBits(e.pos, 12); }
  if (G.time - G.mkLast < .45) G.mkN++; else G.mkN = 1; G.mkLast = G.time;
  const MK = { 3: 'TRIPLE DELETE!', 5: 'MEGA DELETE!', 8: 'FORMAT C:!', 12: 'FACTORY RESET!!' }[G.mkN];
  if (MK) { announce(MK, G.mkN); addScore(1000 * G.mkN * (1 + DL() * .3)); SND.play('combo', G.mkN); G.ca += .006; if (G.mkN >= 5) kai('multi'); }
  G.kills++; G.stageKills++; P.combo++; P.comboT = 2.8; P.maxCombo = Math.max(P.maxCombo, P.combo); comboCheck();
  addScore(e.d.sc * (1 + DL() * .35) * comboMult() * (e.elite ? 10 : e.goblin ? 40 : 1));
  P.bomb = Math.min(1, P.bomb + (e.elite ? .25 : e.goblin ? .6 : .02) * (ST.bombC || 1));
  if (ST.recycle && P.hp > 0) P.hp = Math.min(P.maxHp, P.hp + ST.recycle * (e.elite ? 10 : 1));
  if (ST.gc) { const r2 = ST.gc * ST.gc; for (const b of eShots) if (b.life > 0 && b.pos.distanceToSquared(e.pos) < r2) { b.life = 0; emit(b.pos.x, b.pos.y, b.pos.z, 0, 2, 0, .3, .9, 0, .8, 3, 1, 1); } }
  if (ST.statN && (G.statK = (G.statK || 0) + 1) >= ST.statN) { G.statK = 0; staticZap(e.pos.clone()); }
  dropBits(e.pos, e.d.xp * (e.elite ? 12 : e.goblin ? 30 : 1));
  if (e.elite || e.goblin || Math.random() < .035 + (ST.loot || 0) * (e.elite ? 5 : 1)) heals.push({ pos: e.pos.clone(), t: 0, ry: 0 });
  if (e.elite) { G.pending++; toast('Elite cache: +1 upgrade'); G.hitstop = .09; }
  if (e.goblin) { kai('goblin', true); G.pending++; G.hitstop = .15; quip(e.pos, 'MORE RAM DOWNLOADED!', 'g'); toast('Free RAM caught! +1 upgrade'); SND.play('level'); }
  else if (Math.random() < .08) quip(e.pos, pick(QUIPS[e.type] || e.d.quips || ['Deleted!']));
}
const QUIPS = {
  capacitor: ['POP!', 'Leaky cap!', 'Discharged!', 'Capaci-TOAST'], resistor: ['Resistance is futile', 'Ohm no!', 'Band-aid needed'], toroid: ['Uncoiled!', 'Wound up!'],
  transistor: ['Switched OFF', 'Gate closed!'], chip: ['Chipped!', 'Bricked!', 'Firmware: gone'], led: ['Lights out!', 'RGB = RIP'], fan: ['Fan-tastic!', 'Blown away!', '0 RPM'],
  screw: ['Screwed!', 'Stripped!', 'Lefty loosey!'], crystal: ['Out of sync!', 'Clock stopped!'], usb: ['Wrong side up!', 'Ejected safely', 'Unplugged!'],
  cursor: ['Click!', 'Double-clicked!', 'Right-clicked to death'], electron: ['Ohm my god', 'Negative vibes', 'Grounded!'], goblin: ['!'],
};
const TIERS = [[10, 1.5, 'NICE CLOCK!'], [25, 2, 'OVERCLOCKED!'], [50, 3, 'THERMAL THROTTLING!'], [100, 4, 'RGB OVERLOAD!'], [200, 5, 'SILICON GOD!'], [350, 6, 'DOWNLOADED MORE SKILL!']];
function comboMult() { let m = 1; for (const [n, x] of TIERS) if (P.combo >= n) m = x; return m; }
function comboCheck() {
  const i = TIERS.findIndex(t => t[0] === P.combo); if (i < 0) return;
  toast(`${TIERS[i][2]} ×${TIERS[i][1]}`, true); SND.play('combo', i * 2); G.ca += .004; ringFx(P.pos, 4, 0xffd23d, .4, .8, 1.4);
  { const bb = .1 + i * .05, hh = P.maxHp * (.03 + i * .01); P.bomb = Math.min(1, P.bomb + bb); P.hp = Math.min(P.maxHp, P.hp + hh); setTimeout(() => announce(`CHAIN BONUS · bomb +${Math.round(bb * 100)}% · hull +${Math.round(hh)}`, 6), 500); }
  if (P.combo >= 100) unlock('sunset', 'Sunset');
}
let annT = 0;
function announce(text, lvl = 3) { const a = $('ann'); if (!a) return; a.textContent = text; a.style.setProperty('--h', Math.min(1, lvl / 12)); a.className = ''; void a.offsetWidth; a.className = 'show'; clearTimeout(annT); annT = setTimeout(() => a.className = '', 1100); }
function quip(pos, text, cls = 'q') { const d = DN[dnI]; dnI = (dnI + 1) % DN.length; d.key = null; d.life = 1.2; d.pos.copy(pos); d.pos.y += 2; d.el.textContent = text; d.el.className = cls; d.el.style.display = 'block'; }
function bomb() {
  P.bomb = 0; G.bombing = true; kai('bomb', true); P.inv = Math.max(P.inv, 1.4); G.bsod = 1; G.ca += .02; G.shake += 1; G.hitstop = .12; SND.play('bomb');
  for (const e of eShots) { burst(e.pos, 2, [.4, .8, 3], 8, .3, .4); e.life = 0; }
  const dmg = 260 * (1 + DL() * .45) * (ST.bombD || 1);
  let bossHit = false;
  for (const t of TG) { if (!alive(t)) continue; if (t.boss) { if (!bossHit) { bossHit = true; hurtBoss(Math.min(dmg * 3 * ST.dmg, boss.max * .07)); } } else hitTarget(t, dmg, t.pos); }
  ringFx(P.pos, 60, 0x3a7bff, .8, 2, 3); ringFx(P.pos, 40, 0xffffff, .6, 1, 2);
  G.bombing = false;
  banner('<div class="k">CTRL + ALT + DEL</div><h2>:( Task ended</h2><p>Every enemy on screen ran into a problem and needs to restart</p>', 'bsod', 2000);
}
function unlock(id, name) { if (save.ach[id]) return; save.ach[id] = 1; persist(); setTimeout(() => toast(`Unlocked ship paint: ${name}`, true), 900); }
function boom(pos, size = 1, col = 0xffa53a) {
  const c = C3(col);
  const pz = prox(pos.z);
  emit(pos.x, pos.y, pos.z, 0, 0, 0, .16, 3 * size, 6.5 * size, 1.5 * pz, 1.25 * pz, .95 * pz, 0, 0, .3);
  for (let i = 0; i < 26 * size; i++) { tmp.randomDirection().multiplyScalar(rand(8, 34) * Math.sqrt(size)); emit(pos.x, pos.y, pos.z, tmp.x, tmp.y, tmp.z, rand(.35, .8), rand(.35, .65), 0, 2.2, rand(.9, 1.6), .4, 2.6, 8, .4); }
  for (let i = 0; i < 12 * size; i++) { tmp.randomDirection().multiplyScalar(rand(3, 10) * size); emit(pos.x, pos.y, pos.z, tmp.x, tmp.y, tmp.z, rand(.4, .75), 1.6 * size, 3.2 * size, c[0] * .9, c[1] * .9, c[2] * .9, 3, 0, .45); }
  addDebris(pos, Math.round(6 * size), col);
  ringFx(pos, 5 * size, col, .45, .5, 1.3); if (size > 1.5) flash(pos, 2 * size, col, .16);
  const L = fxLights[fxLI]; fxLI = (fxLI + 1) % fxLights.length; L.position.copy(pos); L.color.set(col).lerp(new THREE.Color(0xffaa55), .5); L.intensity = 420 * size; L.userData.d = 1;
  G.shake = Math.min(1.2, G.shake + .12 * size); SND.play('boom', size);
}
const bFree = [];
function dropBits(pos, n) { const v = (1 + DL() * .55) / Math.sqrt(density()); for (let k = 0; k < n && bits.length < 1500; k++) { const b = bFree.pop() || { pos: new V3(), vel: new V3() }; b.pos.copy(pos); b.vel.randomDirection().multiplyScalar(rand(4, 12)); b.val = v; b.t = 0; b.pull = false; b.dead = false; b.ry = rand(0, 6); bits.push(b); } }

/* ============================================================ player damage */
function hurtPlayer(d) {
  if (P.inv > 0 || G.state === 'bossdeath' || G.state === 'title') return;
  if (ST.surge && G.surgeT <= 0) { G.surgeT = ST.surge; P.inv = .9; ringFx(P.pos, 7, 0xffe66b, .5, 1, 2.6); ringFx(P.pos, 4, 0xffffff, .3, .5, 2); burst(P.pos, 24, [2.6, 2.2, .6], 18, .45, .6); SND.play('shock'); quip(P.pos, 'SURGE BLOCKED!', 'g'); G.hitstop = .05; return; }
  d *= ST.armor; P.hp -= d; if (ST.backup) G.bk = (G.bk || 0) + d * ST.backup; G.dmgTaken += d; if (boss) G.bossDmg += d; if (P.hp < P.maxHp * .3 && P.hp > 0) kai('low'); P.inv = 1.1; P.combo = 0;
  G.shake += .7; SND.play('hurt'); G.hurtFx = 1; G.ca += .006;
  burst(P.pos, 18, [1.6, .8, .3], 18, .4, .6);
  if (P.hp <= 0) {
    if (P.restore > 0) {
      P.restore--; P.hp = P.maxHp * .5; P.inv = 2.6; G.hitstop = .2; SND.play('restore');
      for (const e of eShots) e.life = 0; ringFx(P.pos, 30, 0x59ffa0, .7, 1, 1.3);
      banner('<div class="k">CRITICAL ERROR AVOIDED</div><h2>System Restore</h2><p>Rolled back to a working build · 50% hull</p>', '', 2200);
    } else { P.hp = 0; gameOver(); }
  }
}

/* ============================================================ pickups, hazards, data rings */
function updatePickups(dt) {
  const R = 9 * ST.magnet * (G.boosting ? 2.2 : 1);
  for (const b of bits) {
    b.t += dt; b.ry += dt * 4; b.vel.multiplyScalar(Math.exp(-3 * dt)); b.pos.addScaledVector(b.vel, dt);
    const dx = P.pos.x - b.pos.x, dy = P.pos.y - b.pos.y, dz = P.pos.z - b.pos.z;
    if (!b.pull) { b.pos.z += G.speed * .5 * dt; if (Math.hypot(dx, dy) < R && b.pos.z > -50) b.pull = true; }
    if (b.pull) { const d = Math.hypot(dx, dy, dz) || 1, s = Math.min(d, (45 + b.t * 25) * dt); b.pos.x += dx / d * s; b.pos.y += dy / d * s; b.pos.z += dz / d * s; }
    if (Math.hypot(dx, dy, dz) < 1.8) { b.dead = true; P.xp += b.val * (ST.xp || 1); SND.play('pickup'); emit(P.pos.x, P.pos.y, P.pos.z, 0, 0, 0, .2, 1.5, 3, .5, 2, 1, 0); }
    else if (b.pos.z > 22) b.dead = true;
  }
  compact(bits, b => { if (!b.dead) return true; if (bFree.length < 1600) bFree.push(b); return false; });
  for (const h of heals) {
    h.t += dt; h.ry += dt * 2; h.pos.z += G.speed * .45 * dt;
    const d = h.pos.distanceTo(P.pos);
    if (Math.hypot(P.pos.x - h.pos.x, P.pos.y - h.pos.y) < R * .8 && h.pos.z > -40) h.pos.lerp(P.pos, Math.min(1, dt * 5));
    if (d < 2) { h.dead = true; P.hp = Math.min(P.maxHp, P.hp + P.maxHp * .2); toast(pick(['Downloading more RAM... +hull', 'Thermal paste applied! +hull', 'Driver updated! +hull'])); SND.play('ring'); burst(P.pos, 20, [1.6, .3, .6], 14, .5, .7); }
    else if (h.pos.z > 22) h.dead = true;
  }
  compact(heals, h => !h.dead);
  if (P.xp >= xpReq(P.lvl)) { while (P.xp >= xpReq(P.lvl)) { P.xp -= xpReq(P.lvl); P.lvl++; G.pending++; } }
  if (G.pending > 0 && !G.lvlT && ['play', 'boss', 'intro', 'warn'].includes(G.state)) { G.lvlT = .55; quip(P.pos, 'LEVEL UP!', 'g'); { let cl = 0; for (const e of eShots) if (e.life > 0 && e.pos.distanceTo(P.pos) < 16) { e.life = 0; cl++; if (cl < 30) burst(e.pos, 2, [3, 2.4, .8], 8, .25, .35); } ringFx(P.pos, 16, 0xffd23d, .45, .9, 2.2); G.shipGlow = 1; if (cl > 12 && Math.random() < .5) { kaiT = 0; say('Kai', pick(KAI.spike)); } } if (P.lvl % 10 === 0) { kaiT = 0; say('Kai', pick(KAI.milestone).replace('{n}', P.lvl)); } ringFx(P.pos, 4.5, 0x59ffa0, .4, .8, 1.6); kai('level'); burst(P.pos, 40, [.6, 2, 1], 22, .6, .7); SND.play('ring'); }
}
function spawnHazard() {
  const list = OBSTACLES[envName], h = list && Math.random() < .78 ? pick(list)() : makeHazard(envName, env);
  h.z = -340; h.g.position.z = h.z; tameEnv(h.g); scene.add(h.g); hazards.push(h);
  if (h.grow) h.grow.position.y = -30;
  if (h.anim) h.anim(h, 0, G.time);
}
function updateHazards(dt) {
  for (const h of hazards) {
    h.z += G.speed * dt; h.g.position.z = h.z;
    if (h.z > 2.5 && h.g.visible) h.g.visible = false;   // once past the ship it would only block the view of it
    if (h.grow) { const u = clamp((h.z + 250) / 150, 0, 1); h.grow.position.y = -(1 - u) * (1 - u) * 30; }
    if (h.spin) h.spin.userData.rot.rotation.z += dt * 9;
    if (h.flicker) h.flicker.forEach(m => { m.scale.x = m.scale.z = rand(.6, 1.4); });
    if (h.anim) h.anim(h, dt, G.time);
    if (!h.hit && h.z > -170 && h.z < -5 && Math.sin(G.time * 18) > -.3) for (const b of h.boxes) {
      const z = h.z + b[5], x0 = Math.max(b[0], -40), x1 = Math.min(b[3], 40), y1 = Math.min(b[4], 26), c = [3, .35, .45];
      beam(tmp.set(x0, b[1], z), tmp2.set(x0, y1, z), .14, c, .03); beam(tmp.set(x1, b[1], z), tmp2.set(x1, y1, z), .14, c, .03); beam(tmp.set(x0, y1, z), tmp2.set(x1, y1, z), .14, c, .03);
      if (b[1] > -2) beam(tmp.set(x0, b[1], z), tmp2.set(x1, b[1], z), .14, c, .03);
    }
    if (!h.hit && Math.abs(h.z) < 4 && P.inv <= 0) {
      for (const b of h.boxes) {
        if (P.pos.x > b[0] - .7 && P.pos.x < b[3] + .7 && P.pos.y > b[1] - .6 && P.pos.y < b[4] + .6 && h.z + b[2] - .8 < 0 && h.z + b[5] + .8 > 0) { h.hit = true; hurtPlayer(32 + Math.min(DL(), 10) * 3); G.shake += .4; G.hitstop = .06; SND.play('boom'); burst(P.pos, 40, [2, 1.2, .8], 30, .55, .8); quip(P.pos, pick(['Watch the hardware!', 'Ouch, warranty void!', 'That was load-bearing!'])); break; }
      }
    }
    if (h.z > 50) { scene.remove(h.g); disposeTree(h.g); h.dead = true; }
  }
  compact(hazards, h => !h.dead);
}
const dRingGeo = new THREE.TorusGeometry(2.8, .3, 12, 56), dRingMat = M.glow(0xffd23d, 2.4);
function spawnRing() { const m = new THREE.Mesh(dRingGeo, dRingMat); m.position.set(rand(-13, 13), rand(3, 13), -340); scene.add(m); dataRings.push({ m, done: false }); }
function updateRings(dt) {
  for (const r of dataRings) {
    r.m.position.z += G.speed * dt; r.m.rotation.z += dt * 2; if (r.m.position.z > 2 && r.m.visible) r.m.visible = false;   // never sweep a bright ring across the camera
    if (!r.done && Math.abs(r.m.position.z) < 1.6) {
      r.done = true;
      if (Math.hypot(P.pos.x - r.m.position.x, P.pos.y - r.m.position.y) < 2.9) { P.xp += 4 * (1 + G.si * .55) * (ST.xp || 1); P.hp = Math.min(P.maxHp, P.hp + 6); addScore(500); SND.play('ring'); ringFx(r.m.position, 6, 0xffd23d, .5, 2.8); burst(r.m.position, 24, [1.6, 1.3, .3], 16, .5, .6); toast('Data ring +XP'); r.m.visible = false; }
    }
    if (r.m.position.z > 30) { scene.remove(r.m); r.dead = true; }
  }
  compact(dataRings, r => !r.dead);
}

/* ============================================================ director */
const UNLOCK = [0, 0, 12, 26, 40, 55, 70];
const curTier = () => { let t = 1; for (let i = 1; i <= 6; i++) if (G.stageT >= UNLOCK[i]) t = i; return t; };
function stagePool(maxTier = 5) {
  const st = STAGES[G.si], k = G.stageT / LEN, list = [], ct = curTier();
  for (const t of st.roster) list.push({ type: t, w: Math.max(.3, 1.4 - k * 1.6) });
  for (const d of NEW_DEFS) if (d.stage === G.si && d.tier <= maxTier && G.stageT >= UNLOCK[d.tier]) list.push({ type: d.id, w: .8 + d.tier * .25 + (d.tier === Math.min(ct, maxTier) ? 1.6 : 0) });
  let tot = list.reduce((a, b) => a + b.w, 0), r = Math.random() * tot; for (const x of list) { r -= x.w; if (r <= 0) return x.type; } return list[0].type;
}
function spawnSquad(type) {
  const d = EDEF[type], n = d.tier >= 5 ? 2 : d.tier >= 4 ? 3 : 4, side = pick([1, -1]);
  for (let k = 0; k < n; k++) G.queue.push({ t: k * .45, fn: () => d.beh === 'swoop' ? spawnEnemy(type, side * 34, rand(4, 12), -170, { beh: 'swoop', side }) : spawnEnemy(type, rand(-13, 13), rand(3, 13), -250, { hold: rand(-80, -52) }) });
}
function spawnFormation() {
  const st = STAGES[G.si], type = stagePool(), d = EDEF[type], z0 = -250;
  if (d.tier && (d.tier >= 2 || Math.random() < .4)) { spawnSquad(type); return; }
  const forms = ['line', 'vee', 'snake', 'circle', 'swoop', 'mix'];
  if (d.beh === 'hover') forms.push('hovers', 'hovers'); if (d.beh === 'kami') forms.push('kami', 'kami'); if (d.beh === 'swoop') forms.push('swoop');
  const f = pick(forms), extra = G.si > 3 ? 1 : 0;
  const q = (t, fn) => G.queue.push({ t, fn });
  switch (f) {
    case 'line': { const y = rand(3, 13); for (let k = 0; k < 5 + extra; k++) spawnEnemy(type, -12 + k * 6, y, z0 - k * 2, { beh: d.beh === 'kami' ? 'kami' : 'drift' }); break; }
    case 'vee': { const cx = rand(-8, 8), cy = rand(4, 12); for (let k = 0; k < 5; k++) { const o = k - 2; spawnEnemy(type, cx + o * 4, cy + Math.abs(o) * 1.5, z0 - Math.abs(o) * 8, { beh: 'drift' }); } break; }
    case 'snake': { const x = rand(-8, 8), y = rand(4, 12); for (let k = 0; k < 6 + extra; k++) q(k * .28, () => spawnEnemy(type, x, y, z0, { beh: 'snake', ph: 0 })); break; }
    case 'circle': { const cx = rand(-7, 7), cy = rand(6, 10); for (let k = 0; k < 8; k++) spawnEnemy(type, cx, cy, z0, { beh: 'circle', ang: k / 8 * TAU, cx, cy }); break; }
    case 'swoop': { const side = pick([1, -1]), y = rand(3, 13); for (let k = 0; k < 5 + extra; k++) q(k * .3, () => spawnEnemy(type, side * 34, y, -170, { beh: 'swoop', side })); break; }
    case 'hovers': for (let k = 0; k < 3; k++) spawnEnemy(type, -10 + k * 10, rand(5, 12), z0, { beh: 'hover', hold: rand(-75, -48) }); break;
    case 'kami': for (let k = 0; k < 4 + extra; k++) q(k * .4, () => spawnEnemy(type, rand(-14, 14), rand(3, 13), z0, { beh: 'kami' })); break;
    default: for (let k = 0; k < 3 + extra; k++) { const t2 = stagePool(3); q(k * .5, () => spawnEnemy(t2, rand(-14, 14), rand(3, 13), z0)); }
  }
}
function director(dt) {
  for (const q of G.queue) { q.t -= dt; if (q.t <= 0) { q.fn(); q.done = true; } } compact(G.queue, q => !q.done);
  if (G.state === 'intro') { G.introT -= dt; if (G.introT <= 0) { G.state = 'play'; } return; }
  if (G.state === 'warn') { G.warnT -= dt; if (G.warnT <= 0) spawnBoss(); return; }
  if (G.state !== 'play' || G.lineup) return;
  G.stageT += dt * G.spdMul; SND.intensity = Math.min(1, G.stageT / LEN); if (G.spdMul > 1.2) addScore(dt * 120 * (1 + DL() * .3));
  if (G.si === 7 && !G.envPhase && G.stageT > LEN * .5) { G.envPhase = 1; flashFx(.5, 900); loadEnv('caseIn'); for (const h of hazards) h.z = 99; banner('<div class="k">THE WHOLE RIG</div><h2>Inside the case</h2><p>Past the tempered glass, into the build</p>', '', 2600); }
  if (G.stageT >= LEN) { G.state = 'warn'; G.warnT = 3.6; kai('boss', true); banner(`<div class="k">WARNING</div><h2>${STAGES[G.si].boss.name}</h2><p>Boss approaching</p>`, 'warn', 3400); SND.play('warn'); SND.stopMusic(); return; }
  G.spawnT -= dt; if (G.spawnT <= 0 && enemies.length < 180) { spawnFormation(); G.spawnT = Math.max(.9, 3.0 - Math.min(DL(), 10) * .15 - G.stageT * .012) * rand(.8, 1.2) / (4 * density()); }
  G.hazT -= dt; if (G.hazT <= 0) { spawnHazard(); G.hazT = Math.max(2.3, rand(3.1, 4.6) - G.si * .1); }
  G.ringT -= dt; if (G.ringT <= 0) { spawnRing(); G.ringT = rand(8, 13); }
  G.goblinT -= dt; if (G.goblinT <= 0) { spawnEnemy('goblin', rand(-10, 10), 8, -285); toast('A wild FREE RAM appeared! Catch it!', true); G.goblinT = rand(38, 55); }
  if (G.stageT >= UNLOCK[6]) { G.heavyT -= dt; if (G.heavyT <= 0) { const h = NEW_DEFS.find(x => x.stage === G.si && x.tier === 6); spawnEnemy(h.id, rand(-8, 8), rand(6, 11), -260, { beh: 'hover', hold: rand(-82, -70) }); toast(`WARNING: ${h.name} inbound`, true); G.heavyT = 15; } }
  G.eliteT -= dt; if (G.eliteT <= 0) { spawnEnemy(stagePool(4), rand(-8, 8), rand(5, 11), -285, { elite: true, beh: 'hover', hold: -72 }); G.eliteT = rand(24, 32); }
}

/* ============================================================ boss */
function prewarm(si) {
  if (G.si !== si || !['intro', 'play'].includes(G.state)) return;
  const st = STAGES[si], types = [...st.roster, ...NEW_DEFS.filter(d => d.stage === si).map(d => d.id), 'goblin'], tmpG = new THREE.Group(); tmpG.position.set(0, 8, -1950); scene.add(tmpG);
  const used = []; for (const t of types) { const d = EDEF[t]; for (const v of d.vars || [null]) { const key = t + (v ? ':' + v : ''), m = getModel(key); tmpG.add(m); used.push([key, m]); } }
  if (!G.preBoss || G.preBoss.id !== st.boss.id) { const B = M.BOSS[st.boss.id](); rimify(B.group || B.g || B.root || B); G.preBoss = { id: st.boss.id, B }; }
  for (const n of st.envs || []) tmpG.add(warmObstacles(n));
  if (!GHOSTS.length) buildGhosts(); const gw = GHOSTS[0]; tmpG.add(gw); gw.visible = true;
  const PB = G.preBoss; tmpG.add(PB.B.g);
  const done = () => { if (gw.parent === tmpG) { scene.add(gw); gw.visible = ghosts.some(g => g.m === gw); } scene.remove(tmpG); if (PB.B.g.parent === tmpG) tmpG.remove(PB.B.g); for (const [key, m] of used) { if (m.parent === tmpG) { tmpG.remove(m); (FREE[key] ||= []).push(m); } } };
  try { if (renderer.compileAsync) renderer.compileAsync(scene, camera).then(done, done); else { renderer.compile(scene, camera); done(); } } catch (e) { done(); }
}
function spawnBoss() {
  const bd = STAGES[G.si].boss, B = G.preBoss && G.preBoss.id === bd.id ? G.preBoss.B : M.BOSS[bd.id](); rimify(B.group || B.g || B.root || B); G.preBoss = null;
  B.g.position.set(0, 8, -330); scene.add(B.g);
  B.g.traverse(o => { if (o.isMesh && !o.material.transparent && !(o.material.isMeshBasicMaterial)) o.castShadow = true; });
  const L = DL(), hp = 7000 * Math.pow(1.72, Math.min(L, 7)) * Math.pow(1.35, Math.max(0, L - 7)) * 5 * .95 * (G.loop ? 1 : BOSS_HP_STAGE[G.si] ?? 1);
  boss = { bd, B, t: 0, hp, max: hp, enter: 3.5, atkI: 0, atkT: 1.5, cur: null, curT: 0, acc: 0, n: 0, phase: 0, hitT: 0, lanes: null, fired: false, hits: B.hits.map(h => ({ obj: h.obj, r: h.r, pos: new V3(), boss: true })) };
  $('bossBar').hidden = false; $('bossName').textContent = bd.name.toUpperCase();
  G.state = 'boss'; G.bossDmg = 0; G.bossHitSaid = false; G.cine = 3.2; $('bars').className = 'on'; SND.startMusic(G.si, true); setTimeout(() => say(bd.name, bd.taunts[0]), 900);
  banner(`<div class="k">BOSS · STAGE ${G.si + 1}</div><h2>${bd.name}</h2>`, 'warn', 2600);
}
function updateBoss(dt) {
  if (!boss) return; const b = boss, g = b.B.g; b.t += dt;
  if (b.enter > 0) { b.enter -= dt; const u = 1 - Math.max(0, b.enter) / 3.5; g.position.set(0, 8, -330 + (1 - (1 - u) ** 3) * 250); }
  else if (G.state === 'boss') {
    g.position.set(Math.sin(b.t * .42) * 9, 8.5 + Math.sin(b.t * .7) * 3.5, -80 + Math.sin(b.t * .3) * 6);
    if (!b.cur) { b.atkT -= dt; if (b.atkT <= 0) { const L = b.bd.atk; b.cur = L[b.atkI++ % L.length]; b.curT = 0; b.acc = 0; b.n = 0; b.lanes = null; b.fired = false; } }
    else { b.curT += dt; if (ATK[b.cur](b, dt)) { b.cur = null; b.atkT = Math.max(.45, 1.5 - b.phase * .4 - G.si * .05); } }
  }
  b.B.update(b.t, b.phase, { px: P.pos.x, py: P.pos.y });
  b.hitT = Math.max(0, b.hitT - dt); g.scale.setScalar(1 + b.hitT * .5);
  if (b.heat > 0) { b.heat -= dt; g.position.x += Math.sin(G.time * 60) * .25; if (Math.random() < .6) { const h = pick(b.hits); emit(h.pos.x + rand(-h.r, h.r), h.pos.y + rand(-h.r, h.r) * .6, h.pos.z, rand(-3, 3), rand(6, 14), rand(-2, 2), .9, 1.6, 4, 1.4, .5, .15, 1.2, -3, .3); } }
  g.updateMatrixWorld(true); for (const h of b.hits) h.obj.getWorldPosition(h.pos);
}
const bo = b => b.hits[0].pos;
const ATK = {
  aimedBurst(b, dt) { b.acc += dt; const iv = .12 - b.phase * .025; while (b.acc > iv) { b.acc -= iv; aimShot(pick(b.hits).pos, eSpeed() * 1.1, rand(-.05, .05), rand(-.03, .03)); SND.play('eshot'); } return b.curT > 1.6 + b.phase * .4; },
  fan(b, dt) { b.acc += dt; if (b.acc > .5 - b.phase * .08) { b.acc = 0; b.n++; const n = 9 + b.phase * 2; for (let k = 0; k < n; k++) aimShot(bo(b), eSpeed(), (k - (n - 1) / 2) * .075 + (b.n % 2 ? .037 : 0), ((b.n % 3) - 1) * .05); SND.play('eshot'); } return b.n >= 3 + b.phase; },
  spiral(b, dt) { b.acc += dt; const iv = .06 - b.phase * .01, arms = 3 + b.phase; while (b.acc > iv) { b.acc -= iv; const base = b.curT * 2.4; for (let k = 0; k < arms; k++) { const a = base + k * TAU / arms; eShot(bo(b), tmp.set(Math.cos(a) * 9, Math.sin(a) * 9, eSpeed() * .9)); } } return b.curT > 3; },
  ring(b, dt) { b.acc += dt; if (b.acc > .55) { b.acc = 0; b.n++; const n = 18 + b.phase * 4; for (let k = 0; k < n; k++) { const a = k / n * TAU + b.n * .2; eShot(bo(b), tmp.set(Math.cos(a) * 12, Math.sin(a) * 12, eSpeed() * .8)); } SND.play('eshot'); } return b.n >= 3; },
  minions(b) { if (!b.n) { b.n = 1; const o = bo(b); for (let k = 0; k < 4 + b.phase; k++) spawnEnemy(stagePool(3), o.x + rand(-9, 9), clamp(o.y + rand(-4, 4), 3, 13), o.z + 6, { beh: pick(['kami', 'hover', 'snake']), hold: rand(-60, -40) }); } return b.curT > 1.2; },
  laser(b) {
    if (!b.lanes) { b.lanes = [{ x: P.pos.x, y: P.pos.y }]; for (let k = 0; k < 1 + b.phase; k++) b.lanes.push({ x: rand(-BX, BX), y: rand(BY0, BY1) }); }
    const z0 = b.B.g.position.z;
    if (b.curT < 1.15) for (const l of b.lanes) beam(tmp.set(l.x, l.y, z0), tmp2.set(l.x, l.y, 20), .1 + .06 * Math.sin(b.curT * 40), [3, .2, .5], .03);
    else if (b.curT < 1.95) {
      if (!b.fired) { b.fired = true; SND.play('rail'); G.shake += .4; }
      for (const l of b.lanes) { beam(tmp.set(l.x, l.y, z0), tmp2.set(l.x, l.y, 20), 1.0, [4, 3.5, 3.6], .03); beam(tmp.set(l.x, l.y, z0), tmp2.set(l.x, l.y, 20), 2.3, [2.4, .2, .6], .03); if (P.roll <= 0 && Math.hypot(P.pos.x - l.x, P.pos.y - l.y) < 1.9) hurtPlayer(22 + G.si * 2); }
    } else return true;
    return false;
  },
  mines(b, dt) { b.acc += dt; if (b.acc > .35) { b.acc = 0; b.n++; const o = pick(b.hits).pos; const s = eShot(o, tmp.set(P.pos.x + rand(-8, 8) - o.x, P.pos.y + rand(-4, 4) - o.y, -40 - o.z).normalize().multiplyScalar(17), 2.2, COL.ebig); s.fuse = rand(1.6, 2.2); } return b.n >= 4 + b.phase; },
};
function hurtBoss(d) {
  if (!boss || boss.enter > 0 || boss.hp <= 0) return;
  if (boss.heat > 0) d *= 2;
  if (!G.bossHitSaid && boss.enter <= 0) { G.bossHitSaid = true; setTimeout(() => { kaiT = 0; say('Kai', pick(KAI.bossHit)); }, 2400); }
  d *= ST.bossD || 1; if (G.bossMarkT > G.time) d *= 1 + G.bossMarkA;
  boss.hp -= d; boss.hitT = .05; SND.play('hit');
  const ph = boss.hp / boss.max > .66 ? 0 : boss.hp / boss.max > .33 ? 1 : 2;
  if (ph > boss.phase) { boss.phase = ph; boss.heat = 4; boss.cur = null; boss.atkT = 4; toast('OVERHEAT! ×2 DAMAGE', true); setTimeout(() => kai('overheat', true), 1400); SND.play('combo', 6); ringFx(bo(boss), 20, 0xff3a5a, .7, 2); say(boss.bd.name, boss.bd.taunts[ph]); G.shake += .5; G.hitstop = .12; G.ca += .01; }
  if (boss.hp <= 0) bossDie();
}
function bossDie() {
  G.state = 'bossdeath'; G.deathT = 2.8; G.boomT = 0; G.timeScale = .35; SND.stopMusic(); SND.play('bossdie'); say(boss.bd.name, boss.bd.taunts[3]); setTimeout(() => kai('win', true), 3600); G.ca += .02;
  for (const e of eShots) { burst(e.pos, 3, [1.6, .4, .8], 8, .3, .4); e.life = 0; }
  for (const e of enemies) if (!e.dead) killEnemy(e, true);
  for (const b of bits) b.pull = true;
  { const bp = bo(boss); ringFx(bp, 30, 0xffffff, .9, 1.4, 4); ringFx(bp, 18, 0xffd23d, .7, 1.2, 3); flash(bp, 22, 0xffffff, .5); G.shake += 1.2; setTimeout(() => { if (G.state === 'bossdeath' || G.state === 'cleared') { ringFx(bp, 40, 0xff8a3a, 1, 1.6, 5); flash(bp, 30, 0xffe0a0, .6); G.ca += .03; } }, 1600); }
  const perfect = G.bossDmg < 1; if (perfect) unlock('bubblegum', 'Bubblegum'); addScore(25000 * (1 + DL() * .6) * (1 + P.hp / P.maxHp) * (perfect ? 1.5 : 1));
  if (perfect) { setTimeout(() => toast('PERFECT BOSS! No damage taken · +50% bonus', true), 600); }
  dropBits(bo(boss), 40); for (const b of bits) b.pull = true;
}
function updBossDeath(rdt) {
  G.deathT -= rdt; G.boomT -= rdt;
  if (G.boomT <= 0 && boss) { G.boomT = .16; const h = pick(boss.hits); tmp.copy(h.pos).add(tmp2.randomDirection().multiplyScalar(h.r * .8)); boom(tmp.clone(), 1.6, pick([0xffa53a, 0xff4fd8, 0x3ee0ff, 0xffd23d])); }
  if (G.deathT <= 0 && boss) {
    const p = bo(boss).clone(); boom(p, 5, 0xffffff); flashFx(.45, 700); scene.remove(boss.B.g); disposeTree(boss.B.g); boss = null;
    $('bossBar').hidden = true; G.timeScale = 1; G.state = 'cleared'; G.clearT = 1.6;
  }
}

/* ============================================================ effects update */
function updateFX(dt) {
  for (const L of fxLights) if (L.intensity > 0) L.intensity *= Math.exp(-dt * 9);
  for (const f of flashes) { f.life -= dt; f.pos.z += G.speed * .3 * dt; if (f.life <= 0) FLP.push(f); }
  compact(flashes, f => f.life > 0);
  for (const R of RINGS) { if (R.life <= 0) continue; R.life -= dt; const u = 1 - Math.max(0, R.life) / R.max, e = 1 - (1 - u) ** 3; R.m.scale.setScalar(R.r0 + (R.r1 - R.r0) * e); R.m.material.opacity = (1 - u); if (R.life <= 0) R.m.visible = false; R.m.position.z += G.speed * .3 * dt; }
  let n = 0;
  for (const d of dList) {
    d.life -= dt; d.v.y -= 30 * dt; d.p.addScaledVector(d.v, dt); d.p.z += G.speed * .5 * dt; d.r.x += d.rv * dt; d.r.y += d.rv * .7 * dt;
    if (d.p.y < GROUND_Y + .2) { d.p.y = GROUND_Y + .2; d.v.y *= -.4; d.v.x *= .7; }
    if (d.life > 0) { dummy.position.copy(d.p); dummy.rotation.copy(d.r); dummy.scale.setScalar(d.s * Math.min(1, d.life * 3)); dummy.updateMatrix(); debris.setMatrixAt(n, dummy.matrix); debris.setColorAt(n, d.c); n++; }
  }
  compact(dList, d => d.life > 0);
  flushIM(debris, n);
  n = 0;
  for (const s of sList) {
    s.life -= dt; if (s.life <= 0) continue; const k = s.life / s.max;
    tmp.subVectors(s.b, s.a); const len = tmp.length(); dummy.position.copy(s.a).addScaledVector(tmp, .5);
    dummy.quaternion.setFromUnitVectors(YAX, tmp.normalize()); dummy.scale.set(s.w * (.4 + .6 * k), len, s.w * (.4 + .6 * k)); dummy.updateMatrix();
    const pk = k * prox(dummy.position.z - P.pos.z + Math.min(0, P.pos.z));   // beams dim where they pass the ship
    segs.setMatrixAt(n, dummy.matrix); segs.setColorAt(n, tmpC.setRGB(s.c.r * pk, s.c.g * pk, s.c.b * pk)); n++;
  }
  compact(sList, s => { if (s.life > 0) return true; sFree.push(s); return false; });
  flushIM(segs, n);
}
function updateEShots(dt) {
  for (const p of eShots) {
    p.life -= dt;
    if (p.home > 0) { p.home -= dt; const sp = p.vel.length(); tmp.set(P.pos.x - p.pos.x, P.pos.y - p.pos.y, P.pos.z - p.pos.z).normalize().multiplyScalar(sp); p.vel.lerp(tmp, Math.min(1, dt * 2.2)); }
    if (p.fuse) { p.fuse -= dt; p.vel.multiplyScalar(Math.exp(-1.1 * dt)); p.scale = (2.2 + Math.sin(p.fuse * 20) * .25) * ESIZE * (BSIZE_STAGE[Math.min(7, G.si)] || 1); if (p.fuse <= 0) { const n = 10 + boss?.phase * 2 || 10; for (let k = 0; k < n; k++) { const a = k / n * TAU; eShot(p.pos, tmp.set(Math.cos(a) * 11, Math.sin(a) * 11, 20)); } ringFx(p.pos, 5, 0xff8a2a, .3); p.life = 0; continue; } }
    p.pos.addScaledVector(p.vel, dt);
    const d = p.pos.distanceTo(P.pos);
    if (p.arm > 0) { p.arm -= dt; if (p.pos.z > -6) p.arm = 0; }
    if (!p.grazed && P.inv <= 0 && P.roll <= 0 && d < p.r + 2.6 && d > p.r + .75) {
      p.grazed = true; G.graze++; addScore(60 * (1 + DL() * .25)); P.bomb = Math.min(1, P.bomb + .006 * (ST.bombC || 1));
      emit(p.pos.x, p.pos.y, p.pos.z, (P.pos.x - p.pos.x) * 3, (P.pos.y - p.pos.y) * 3, 0, .25, .7, 0, 2.6, 2.6, 3, 2); SND.play('graze');
      if (G.graze % 50 === 0) { quip(P.pos, `${G.graze} GRAZES!`, 'g'); kai('graze'); } if (G.graze >= 300) unlock('neon', 'Neon');
    }
    if (P.roll > 0 && d < p.r + 2) { p.life = 0; burst(p.pos, 6, [.8, 1.8, 2], 12, .25, .5); addScore(10); }
    else if (d < p.r + .7 && P.inv <= 0 && !(p.arm > 0)) { p.life = 0; hurtPlayer(10 + G.si * 1.6); }
    if (p.pos.z > 3 || Math.abs(p.pos.x) > 70 || p.pos.y < GROUND_Y) p.life = 0;
  }
  compact(eShots, p => { if (p.life > 0) return true; if (eFree.length < 4000) eFree.push(p); return false; });
  redN = 0; for (const p of eShots) if (p.red) redN++;
}
const bracketTex = M.ctex(M.cvs(128, 128, g => { g.strokeStyle = '#fff'; g.lineWidth = 9; g.lineCap = 'round'; for (const [x, y, dx, dy] of [[10, 10, 1, 1], [118, 10, -1, 1], [10, 118, 1, -1], [118, 118, -1, -1]]) { g.beginPath(); g.moveTo(x, y + dy * 30); g.lineTo(x, y); g.lineTo(x + dx * 30, y); g.stroke(); } }), [1, 1], false);
const brIM = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: bracketTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false }), 48);
const hpBg = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).translate(.5, 0, 0), new THREE.MeshBasicMaterial({ color: 0x0a0d12, transparent: true, opacity: .7, depthWrite: false, depthTest: false }), 24);
const hpFg = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).translate(.5, 0, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, depthTest: false, toneMapped: false }), 24);
for (const im of [brIM, hpBg, hpFg]) { im.frustumCulled = false; im.count = 0; im.renderOrder = 40; scene.add(im); }
const brC = new THREE.Color(), brList = [];
function drawBrackets() {
  brIM.count = hpBg.count = hpFg.count = 0;
  if (!['play', 'warn', 'boss', 'intro'].includes(G.state) || G.calm && false) return;
  brList.length = 0;
  for (const e of enemies) { if (e.dead || e.born < .25) continue; const d = P.pos.z - e.pos.z; if (d < 5 || d > 170) continue; brList.push(e); e._d = d; }
  brList.sort((a, b) => (b.elite - a.elite) || a._d - b._d);
  let nb = 0, nh = 0, normal = 0;
  for (const e of brList) {
    if (nb >= 48) break; if (!e.elite && ++normal > 10) continue;
    const fade = Math.min(1, (170 - e._d) / 50) * Math.min(1, (e._d - 5) / 8), s = e.r * (e.elite ? 2.7 : 2.3) * (e.elite ? 1 + Math.sin(G.time * 8) * .05 : 1);
    dummy.position.copy(e.pos); dummy.quaternion.copy(camera.quaternion); dummy.scale.set(s, s, 1); dummy.updateMatrix(); brIM.setMatrixAt(nb, dummy.matrix);
    brIM.setColorAt(nb, e.elite ? brC.setRGB(1.6 * fade, .22 * fade, .18 * fade) : brC.setRGB(.75 * fade, .42 * fade, .16 * fade)); nb++;
    if (e.elite && nh < 24) {
      const w = e.r * 2.4, f = Math.max(0, e.hp / e.max);
      dummy.position.set(e.pos.x - w / 2, e.pos.y + e.r * 1.55, e.pos.z); dummy.scale.set(w, .28, 1); dummy.updateMatrix(); hpBg.setMatrixAt(nh, dummy.matrix);
      dummy.scale.set(Math.max(.001, w * f), .2, 1); dummy.updateMatrix(); hpFg.setMatrixAt(nh, dummy.matrix);
      hpFg.setColorAt(nh, brC.setRGB(f > .5 ? 1.2 * (1 - f) * 2 + .3 : 1.6, f > .5 ? 1.5 : 1.5 * f * 2, .25)); nh++;
    }
  }
  brIM.count = nb; hpBg.count = hpFg.count = nh;
  for (const im of [brIM, hpBg, hpFg]) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
}
const ARROWS = [];
function drawArrows() {
  if (!ARROWS.length) { const host = $('hud'); if (!host) return; for (let i = 0; i < 6; i++) { const d = document.createElement('div'); d.className = 'edgeArrow'; host.appendChild(d); ARROWS.push({ el: d, on: false }); } }
  let n = 0;
  if (['play', 'boss', 'warn'].includes(G.state)) for (const e of enemies) {
    if (n >= ARROWS.length) break; if (e.dead || !(e.elite || e.goblin) || e.born < .5) continue;
    tmp.copy(e.pos).project(camera); const behind = tmp.z > 1; let x = tmp.x, y = tmp.y; if (behind) { x = -x; y = -y; }
    if (!behind && Math.abs(x) < .92 && Math.abs(y) < .88) continue;
    const m = Math.max(Math.abs(x) / .92, Math.abs(y) / .86, 1e-3); x /= m; y /= m;
    const A = ARROWS[n++], ang = Math.atan2(-y, x);
    A.el.style.transform = `translate(${(x * .5 + .5) * innerWidth}px,${(-y * .5 + .5) * innerHeight}px) translate(-50%,-50%) rotate(${ang}rad)`;
    A.el.className = 'edgeArrow on ' + (e.goblin ? 'gob' : 'eli'); A.on = true;
  }
  for (let i = n; i < ARROWS.length; i++) if (ARROWS[i].on) { ARROWS[i].on = false; ARROWS[i].el.className = 'edgeArrow'; }
}
function drawPools() {
  drawBrackets(); drawArrows();
  for (const k in POOLS) POOLS[k].n = 0;
  const PH = POOLS.phalo;
  for (const p of pShots) {
    const pool = p.pool, core = pool === 'bolt' || pool === 'orb' || pool === 'lance' || pool === 'dart' || pool === 'drop';
    put(POOLS[pool], p, VIS[pool] || 1, core ? (p.pos.z > -26 ? tmpC.copy(coreOf(p.col)).multiplyScalar(.32 + .68 * prox(p.pos.z)) : coreOf(p.col)) : pool === 'disc' ? tmpC.copy(p.col).multiplyScalar(.35 + .65 * prox(p.pos.z)) : null);
    const H = HALO[pool]; const sc = p.scale || 1;
    if (H && pool !== 'missile') { const pulse = pool === 'mine' ? 1 + Math.sin(p.t * 14) * .12 : 1; const fade = Math.min(1, p.t * 8), hs = 1.28; if (fade > .05) putX(PH, p.pos, p.orient === false && pool !== 'orb' ? null : p.vel, H[0] * sc * pulse * hs, H[0] * sc * pulse * hs, H[1] * sc * pulse * hs, tmpC.copy(p.col).multiplyScalar(H[2] * fade * .85 * prox(p.pos.z))); }
    if (pool === 'missile') { tmp.copy(p.vel).normalize(); const f = .8 + Math.random() * .5; const pz = prox(p.pos.z); putX(POOLS.flame, tmp2.copy(p.pos).addScaledVector(tmp, -.6), p.vel, f, f, f * 1.2, tmpC.copy(COL.flame).multiplyScalar(pz)); putX(PH, tmp2.copy(p.pos).addScaledVector(tmp, -.9), p.vel, .8, .8, 1.4, tmpC.setRGB(.8 * pz, .33 * pz, .1 * pz)); }
    if (pool === 'disc') { const pz = prox(p.pos.z); putX(POOLS.saw, p.pos, null, (p.scale || 1) * .95, (p.scale || 1) * .95, 1, tmpC.copy(COL.sawC).multiplyScalar(.25 + .75 * pz), -(p.rz || 0) * 1.4); putX(PH, p.pos, null, 1.4 * sc, 1.4 * sc, .4 * sc, tmpC.copy(p.col).multiplyScalar(.12 * pz)); }
  }
  for (const f of flashes) { const u = 1 - f.life / f.max, k = (1 - u) * (1 - u); putX(POOLS.flash, f.pos, null, f.r * (.5 + u * .9), f.r * (.5 + u * .9), f.r * (.5 + u * .9), tmpC.copy(f.c).multiplyScalar(k * .4 * prox(f.pos.z))); }
  const blinkOn = Math.floor(G.time * (G.calm ? 3 : 12)) % 2 === 0;
  // Every harmful bullet (enemy, boss or death burst) uses the same blinking red look.
  for (const p of eShots) { const on = blinkOn !== p.ph; put(POOLS.dred, p, p.arm > 0 ? .6 : on ? 1.15 : .85, p.arm > 0 || (!on && !G.calm) ? COL.redOff : COL.redOn); put(POOLS.dhalo, p, on ? .8 : .65, COL.redHalo); }
  for (const b of bits) put(POOLS.bit, { pos: b.pos, rx: b.ry * .7, ry: b.ry, rz: 0, scale: 1 }, 1, COL.bit);
  for (const h of heals) put(POOLS.heal, { pos: h.pos, rx: 0, ry: h.ry, rz: 0, scale: 1 + Math.sin(h.t * 6) * .1 }, 1, COL.heal);
  if (G.state !== 'title') { for (const b of bladeDraw) { if (b.g) put(POOLS.bladeG, b, 1, tmpC.copy(COL.bladeG).multiplyScalar(b.g * .6)); else put(POOLS.blade, b, 1, tmpC.copy(COL.blade).multiplyScalar(.45)); } }
  for (const k in POOLS) { const Q = POOLS[k]; flushIM(Q.im, Q.n); Q.n = 0; }
}

/* ============================================================ camera */
const camBase = new V3(0, 8, 14);
function updateCamera(dt) {
  if (G.state === 'title') {
    const t = G.time * .2, wide = innerWidth > 1000; camBase.set(-7 + Math.sin(t) * 3, 10.5 + Math.sin(t * .7) * 1.2, 15 + Math.cos(t) * 1.5);
    camera.position.copy(camBase); camera.lookAt(wide ? -5.5 : 0, P.pos.y + (wide ? 1.5 : 3.5), P.pos.z - 6); sky.position.copy(camera.position); return;
  }
  if (G.cine > 0 && boss) { G.cine -= dt; const bp = boss.B.g.position; tmp.set(bp.x * .3, 13, 24); camBase.lerp(tmp, 1 - Math.exp(-dt * 3)); camera.position.copy(camBase); camera.lookAt(bp.x, bp.y, bp.z); if (G.cine <= 0) $('bars').className = ''; sky.position.copy(camera.position); return; }
  tmp.set(P.pos.x * .5, P.pos.y * .55 + 7.2, 15.5); camBase.lerp(tmp, 1 - Math.exp(-dt * 6));
  G.shake = Math.max(0, G.shake - dt * 2.2); const s = G.shake * G.shake * (G.calm ? .35 : 1.2);
  camera.position.set(camBase.x + rand(-s, s), camBase.y + rand(-s, s), camBase.z);
  camera.lookAt(P.pos.x * .75, P.pos.y * .75 + 3.2, -30); camera.rotation.z += -P.vel.x * .004;
  sun.position.set(P.pos.x + 25, P.pos.y + 60, P.pos.z + 30); sun.target.position.copy(P.pos);
  sky.position.copy(camera.position);
  const fov = G.baseFov + (G.spdMul - 1) * 16 + (P.roll > 0 ? 3 : 0);
  if (Math.abs(camera.fov - fov) > .01) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 8); camera.updateProjectionMatrix(); }
}
function updateLens(dt) {
  { const hf = P.hp / P.maxHp, low = SIM.includes(G.state) && P.hp > 0 && hf < .3 && G.state !== 'title'; fxPass.uniforms.uLow.value = low ? (.55 + .45 * Math.sin(G.time * 6.5)) * (1 - hf / .3) * (G.calm ? .4 : .75) : 0;
    if (low && !G.lowWarned) { G.lowWarned = true; announce('HULL CRITICAL', 12); } if (!low && hf > .4) G.lowWarned = false;
    // 17. clutch: hang on under 15% hull for 8 seconds
    if (low && hf < .15 && ['play', 'boss'].includes(G.state)) { G.lowT = (G.lowT || 0) + dt; if (G.lowT > 8 && !G.clutched) { G.clutched = true; addScore(20000 * (1 + DL() * .5)); P.hp = Math.min(P.maxHp, P.hp + P.maxHp * .2); announce('CLUTCH! +20% HULL', 12); kaiT = 0; say('Kai', pick(KAI.clutch)); SND.play('restore'); ringFx(P.pos, 8, 0x5dff9a, .5, 1, 2.4); } } else G.lowT = 0; }
  skyMat.uniforms.uT.value = G.time; if (skyProps) { skyProps.group.position.set(camera.position.x * .9, camera.position.y * .7, camera.position.z); skyProps.update(G.time, dt); }
  if (!mod('disco') && env && SIM.includes(G.state)) {
    const k = Math.min(1, G.stageT / LEN), h = Math.sin(k * TAU) * .06, l = -k * .05;
    for (let i = 0; i < 3; i++) skyMat.uniforms[['top', 'mid', 'bot'][i]].value.copy(skyBase[i]).offsetHSL(h, 0, l);
    if (scene.fog) scene.fog.color.copy(skyBase[3]).offsetHSL(h, 0, l);
  }
  if (mod('disco') && env && G.state !== 'title') { const h = (G.time * .06) % 1; skyMat.uniforms.top.value.setHSL(h, .8, .18); skyMat.uniforms.mid.value.setHSL((h + .15) % 1, .8, .4); skyMat.uniforms.bot.value.setHSL((h + .3) % 1, .8, .15); if (scene.fog) scene.fog.color.setHSL((h + .15) % 1, .7, .32); }
  if (SIM.includes(G.state) && P.hp > 0 && P.hp < P.maxHp * .3) { G.beatT -= dt; if (G.beatT <= 0) { G.beatT = .85; SND.play('beat'); } }
  G.ca = Math.max(0, G.ca - dt * .03); G.hurtFx = Math.max(0, G.hurtFx - dt * 2.5); G.bsod = Math.max(0, G.bsod - dt * 1.4);
  const u = fxPass.uniforms; u.uTime.value = G.time % 100; u.uCA.value = .0015 + Math.min(.03, G.ca) + (G.spdMul - 1) * .004;
  u.uHurt.value = Math.max(G.hurtFx, G.state !== 'title' && P.hp / P.maxHp < .3 ? .35 + Math.sin(G.time * 6) * .15 : 0); u.uBsod.value = G.bsod;
}

/* ============================================================ UI */
const UI = { hp: $('hHp'), hpT: $('hHpT'), hpB: $('hHpB'), lv: $('hLv'), xp: $('hXp'), score: $('hScore'), combo: $('hCombo'), prog: $('hProg'), stage: $('hStage'), bossHp: $('bossHp'), cbar: $('hCbar'), cbarI: $('hCbarI'), boost: $('hBoost'), bomb: $('hBomb'), bombB: $('hBombB'), bombT: $('hBombT'), restore: $('hRestore') };
const last = {};
function setText(el, k, v) { if (last[k] !== v) { last[k] = v; el.textContent = v; } }
function setW(el, k, f) { const v = (Math.max(0, Math.min(1, f)) * 100).toFixed(1) + '%'; if (last[k] !== v) { last[k] = v; el.style.width = v; } }
function hud() {
  setW(UI.hp, 'hpw', P.hp / P.maxHp);
  setText(UI.hpT, 'hp', `${Math.ceil(P.hp)} / ${P.maxHp}`);
  UI.hpB.classList.toggle('low', P.hp / P.maxHp < .3);
  setText(UI.lv, 'lv', String(P.lvl));
  UI.xp.style.width = (P.xp / xpReq(P.lvl) * 100).toFixed(1) + '%';
  G.dispScore += (P.score - G.dispScore) * Math.min(1, .12 + (P.score - G.dispScore > 5e4 ? .2 : 0)); if (P.score - G.dispScore < 1) G.dispScore = P.score;
  setText(UI.score, 'sc', Math.round(G.dispScore).toLocaleString());
  setText(UI.combo, 'cb', (P.combo >= 5 ? `${P.combo} chain · ×${comboMult()}` : '') + (G.graze ? `${P.combo >= 5 ? ' · ' : ''}${G.graze} grazes` : ''));
  if (!boss && G.state === 'play') setText(UI.stage, 'stage', `${G.loop ? `Loop ${G.loop + 1} · ` : ''}Stage ${G.si + 1} · ${STAGES[G.si].name} · Threat ${curTier()}/6`);
  UI.cbar.style.opacity = P.combo >= 5 ? 1 : 0; UI.cbarI.style.width = (P.comboT / 2.8 * 100).toFixed(1) + '%';
  UI.boost.style.width = (P.boost * 100).toFixed(1) + '%'; UI.bomb.style.width = (P.bomb * 100).toFixed(1) + '%';
  UI.bombB.classList.toggle('full', P.bomb >= 1); setText(UI.bombT, 'bt', P.bomb >= 1 ? 'Ctrl+Alt+Del READY [X]' : 'Ctrl+Alt+Del [X]');
  setText(UI.restore, 'rs', (P.restore > 0 ? '· restore ×1' : '') + (ST.surge ? (G.surgeT <= 0 ? ' · surge ready' : ` · surge ${Math.ceil(G.surgeT)}s`) : ''));
  UI.prog.style.width = (boss || G.state === 'warn' ? 100 : Math.min(100, G.stageT / LEN * 100)).toFixed(1) + '%';
  if (boss) { setW(UI.bossHp, 'bhp', boss.hp / boss.max); setText($('bossName'), 'bname', `${boss.bd.name.toUpperCase()} · ${Math.max(0, Math.ceil(boss.hp / boss.max * 100))}%${boss.heat > 0 ? ' · OVERHEATED ×2' : ''}`); }
}
function refreshLoadout() {
  $('hPrim').innerHTML = PRIMARY.map((w, i) => { const l = P.prim[i]; return `<div class="pw ${i === P.active ? 'on' : ''} ${l ? '' : 'locked'}" style="--c:${w.color}"><div class="nm">${w.name}</div><div class="k">[${i + 1}] ${l ? 'Lv ' + l : 'locked'}</div><div class="pips">${Array.from({ length: 12 }, (_, k) => `<i class="${k < l ? 'f' : ''}"></i>`).join('')}</div></div>`; }).join('');
  $('hSec').innerHTML = SECONDARY.map((w, i) => !P.sec[i] ? '' : `<div class="slot ${P.sec[i] ? 'own' : ''} ${P.sec[i] >= 7 ? 'evo' : ''}" style="--c:${w.color}" title="${P.sec[i] >= 7 ? w.evoName : w.name}">${w.abbr}${P.sec[i] ? `<span class="l">${P.sec[i] >= 7 ? 'EVO' : P.sec[i]}</span>` : ''}</div>`).join('');
  $('hPas').innerHTML = PASSIVE.map((w, i) => !P.pas[i] ? '' : `<div class="slot ${P.pas[i] ? 'own' : ''}" style="--c:${w.color}" title="${w.name}">${w.abbr}${P.pas[i] ? `<span class="l">${P.pas[i]}</span>` : ''}</div>`).join('');
}
let bannerTO = 0;
function banner(html, cls = '', dur = 2600) { const b = $('banner'); b.innerHTML = html; b.className = 'show ' + cls; b.dataset.big = '1'; clearTimeout(bannerTO); bannerTO = setTimeout(() => { b.className = cls; b.dataset.big = '0'; }, dur); }
let toastTO = 0;
function toast(msg, big = false) { if (G.state === 'title') return; const b = $('toast'); b.textContent = msg; b.className = 'show' + (big ? ' big' : ''); clearTimeout(toastTO); toastTO = setTimeout(() => b.className = '', big ? 1700 : 1300); }
let sayTO = 0;
function say(who, text) { $('sayWho').textContent = who.toUpperCase(); $('sayTxt').textContent = text; $('say').className = 'panel show'; clearTimeout(sayTO); sayTO = setTimeout(() => $('say').className = 'panel', 3400); }
function flashFx(a = .6, ms = 400) { if (G.calm) a *= .25; const f = $('flash'); f.style.transition = 'none'; f.style.opacity = a; requestAnimationFrame(() => { f.style.transition = `opacity ${ms}ms ease-out`; f.style.opacity = 0; }); }
const DN = [], dmgLayer = $('dmg'); for (let i = 0; i < 60; i++) { const b = document.createElement('b'); b.style.display = 'none'; dmgLayer.appendChild(b); DN.push({ el: b, life: 0, pos: new V3() }); }
let dnI = 0, dnBudget = 0;
function dmgNum(pos, v, crit, key) {
  if (key && key._dn && key._dn.key === key && key._dn.life > .25) { const d = key._dn; d.v += v; d.life = .7; d.el.textContent = Math.round(d.v); if (crit && d.el.className !== 'c') d.el.className = 'c'; return; }
  if (v < 1 || (dnBudget <= 0 && !crit)) return; dnBudget--; const d = DN[dnI]; dnI = (dnI + 1) % DN.length; d.life = .7; d.pos.copy(pos); d.pos.x += rand(-.8, .8); d.pos.y += 1; d.el.textContent = Math.round(v); d.el.className = crit ? 'c' : ''; d.el.style.display = 'block'; d.v = v; d.key = key || null; if (key) key._dn = d; }
function updDN(dt) {
  dnBudget = Math.min(6, dnBudget + dt * 40);
  for (const d of DN) {
    if (d.life <= 0) continue; d.life -= dt; d.pos.y += dt * 3; tmp.copy(d.pos).project(camera);
    if (d.life <= 0 || tmp.z > 1) { d.el.style.display = 'none'; d.life = 0; continue; }
    d.el.style.transform = `translate(${(tmp.x * .5 + .5) * innerWidth}px,${(-tmp.y * .5 + .5) * innerHeight}px) translate(-50%,-50%) scale(${.8 + d.life * .5})`; d.el.style.opacity = Math.min(1, d.life * 3);
  }
}
function showScreen(id) { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === id); }

/* ---------------- level-up cards ---------------- */
let upOpts = [];
function options(n = 3) {
  const pool = [];
  PRIMARY.forEach((w, i) => { if (P.prim[i] < w.max) pool.push({ k: 'prim', i, wt: P.prim[i] ? 3 : 1.3 }); });
  SECONDARY.forEach((w, i) => { if (P.sec[i] < 6) pool.push({ k: 'sec', i, wt: P.sec[i] ? 2.8 : 1 }); });
  PASSIVE.forEach((w, i) => { if (P.pas[i] < 4) pool.push({ k: 'pas', i, wt: P.pas[i] ? 2 : 1.1 }); });
  const out = [];
  SECONDARY.forEach((w, i) => { if (P.sec[i] === 6 && P.pas[w.evo] >= 2 && out.length < n) out.push({ k: 'evo', i }); });
  while (out.length < n && pool.length) { let tot = pool.reduce((a, b) => a + b.wt, 0), r = Math.random() * tot, j = 0; for (; j < pool.length - 1; j++) { r -= pool[j].wt; if (r <= 0) break; } out.push(pool.splice(j, 1)[0]); }
  const hasPrim = out.some(o => o.k === 'prim'), primLeft = PRIMARY.map((w, i) => i).filter(i => P.prim[i] < 12);
  if (hasPrim || !primLeft.length) G.noPrimN = 0; else if (++G.noPrimN >= 3 && out.length) { out[out.length - 1] = { k: 'prim', i: P.prim[P.active] < 12 ? P.active : primLeft[0] }; G.noPrimN = 0; }
  if (!out.length) out.push({ k: 'heal' });
  return out;
}
function openUp(title) {
  if (G.state !== 'up') { G.resume = G.state; G.state = 'up'; }
  $('upTitle').textContent = title || (G.afterUp ? 'Boss cache' : 'Level up!');
  $('upSub').textContent = G.pending > 1 ? `Choose an upgrade · ${G.pending} picks left` : 'Choose an upgrade';
  upOpts = options(3); renderCards(); showScreen('scrUp'); SND.play('level');
}
function renderCards() {
  $('bReroll').textContent = `Reroll (${G.rerolls})`; $('bReroll').disabled = G.rerolls <= 0;
  $('upCards').innerHTML = upOpts.map((o, n) => {
    if (o.k === 'heal') return `<button class="up" data-n="${n}" style="--c:#59ffa0;--i:${n}"><span class="key">[${n + 1}]</span><div class="badge">+</div><div class="kind">EVERYTHING MAXED</div><div class="nm">Full repair</div><div class="ds">Restore all hull and gain 5,000 points.</div></button>`;
    if (o.k === 'evo') { const w = SECONDARY[o.i]; return `<button class="up evo" data-n="${n}" style="--c:#ffd23d;--i:${n}"><span class="key">[${n + 1}]</span><span class="new" style="background:#ffd23d">EVOLUTION</span><div class="badge">${w.abbr}</div><div class="kind">${w.name.toUpperCase()} EVOLVES</div><div class="nm">${w.evoName}</div><div class="lvl">Lv 6 → EVO</div><div class="ds">+80% damage, more projectiles, bigger area and faster recharge.</div></button>`; }
    const def = o.k === 'prim' ? PRIMARY[o.i] : o.k === 'sec' ? SECONDARY[o.i] : PASSIVE[o.i];
    const cur = o.k === 'prim' ? P.prim[o.i] : o.k === 'sec' ? P.sec[o.i] : P.pas[o.i], nx = cur + 1;
    const info = o.k === 'pas' ? def.info(nx) : def.info(def.stat(nx));
    const kind = (o.k === 'prim' ? 'PRIMARY WEAPON' : o.k === 'sec' ? 'SECONDARY WEAPON' : 'PASSIVE') + (o.k === 'pas' && SECONDARY.some((w, j) => w.evo === o.i && P.sec[j] >= 4 && P.sec[j] < 7) ? ' · EVO KEY' : '');
    return `<button class="up" data-n="${n}" style="--c:${def.color};--i:${n}"><span class="key">[${n + 1}]</span>${cur ? '' : '<span class="new">NEW</span>'}<div class="badge">${def.abbr}</div><div class="kind">${kind}</div><div class="nm">${def.name}</div><div class="lvl">${cur ? `Lv ${cur} → ${nx}` : 'Unlock'} <span style="opacity:.6">/ ${def.max}</span></div><div class="ds">${cur ? '' : def.blurb + '<br>'}${info}</div></button>`;
  }).join('');
}
function choose(n) {
  const o = upOpts[n]; if (!o || G.state !== 'up') return;
  if (o.k === 'prim') { const was = P.prim[o.i]; P.prim[o.i]++; if (!was) toast(`${PRIMARY[o.i].name} unlocked · press ${o.i + 1}`); }
  else if (o.k === 'sec') P.sec[o.i]++;
  else if (o.k === 'evo') { P.sec[o.i] = 7; G.evoName = SECONDARY[o.i].evoName; }
  else if (o.k === 'pas') { P.pas[o.i]++; if (o.i === 2) P.hp += 25; recompute(); }
  else { P.hp = P.maxHp; addScore(5000); }
  G.pending = Math.max(0, G.pending - 1); SND.play('select'); refreshLoadout();
  if (G.pending > 0) { upOpts = options(3); renderCards(); $('upSub').textContent = G.pending > 1 ? `Choose an upgrade · ${G.pending} picks left` : 'Choose an upgrade'; return; }
  showScreen(null);
  if (G.afterUp) { G.afterUp = null; nextStage(); }
  else { G.state = G.resume || 'play'; G.resume = null; G.ramp = 0; P.inv = Math.max(P.inv, .75); if (G.evoName) { const nm = G.evoName; G.evoName = null; G.slowT = .9; G.hitstop = .08; banner(`<div class="k">WEAPON EVOLVED</div><h2>${nm}</h2>`, 'evo', 2200); ringFx(P.pos, 12, 0xffd23d, .7, 1.2, 3); ringFx(P.pos, 7, 0xffffff, .4, .8, 2); flash(P.pos, 6, 0xffd23d, .3); G.shipGlow = 1.4; for (const e of eShots) if (e.pos.distanceTo(P.pos) < 28) { burst(e.pos, 2, [3, 2.4, .6], 8, .3, .4); e.life = 0; } SND.play('level'); kaiT = 0; say('Kai', pick(KAI.evo)); } }
}
$('upCards').addEventListener('click', e => { const b = e.target.closest('.up'); if (b) choose(+b.dataset.n); });
// 3D tilt: cards lean toward the pointer
$('upCards').addEventListener('pointermove', e => { const b = e.target.closest('.up'); if (!b || innerWidth < 760) return; const r = b.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; b.style.transform = `rotateX(${(-y * 16).toFixed(1)}deg) rotateY(${(x * 18).toFixed(1)}deg) translateY(-8px) translateZ(34px) scale(1.03)`; });
$('upCards').addEventListener('pointerout', e => { const b = e.target.closest('.up'); if (b && !b.contains(e.relatedTarget)) b.style.transform = ''; });
$('bReroll').onclick = () => { if (G.rerolls > 0) { G.rerolls--; upOpts = options(3); renderCards(); SND.play('select'); } };

/* ============================================================ flow */
function snapshot() { return { loop: G.loop, bomb: P.bomb, si: G.si, lvl: P.lvl, xp: P.xp, prim: [...P.prim], sec: [...P.sec], pas: [...P.pas], score: P.score, active: P.active }; }
function restore(s) { resetPlayer(); Object.assign(P, { lvl: s.lvl, xp: s.xp, prim: [...s.prim], sec: SECONDARY.map((_, i) => s.sec[i] || 0), pas: PASSIVE.map((_, i) => s.pas[i] || 0), score: s.score, active: s.active || 0, bomb: s.bomb || 0 }); G.loop = s.loop || 0; recompute(); P.hp = P.maxHp; }
function clearWorld() {
  for (const e of enemies) freeModel(e); enemies.length = 0; pShots.length = 0; eShots.length = 0; bits.length = 0; heals.length = 0;
  for (const h of hazards) { scene.remove(h.g); disposeTree(h.g); } hazards.length = 0;
  for (const r of dataRings) scene.remove(r.m); dataRings.length = 0;
  for (const w of wells) scene.remove(w.g); wells.length = 0; for (const n of novas) scene.remove(n.m); novas.length = 0; sweeps.length = 0; ions.length = 0; pings.length = 0; scans.length = 0; cuts.length = 0; G.echo = []; for (const g of ghosts) g.m.visible = false; ghosts.length = 0;
  sList.length = 0; dList.length = 0;
  if (boss) { scene.remove(boss.B.g); disposeTree(boss.B.g); boss = null; }
  $('bossBar').hidden = true; G.timeScale = 1; G.queue = [];
}
function startStage(si) {
  clearWorld(); G.si = si; const st = STAGES[si];
  G.envPhase = 0; loadEnv(st.envs[0]);
  P.hp = P.maxHp; P.pos.set(0, 6, 0); P.vel.set(0, 0, 0); P.inv = 1.5; P.restore = 1; G.graze = 0; P.boost = 1; P.combo = 0; G.spdMul = 1; G.goblinT = rand(30, 45); G.lvlT = 0; bladeDraw.length = 0;
  Object.assign(G, { heavyT: 0, stageT: 0, spawnT: 3.4, hazT: 9, ringT: 6, eliteT: 28, rerolls: 2, stageKills: 0, dmgTaken: 0, stageStart: performance.now(), state: 'intro', introT: 3.2 });
  G.snap = snapshot(); save.snap = G.snap; persist();
  $('hud').hidden = false; showScreen(null);
  setText(UI.stage, 'stage', `${G.loop ? `Loop ${G.loop + 1} · ` : ''}Stage ${si + 1} · ${st.name}`);
  setTimeout(() => kai('stage', true), 3400); G.bossDmg = 0; G.cine = 0; $('bars').className = '';
  if (si === 0 && !G.loop) { $('hint').className = 'panel show'; setTimeout(() => $('hint').className = 'panel', 9000); }
  banner(`<div class="k">${G.loop ? `OVERCLOCK LOOP ${G.loop + 1} · ` : ''}STAGE ${si + 1} OF 8</div><h2>${st.name}</h2><p>${st.sub}</p>`, '', 3200);
  SND.intensity = 0; G.clutched = false; G.lowT = 0; G.lowWarned = false; G.ramp = 1; G.slowT = 0; SND.startMusic(si); refreshLoadout(); setTimeout(() => prewarm(si), 60);
  const lm = /^#lineup-(\d)$/.exec(location.hash); G.lineup = !!lm;
  if (lm) { P.inv = 1e9; NEW_DEFS.filter(d => d.stage === si).forEach((d, i) => { const e = spawnEnemy(d.id, -13 + (i % 3) * 13, 11 - Math.floor(i / 3) * 6.5, -34, { beh: 'show' }); e.fire = null; e.hp = 1e9; }); }
}
function nextStage() { if (G.si >= 7) victory(); else startStage(G.si + 1); }
function showClear() {
  G.state = 'clearscreen'; SND.startMusic('win');
  const secs = Math.round((performance.now() - G.stageStart) / 1000);
  $('clTitle').textContent = `Stage ${G.si + 1} clear!`; $('clSub').textContent = `${STAGES[G.si].boss.name} defeated`;
  $('clStats').innerHTML = [[P.score.toLocaleString(), 'Score'], [G.stageKills, 'Parts destroyed'], [G.graze, 'Grazes'], [`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`, 'Time'], [Math.round(G.dmgTaken), 'Damage taken']].map(([v, k]) => `<div><b>${v}</b><span>${k}</span></div>`).join('');
  $('bNext').textContent = 'Open boss cache (2 upgrades)';
  const ratio = G.dmgTaken / P.maxHp, rank = P.restore < 1 ? 'C' : ratio < .15 ? 'S' : ratio < .45 ? 'A' : ratio < .9 ? 'B' : 'C';
  const key = `${G.loop}-${G.si}`, order = 'SABC', prev = save.ranks[key];
  const better = !prev || order.indexOf(rank) < order.indexOf(prev); if (better) save.ranks[key] = rank;
  const isBest = P.score > save.rec.best;
  save.stageRec ||= {}; const sr = save.stageRec[key] || null, dmgNow = Math.round(G.dmgTaken), recs = [];
  if (!sr || secs < sr.t) recs.push('FASTEST CLEAR'); if (!sr || dmgNow < sr.d) recs.push('LEAST DAMAGE');
  save.stageRec[key] = { t: Math.min(secs, sr ? sr.t : 1e9), d: Math.min(dmgNow, sr ? sr.d : 1e9) };
  const prevLine = sr ? `Previous best · ${Math.floor(sr.t / 60)}:${String(sr.t % 60).padStart(2, '0')} · ${sr.d} damage` : 'First clear of this stage!';
  $('clRank').innerHTML = `${rank}${better && prev ? '<span class="newbest">NEW BEST RANK</span>' : ''}${isBest ? '<span class="newbest">NEW HIGH SCORE</span>' : ''}${sr ? recs.map(r => `<span class="newbest">NEW ${r}</span>`).join('') : ''}`;
  $('clSub').textContent = `${STAGES[G.si].boss.name} defeated · longest chain ${P.maxCombo} · ${prevLine}`;
  save.rec.best = Math.max(save.rec.best, P.score); save.rec.far = Math.max(save.rec.far, G.loop * 8 + G.si + 1); save.rec.kills += G.stageKills;
  if (G.si >= 1) unlock('stealth', 'Stealth'); if (rank === 'S') unlock('rgb', 'RGB');
  save.unlocked = Math.max(save.unlocked || 0, G.si + 1); save.best = Math.max(save.best || 0, P.score); persist();
  showScreen('scrClear');
}
function gameOver() {
  G.state = 'over'; SND.stopMusic(); boom(P.pos.clone(), 2.5, 0x3ee0ff); PL.ship.visible = false; G.bsod = .8;
  save.rec.kills += G.stageKills; save.rec.best = Math.max(save.rec.best, P.score); persist();
  setTimeout(() => { $('ovInfo').textContent = `Reached stage ${G.si + 1} (${STAGES[G.si].name}) with ${P.score.toLocaleString()} points. Retry the stage with the upgrades you had when it started.\n\nTip: ${pick(TIPS)}`; $('ovInfo').style.whiteSpace = 'pre-line'; showScreen('scrOver'); }, 900);
}
function victory() {
  G.state = 'win'; save.best = Math.max(save.best || 0, P.score); save.rec.wins++; save.rec.best = Math.max(save.rec.best, P.score); unlock('gold', 'Golden'); persist();
  $('bLoop').textContent = `Overclock loop ${G.loop + 2} (keep your build)`;
  $('winStats').innerHTML = [[P.score.toLocaleString(), 'Final score'], [G.kills, 'Parts destroyed'], [P.lvl, 'Pilot level'], [(save.best || 0).toLocaleString(), 'Best score']].map(([v, k]) => `<div><b>${v}</b><span>${k}</span></div>`).join('');
  $('hud').hidden = true; showScreen('scrWin'); SND.startMusic('win');
}
function toTitle() {
  clearWorld(); G.state = 'title'; resetPlayer(); { const un = Math.min(STAGES.length - 1, save.unlocked || 0), st = STAGES[Math.floor(Math.random() * (un + 1))]; loadEnv(st.envs ? pick(st.envs) : 'keyboard'); } $('hud').hidden = true;
  $('bCont').hidden = !save.snap; if (save.snap) $('bCont').textContent = `Continue · Stage ${save.snap.si + 1}`;
  $('stList').innerHTML = STAGES.map((s, i) => `<div><b>${i + 1}</b>${s.name}${save.ranks['0-' + i] ? ` · <span style="color:#ffd23d">${save.ranks['0-' + i]}</span>` : ''}</div>`).join('');
  const r = save.rec; $('records').textContent = r.runs ? `Best ${r.best.toLocaleString()} · furthest stage ${r.far} · ${r.kills.toLocaleString()} parts destroyed · ${r.wins} wins` : 'Your records will show up here after your first run.';
  renderPaints(); renderMods(); G.loop = 0;
  showScreen('scrTitle'); SND.startMusic('title');
}
function togglePause() {
  if (G.state === 'pause') { showScreen(null); G.state = 'resume'; G.resumeT = 1.5; banner('<h2>3</h2>', '', 600); SND.startMusic(G.si, !!boss); return; }
  if (['intro', 'play', 'warn', 'boss'].includes(G.state)) { G.paused = G.state; G.state = 'pause'; showScreen('scrPause'); SND.stopMusic(); syncToggles(); renderBuild(); }
}
function renderBuild() {
  const row = (d, l, max, extra = '') => { const evo = l > max && d.evoName; return `<div class="brow" style="--c:${d.color}"><b>${d.abbr}</b><span>${evo ? d.evoName : d.name}</span><em>${evo ? 'EVO' : `Lv ${Math.min(l, max)}/${max}`}</em>${extra}</div>`; };
  const prim = PRIMARY.map((w, i) => P.prim[i] ? row(w, P.prim[i], 12) : '').join('');
  const sec = SECONDARY.map((w, i) => P.sec[i] ? row(w, P.sec[i], 6, P.sec[i] < 7 ? `<small>Evolves with ${PASSIVE[w.evo].name} Lv 2${P.sec[i] < 6 ? ' (at weapon Lv 6)' : P.pas[w.evo] >= 2 ? ' · ready!' : ''}</small>` : '') : '').join('');
  const pas = PASSIVE.map((w, i) => P.pas[i] ? row(w, P.pas[i], 4) : '').join('');
  $('pBuild').innerHTML = `<div class="bcol"><h4>Weapons</h4>${prim}${sec || '<p>No secondaries yet</p>'}</div><div class="bcol"><h4>Passives</h4>${pas || '<p>None yet</p>'}<h4>This run</h4><p>Level ${P.lvl} · ${G.kills.toLocaleString()} parts destroyed · best chain ${P.maxCombo}${G.mods.size ? ` · mods ×${scoreMul().toFixed(2)} score` : ''}</p></div>`;
}
function renderMods() {
  $('mods').innerHTML = 'Glitch mods: ' + MODS.map(m => `<button class="sec ${G.mods.has(m.id) ? 'on' : ''}" data-m="${m.id}" title="${m.desc}">${m.name} <small>×${m.mul}</small></button>`).join('') + `<span class="mmul">Score ×${scoreMul().toFixed(2)}</span>`;
}
$('mods').addEventListener('click', e => { const b = e.target.closest('button[data-m]'); if (!b) return; const id = b.dataset.m; G.mods.has(id) ? G.mods.delete(id) : G.mods.add(id); save.mods = [...G.mods]; persist(); renderMods(); SND.init(); SND.play('select'); });
function syncToggles() {
  for (const id of ['tMus', 'pMus']) $(id).textContent = `Music: ${SND.on.music ? 'on' : 'off'}`;
  for (const id of ['tSfx', 'pSfx']) $(id).textContent = `Sound: ${SND.on.sfx ? 'on' : 'off'}`;
  for (const id of ['tQ', 'pQ']) $(id).textContent = `Graphics: ${quality}`;
  $('pAuto').textContent = `Auto-fire: ${G.auto ? 'on' : 'off'}`;
  for (const id of ['tCalm', 'pCalm']) $(id).textContent = `Flashing & shake: ${G.calm ? 'reduced' : 'full'}`;
  for (const id of ['tBr', 'pBr']) { $(id).value = Math.round(G.bright * 100); $(id + 'V').textContent = Math.round(G.bright * 100) + '%'; }
}
G.vol = save.vol ?? 1; SND.vol = G.vol;
function syncVol() { for (const id of ['tVol', 'pVol']) { $(id).value = Math.round(G.vol * 100); $(id + 'V').textContent = Math.round(G.vol * 100) + '%'; } }
for (const id of ['tVol', 'pVol']) $(id).addEventListener('input', e => { G.vol = +e.target.value / 100; save.vol = G.vol; persist(); SND.vol = G.vol; if (SND.master) SND.master.gain.value = .9 * G.vol; syncVol(); });
syncVol();
for (const id of ['tBr', 'pBr']) $(id).addEventListener('input', e => { G.bright = +e.target.value / 100; save.bright = G.bright; persist(); if (env) renderer.toneMappingExposure = env.exposure * G.bright; syncToggles(); });
function setQuality(q) { quality = q; save.quality = q; persist(); pr = maxPR(); sun.castShadow = q === 'high'; bloom.strength = q === 'high' ? .42 : .36; resize(); syncToggles(); }
$('bStart').onclick = () => { if (G.state !== 'title') return; const lm = /^#lineup-(\d)$/.exec(location.hash); if (lm) { SND.init(); resetPlayer(); startStage(Math.min(7, +lm[1] - 1)); return; } SND.init(); G.kills = 0; G.loop = 0; G.seen = new Set(); resetPlayer(); save.rec.runs++; persist(); startStage(0); };
$('bCont').onclick = () => { SND.init(); if (!save.snap) return; restore(save.snap); startStage(save.snap.si); };
$('bResume').onclick = () => togglePause();
$('bRestart').onclick = () => { restore(G.snap); startStage(G.snap.si); };
$('bQuit').onclick = () => toTitle();
$('bNext').onclick = () => { G.pending += 2; G.afterUp = 'next'; G.resume = 'play'; G.state = 'up'; openUp('Boss cache'); };
$('bRetry').onclick = () => { restore(G.snap); startStage(G.snap.si); };
$('bOverQuit').onclick = () => toTitle();
$('bAgain').onclick = () => { delete save.snap; persist(); toTitle(); };
$('bLoop').onclick = () => { G.loop++; startStage(0); };
for (const id of ['tMus', 'pMus']) $(id).onclick = () => { SND.init(); SND.on.music = !SND.on.music; if (!SND.on.music) SND.stopMusic(); else if (G.state === 'title') SND.startMusic('title'); else if (G.state !== 'pause') SND.startMusic(G.si, !!boss); saveAudio(); syncToggles(); };
for (const id of ['tSfx', 'pSfx']) $(id).onclick = () => { SND.init(); SND.on.sfx = !SND.on.sfx; saveAudio(); syncToggles(); };
function saveAudio() { save.audio = { music: SND.on.music, sfx: SND.on.sfx }; persist(); }
if (save.audio) { SND.on.music = save.audio.music !== false; SND.on.sfx = save.audio.sfx !== false; }
for (const id of ['tQ', 'pQ']) $(id).onclick = () => setQuality(quality === 'high' ? 'low' : 'high');
for (const id of ['tCalm', 'pCalm']) $(id).onclick = () => { G.calm = !G.calm; save.calm = G.calm; persist(); syncToggles(); };
$('pAuto').onclick = () => { G.auto = !G.auto; save.auto = G.auto; persist(); syncToggles(); };

/* ============================================================ input */
addEventListener('keydown', e => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  keys[e.code] = true; SND.init();
  if (G.state === 'up') { const n = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 }[e.code]; if (n !== undefined) choose(n); if (e.code === 'KeyR') $('bReroll').click(); return; }
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  if (e.code === 'KeyQ') cyclePrimary(-1); if (e.code === 'KeyE') cyclePrimary(1);
  if (e.code === 'Digit1') setActive(0); if (e.code === 'Digit2') setActive(1); if (e.code === 'Digit3') setActive(2);
  if (e.code === 'KeyF') { G.auto = !G.auto; save.auto = G.auto; persist(); toast(`Auto-fire ${G.auto ? 'on' : 'off'}`); }
  if (e.code === 'KeyM') { SND.on.music = SND.on.sfx = !(SND.on.music || SND.on.sfx); if (!SND.on.music) SND.stopMusic(); else if (['intro', 'play', 'boss', 'warn'].includes(G.state)) SND.startMusic(G.si, !!boss); saveAudio(); syncToggles(); }
  if (G.state === 'title' && e.code === 'Enter') $('bStart').click();
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('pointerdown', () => SND.init(), { capture: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) { for (const k in keys) keys[k] = false; if (['intro', 'play', 'boss', 'warn', 'resume'].includes(G.state)) { if (G.state === 'resume') G.state = G.paused; togglePause(); } } });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (['intro', 'play', 'boss', 'warn'].includes(G.state)) togglePause(); });
const touch = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0, roll: false, bomb: false, boost: false };
if ('ontouchstart' in window || navigator.maxTouchPoints > 0) { $('touch').classList.add('on'); }
const stick = $('stick'), knob = $('knob');
canvas.addEventListener('pointerdown', e => {
  SND.init(); if (e.pointerType !== 'touch' || touch.active) return;
  G.touch = true; touch.active = true; touch.id = e.pointerId; touch.ox = e.clientX; touch.oy = e.clientY; touch.x = touch.y = 0;
  stick.style.display = 'block'; stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px'; knob.style.transform = '';
});
addEventListener('pointermove', e => {
  if (!touch.active || e.pointerId !== touch.id) return;
  const dx = e.clientX - touch.ox, dy = e.clientY - touch.oy, l = Math.min(50, Math.hypot(dx, dy)), a = Math.atan2(dy, dx);
  touch.x = Math.cos(a) * l / 50; touch.y = -Math.sin(a) * l / 50; knob.style.transform = `translate(${Math.cos(a) * l}px,${Math.sin(a) * l}px)`;
});
const endTouch = e => { if (e.pointerId === touch.id) { touch.active = false; touch.x = touch.y = 0; stick.style.display = 'none'; } };
addEventListener('pointerup', endTouch); addEventListener('pointercancel', endTouch);
$('tRoll').addEventListener('pointerdown', e => { e.stopPropagation(); touch.roll = true; });
$('tSwap').addEventListener('pointerdown', e => { e.stopPropagation(); cyclePrimary(1); });
$('tPause').addEventListener('pointerdown', e => { e.stopPropagation(); togglePause(); });
$('tBomb').addEventListener('pointerdown', e => { e.stopPropagation(); touch.bomb = true; });
$('tBoost').addEventListener('pointerdown', e => { e.stopPropagation(); touch.boost = true; });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('tBoost').addEventListener(ev, () => { touch.boost = false; });

/* ============================================================ loop */
const PAINTS = [
  { id: 'classic', name: 'Classic', w: 0xf5f7fb, b: 0x1f6dff, o: 0xff7b1c, req: '' },
  { id: 'stealth', name: 'Stealth', w: 0x2c313c, b: 0x5d6678, o: 0xff3355, req: 'Clear stage 2' },
  { id: 'sunset', name: 'Sunset', w: 0xffb36b, b: 0x7a2fff, o: 0xff3d7a, req: 'Hit a 100 chain' },
  { id: 'rgb', name: 'RGB', w: 0xffffff, b: 0x1f6dff, o: 0xffffff, req: 'Earn an S rank' },
  { id: 'gold', name: 'Golden', w: 0xffcf4a, b: 0x2b2f38, o: 0xfff1b0, req: 'Beat stage 8' },
  { id: 'neon', name: 'Neon', w: 0x111318, b: 0x39ff9e, o: 0xff3df0, req: 'Graze 300 bullets in a run' },
  { id: 'bubblegum', name: 'Bubblegum', w: 0xffb8e0, b: 0x7fd8ff, o: 0xffffff, req: 'Beat a boss without damage' },
];
function applyPaint(id) { const p = PAINTS.find(x => x.id === id) || PAINTS[0]; G.paint = p.id; PL.mats.white.color.set(p.w); PL.mats.blue.color.set(p.b); PL.mats.orange.color.set(p.o); PL.mats.white.metalness = p.id === 'gold' ? .9 : .2; }
function renderPaints() {
  $('paints').innerHTML = 'Ship paint: ' + PAINTS.map(p => { const ok = !p.req || save.ach[p.id]; return `<button class="sec ${G.paint === p.id ? 'on' : ''}" data-p="${p.id}" ${ok ? '' : 'disabled'} title="${ok ? p.name : 'Locked: ' + p.req}"><i style="background:#${p.w.toString(16).padStart(6, '0')}"></i>${ok ? p.name : 'Locked: ' + p.req}</button>`; }).join('');
}
$('paints').addEventListener('click', e => { const b = e.target.closest('button[data-p]'); if (!b || b.disabled) return; applyPaint(b.dataset.p); save.paint = G.paint; persist(); renderPaints(); SND.init(); SND.play('select'); });
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false); composer.setPixelRatio(pr); composer.setSize(w, h); fxPass.uniforms.uTexel.value.set(1 / (w * pr), 1 / (h * pr));
  camera.aspect = w / h; G.baseFov = w / h < 1 ? 78 : 62; camera.fov = G.baseFov; camera.updateProjectionMatrix();
  pMat.uniforms.uScale.value = h * pr / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
}
addEventListener('resize', resize);
let lastT = performance.now(), ftAcc = 0, ftN = 0;
const SIM = ['intro', 'play', 'warn', 'boss', 'bossdeath', 'cleared'];
function frame(now) {
  requestAnimationFrame(frame);
  const rdt = Math.min(.05, (now - lastT) / 1000); lastT = now;
  G.time += rdt; G.frameN = (G.frameN || 0) + 1;
  if (G.state === 'title') {
    G.speed = 40; scrollWorld(rdt); P.pos.set(0, 6 + Math.sin(G.time * 1.3) * .4, 0); P.vel.set(Math.sin(G.time * .8) * 6, 0, 0); shipVisual(rdt);
    updParticles(rdt); updateFX(rdt);
  } else if (SIM.includes(G.state)) {
    G.speed = (62 + Math.min(DL(), 12) * 2) * G.spdMul * (mod('turbo') ? 1.3 : 1);
    G.hitstop = Math.max(0, G.hitstop - rdt);
    if (G.lvlT > 0) { G.lvlT -= rdt; if (G.lvlT <= 0) { G.lvlT = 0; if (G.pending > 0 && ['play', 'boss', 'intro', 'warn'].includes(G.state)) openUp(); } }
    if (G.ramp < 1) G.ramp = Math.min(1, G.ramp + rdt * 2.4); if (G.slowT > 0) G.slowT -= rdt;
    const dt = rdt * G.timeScale * (G.hitstop > 0 ? .07 : 1) * (G.lvlT > 0 ? .3 : 1) * (G.ramp < 1 ? .3 + .7 * G.ramp : 1) * (G.slowT > 0 ? .35 : 1);
    G.motesT += dt; while (G.motesT > .02) { G.motesT -= .02; const c = MOTES[envName] || [1, 1, 1], h = envName === 'monitor' ? moteC.setHSL(Math.random(), 1, .6) : null; emit(rand(-45, 45), rand(-1, 30), rand(-160, -40), rand(-1, 1), rand(-.5, 1.5), 0, rand(1.5, 2.5), rand(.15, .45), 0, h ? h.r * 1.6 : c[0], h ? h.g * 1.6 : c[1], h ? h.b * 1.6 : c[2], .2, envName === 'aio' ? -2 : 0, 1); }
    scrollWorld(dt); buildTargets();
    if (G.state !== 'bossdeath' && G.state !== 'cleared') updatePlayer(dt); else shipVisual(dt);
    if (G.state !== 'cleared') { updateSecondaries(dt); }
    updateShots(dt); updateEnemies(dt); updateEShots(dt); updateBoss(dt); updatePickups(dt); updateHazards(dt); updateRings(dt);
    director(dt);
    if (G.state === 'bossdeath') updBossDeath(rdt);
    if (G.state === 'cleared') { G.clearT -= rdt; if (G.clearT <= 0 && !bits.length) showClear(); else if (G.clearT < -3) showClear(); }
    updParticles(dt); updateFX(dt);
  } else if (['over', 'up', 'pause', 'clearscreen', 'win'].includes(G.state)) { updParticles(rdt); updateFX(rdt); }
  if (G.state === 'resume') { const before = Math.ceil(G.resumeT * 2); G.resumeT -= rdt; const now = Math.ceil(G.resumeT * 2); if (now !== before && now > 0) banner(`<h2>${now}</h2>`, '', 600); if (G.resumeT <= 0) { G.state = G.paused; banner('<h2>GO!</h2>', '', 500); } }
  if (G.chunkQ && (rdt < .022 || G.state === 'title')) buildQueuedChunk();
  drawPools(); updateCamera(rdt); updDN(rdt); updateLens(rdt);
  if (G.state !== 'title') hud();
  composer.render();
  // adaptive resolution
  ftAcc += rdt; ftN++;
  if (ftN >= 150) { const avg = ftAcc / ftN; ftAcc = 0; ftN = 0; G.fpsLow = avg > .022 ? (G.fpsLow || 0) + 1 : 0; G.fpsHigh = avg < .0135 ? (G.fpsHigh || 0) + 1 : 0; if (G.fpsLow >= 2 && pr > .7) { G.fpsLow = 0; pr = Math.max(.7, pr - .15); resize(); } else if (G.fpsHigh >= 4 && pr < maxPR() && !boss) { G.fpsHigh = 0; pr = Math.min(maxPR(), pr + .1); resize(); } }
}

async function boot() {
  try { await Promise.race([Promise.all([document.fonts.load('700 40px "Chakra Petch"'), document.fonts.load('40px "Russo One"')]), new Promise(r => setTimeout(r, 2500))]); } catch (e) { }
  sun.castShadow = quality === 'high';
  applyPaint(G.paint); resize(); toTitle(); syncToggles();
  try { renderer.compile(scene, camera); } catch (e) { }
  $('loading').remove(); window.__rigReady = true; requestAnimationFrame(t => { lastT = t; frame(t); });
}
boot();
