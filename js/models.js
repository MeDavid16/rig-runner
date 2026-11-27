// Procedural 3D models: player ship + pilot, PC-component enemies, bosses, shared props.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const TAU = Math.PI * 2;
export const FONT = '"Chakra Petch", "Segoe UI", system-ui, sans-serif';

export const std = (color, roughness = .5, metalness = 0, o = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o });
export const phys = (color, o = {}) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: .3, metalness: .1, clearcoat: 1, clearcoatRoughness: .12, ...o });
export const glow = (color, k = 2.2, o = {}) =>
  new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: false, ...o });
export const glowAdd = (color, k = 1.5, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: false, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });

export function rbox(w, h, d, r = .2, seg = 3) {
  r = Math.max(.01, Math.min(r, Math.min(w, h, d) / 2 - .005));
  return new RoundedBoxGeometry(w, h, d, seg, r);
}
export function mk(geo, mat, x = 0, y = 0, z = 0, parent = null, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow; m.receiveShadow = shadow;
  if (parent) parent.add(m);
  return m;
}
export function cvs(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  fn(c.getContext('2d'), w, h); return c;
}
export function ctex(c, rep = [1, 1], srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8; return t;
}
export function labelTex(text, { w = 512, h = 128, size = 72, color = '#fff', weight = 700, bg = null } = {}) {
  const c = cvs(w, h, g => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    g.fillStyle = color; g.font = `${weight} ${size}px ${FONT}`;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + size * .05);
  });
  const t = ctex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
export function labelPlane(text, w, h, opts = {}, k = 1) {
  const mat = new THREE.MeshBasicMaterial({ map: labelTex(text, opts), transparent: true, depthWrite: false, toneMapped: k <= 1, color: new THREE.Color(k, k, k) });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
}
let _rb;
export function rainbowTex() {
  if (_rb) return _rb;
  const c = cvs(512, 4, (g, w, h) => { for (let x = 0; x < w; x++) { g.fillStyle = `hsl(${x / w * 360},100%,58%)`; g.fillRect(x, 0, 1, h); } });
  _rb = ctex(c); return _rb;
}
export function rainbowMat(k = 2) {
  return new THREE.MeshBasicMaterial({ map: rainbowTex(), toneMapped: false, color: new THREE.Color(k, k, k) });
}
const silver = () => std(0xdfe4ea, .2, 1);
const darkMetal = () => std(0x2b3039, .35, .8);

/* ---------------------------------------------------------------- shared props */
export function buildFan({ ring = 0x40e0ff, frame = 0x1b1f27, blade = 0xf3f5f8, k = 2.4 } = {}) {
  const g = new THREE.Group();
  const fm = std(frame, .4, .55);
  const s = 3, t = .38, d = .6;
  for (const [x, y, w, h] of [[0, s / 2 - t / 2, s, t], [0, -s / 2 + t / 2, s, t], [s / 2 - t / 2, 0, t, s], [-s / 2 + t / 2, 0, t, s]])
    mk(rbox(w, h, d, .12), fm, x, y, 0, g);
  for (const [x, y] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) mk(new THREE.CylinderGeometry(.16, .16, .62, 10).rotateX(Math.PI / 2), silver(), x * 1.25, y * 1.25, 0, g);
  const rot = new THREE.Group(); rot.name = 'rot'; g.add(rot);
  mk(new THREE.CylinderGeometry(.5, .5, .5, 28).rotateX(Math.PI / 2), std(0x2a2e36, .3, .6), 0, 0, .05, rot);
  mk(new THREE.CircleGeometry(.34, 28), glow(ring, k), 0, 0, .31, rot, false);
  const bs = new THREE.Shape();
  bs.moveTo(-.12, 0); bs.quadraticCurveTo(.55, .35, .5, 1.3); bs.quadraticCurveTo(.1, 1.36, -.28, .95); bs.quadraticCurveTo(-.2, .45, -.12, 0);
  const bgeo = new THREE.ExtrudeGeometry(bs, { depth: .05, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 1 }); bgeo.translate(0, .42, 0);
  const bm = phys(blade, { roughness: .35, transparent: true, opacity: .92 });
  for (let i = 0; i < 7; i++) { const p = new THREE.Group(); p.rotation.z = i * TAU / 7; rot.add(p); const b = mk(bgeo, bm, 0, 0, 0, p); b.rotation.y = .5; }
  const ringM = glow(ring, k);
  mk(new THREE.TorusGeometry(1.42, .07, 8, 56), ringM, 0, 0, .32, g, false);
  g.userData.rot = rot; g.userData.ringMat = ringM;
  return g;
}

export function buildRam(len = 56, spread = 0xf3f5f8, rgbMat = null) {
  const g = new THREE.Group();
  mk(new THREE.BoxGeometry(1.6, 1.6, len + 4), std(0x15171b, .5, .2), 0, .8, 0, g, false);
  for (const z of [len / 2 + 1.4, -len / 2 - 1.4]) mk(new THREE.BoxGeometry(1.8, 2.6, .9), std(0xf2f2f2, .5), 0, 1.3, z, g, false);
  mk(new THREE.BoxGeometry(.35, 9, len), std(0x1e5c3a, .6), 0, 5.6, 0, g, false);
  const sm = phys(spread, { metalness: .8, roughness: .25 });
  mk(rbox(1, 7.6, len, .3), sm, 0, 5.4, 0, g, false);
  for (let i = -3; i <= 3; i++) mk(new THREE.BoxGeometry(1.1, .18, len * .9), std(0x9aa3ad, .3, 1), 0, 5.4 + i * .9, 0, g, false);
  mk(new THREE.BoxGeometry(1.05, 1.3, len - .5), rgbMat || rainbowMat(2.2), 0, 9.75, 0, g, false);
  return g;
}

export function finStack(n, w, h, depth, gap, mat) {
  const geo = new THREE.BoxGeometry(w, h, depth);
  const im = new THREE.InstancedMesh(geo, mat, n);
  const d = new THREE.Object3D();
  for (let i = 0; i < n; i++) { d.position.set(0, 0, -i * gap); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }
  im.receiveShadow = true; return im;
}

/* ---------------------------------------------------------------- player */
/* ---------------------------------------------------------------- player ship (high detail)
 * A hand-modelled procedural jet: clearcoat car-paint with panel-line bump/roughness maps and decals,
 * canopy with frame and tinted glass, detailed pilot, twin tails, canards, intakes with turbine fans,
 * petal nozzles with shader afterburners, hardpoints, nav lights and a tail strobe.
 * Static parts are merged per material so the extra detail costs only a handful of draw calls. */
function hullMaps() {
  const W = 1024, H = 512;
  const draw = (g, bump) => {
    g.fillStyle = bump ? '#808080' : '#ffffff'; g.fillRect(0, 0, W, H);
    // panel seams (grooves)
    g.strokeStyle = bump ? '#3a3a3a' : 'rgba(40,46,58,.55)'; g.lineWidth = bump ? 3 : 1.6;
    for (const x of [96, 230, 340, 470, 600, 700, 830, 930]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    for (const y of [70, 150, 250, 330, 420]) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    for (let i = 0; i < 14; i++) { const x = 40 + (i * 157) % 940, y = 30 + (i * 89) % 450, w = 50 + (i * 37) % 90, h = 26 + (i * 23) % 50; g.strokeRect(x, y, w, h); }
    // rivets
    g.fillStyle = bump ? '#b8b8b8' : 'rgba(60,66,78,.35)';
    for (const y of [70, 150, 250, 330, 420]) for (let x = 6; x < W; x += 14) { g.beginPath(); g.arc(x, y + 7, 1.6, 0, Math.PI * 2); g.fill(); }
    if (bump) return;
    // decals (neutral tones so every paint job still works)
    g.fillStyle = 'rgba(20,24,32,.85)'; g.font = '700 34px "Chakra Petch", sans-serif'; g.fillText('KAI-01', 250, 230); g.fillText('KAI-01', 720, 230);
    g.font = '600 16px "Chakra Petch", sans-serif'; g.fillStyle = 'rgba(20,24,32,.7)'; g.fillText('RIG RUNNER · OVERCLOCK DIV.', 250, 300); g.fillText('NO STEP', 610, 380); g.fillText('RESCUE', 120, 380);
    for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? 'rgba(255,190,40,.9)' : 'rgba(20,24,32,.9)'; g.beginPath(); g.moveTo(480 + i * 18, 470); g.lineTo(498 + i * 18, 470); g.lineTo(486 + i * 18, 492); g.lineTo(468 + i * 18, 492); g.fill(); }
    // soft grime toward the edges for a used, real look
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(70,74,84,.10)'); gr.addColorStop(.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(70,74,84,.14)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  };
  const map = ctex(cvs(W, H, g => draw(g, false)));
  const bump = ctex(cvs(W, H, g => draw(g, true)), [1, 1], false);
  const rough = ctex(cvs(256, 128, g => { g.fillStyle = '#7a7a7a'; g.fillRect(0, 0, 256, 128); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${150 + (i * 13) % 80},${150 + (i * 13) % 80},${150 + (i * 13) % 80},.25)`; g.fillRect((i * 41) % 256, (i * 29) % 128, 30 + (i * 7) % 40, 14 + (i * 5) % 20); } }), [1, 1], false);
  return { map, bump, rough };
}
function screenTex() {
  return ctex(cvs(256, 128, g => {
    g.fillStyle = '#04121c'; g.fillRect(0, 0, 256, 128);
    g.strokeStyle = '#2ee8ff'; g.lineWidth = 2; g.beginPath(); g.arc(64, 64, 46, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(64, 64, 24, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(64, 64); g.lineTo(100, 34); g.stroke(); g.fillStyle = '#ff4b5c'; for (const [x, y] of [[84, 40], [44, 80], [90, 86]]) g.fillRect(x, y, 5, 5);
    g.fillStyle = '#2ee8ff'; for (let i = 0; i < 6; i++) g.fillRect(140, 18 + i * 17, 30 + ((i * 37) % 70), 8);
  }));
}
const BURNER_VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const BURNER_FS = `uniform float uT; uniform float uBoost; uniform vec3 uCol; varying vec2 vUv;
float n(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }
void main(){ float y=clamp(1.-vUv.y,0.,1.); // 0 at nozzle, 1 at tail (clamped: pow of a negative is NaN on GPUs)
  float core=pow(max(1.-y,1e-4), 1.6+(1.-uBoost)*1.2);
  float flick=.75+.25*n(vec2(floor(vUv.x*14.), floor(uT*30.)));
  float diamonds=.55+.45*pow(abs(sin((y*(5.+uBoost*3.)-uT*.6)*3.14159)), 8.)*(1.-y);
  vec3 hot=vec3(3.2,3.2,3.4), mid=uCol*2.2, tail=uCol*.6;
  vec3 c=mix(mix(tail,mid,smoothstep(.0,.6,1.-y)),hot,smoothstep(.55,1.,1.-y));
  float a=clamp(core*flick*diamonds*(.65+.5*uBoost),0.,2.);
  gl_FragColor=vec4(max(c*a,vec3(0.)),min(a,1.)); }`;
export function burnerMat(col) {
  return new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uBoost: { value: 0 }, uCol: { value: new THREE.Color(col) } }, vertexShader: BURNER_VS, fragmentShader: BURNER_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
}
function mergeStatic(root, keep) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), groups = new Map(), drop = [];
  root.traverse(o => {
    if (!o.isMesh || keep.has(o) || o.material.blending === THREE.AdditiveBlending || o.material.transparent) return;
    for (let p = o.parent; p && p !== root; p = p.parent) if (keep.has(p)) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) return;
    const mtx = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld); g.applyMatrix4(mtx);
    if (mtx.determinant() < 0) for (const k of ['position', 'normal', 'uv']) { const at = g.attributes[k], n = at.itemSize, a = at.array; for (let i = 0; i < at.count; i += 3) for (let c = 0; c < n; c++) { const t = a[(i + 1) * n + c]; a[(i + 1) * n + c] = a[(i + 2) * n + c]; a[(i + 2) * n + c] = t; } }
    if (!groups.has(o.material)) groups.set(o.material, []); groups.get(o.material).push(g); drop.push(o);
  });
  for (const o of drop) o.parent.remove(o);
  for (const [mat, gs] of groups) { const geo = mergeGeometries(gs, false); if (!geo) continue; const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; root.add(m); }
}
export function buildPlayer() {
  const ship = new THREE.Group();
  const body = new THREE.Group(); ship.add(body);
  const maps = hullMaps();
  const white = phys(0xf5f7fb, { metalness: .18, roughness: .34, clearcoat: 1, clearcoatRoughness: .05, map: maps.map, roughnessMap: maps.rough });
  const blue = phys(0x1f6dff, { metalness: .55, roughness: .3, clearcoat: 1, clearcoatRoughness: .04 });
  const orange = phys(0xff7b1c, { metalness: .25, roughness: .3, clearcoat: 1, clearcoatRoughness: .05 });
  const dark = std(0x23272f, .42, .75), gun = std(0x3a404a, .3, .9), chrome = std(0xe8edf2, .08, 1), rubber = std(0x15171b, .85, 0);
  const keep = new Set();

  // fuselage: smooth lathe with a sharper nose and a flared tail
  const prof = [[.02, 0], [.16, .12], [.3, .42], [.46, .9], [.6, 1.5], [.7, 2.1], [.76, 2.8], [.76, 3.4], [.7, 3.95], [.58, 4.4], [.5, 4.72], [.5, 4.8]].map(([r, y]) => new THREE.Vector2(r, y));
  const fus = mk(new THREE.LatheGeometry(prof, 64), white, 0, 0, -2.55, body); fus.rotation.x = Math.PI / 2; fus.scale.set(1, 1, .74);
  mk(new THREE.CircleGeometry(.5, 32), dark, 0, 0, 2.26, body);
  mk(new THREE.ConeGeometry(.17, .5, 24).rotateX(-Math.PI / 2), orange, 0, 0, -2.66, body);                       // radome tip
  mk(new THREE.CylinderGeometry(.018, .018, .7, 8).rotateX(Math.PI / 2), chrome, 0, 0, -3.15, body);                 // pitot tube
  for (const s of [1, -1]) {
    mk(rbox(.12, .24, 3.1, .05), blue, s * .71, -.05, .4, body);                                                    // side stripes
    mk(rbox(.06, .04, 1.4, .02), orange, s * .72, .11, -.4, body);
    const can = new THREE.Shape(); can.moveTo(0, 0); can.lineTo(.95, .32); can.lineTo(.95, .52); can.lineTo(0, .55); can.closePath(); // canards
    const cg = mk(new THREE.ExtrudeGeometry(can, { depth: .05, bevelEnabled: true, bevelThickness: .015, bevelSize: .02, bevelSegments: 1 }), white, s * .48, .02, -1.55, body);
    cg.rotation.set(Math.PI / 2, 0, 0); cg.scale.x = s;
    // intakes with turbine fans
    const intake = mk(rbox(.46, .52, 1.25, .12), white, s * .74, -.18, -.05, body);
    mk(rbox(.36, .4, .06, .08), rubber, s * .74, -.18, -.68, body);
    const fan = new THREE.Group(); fan.position.set(s * .74, -.18, -.6); fan.name = 'fan'; body.add(fan); keep.add(fan);
    for (let i = 0; i < 9; i++) { const b = mk(new THREE.BoxGeometry(.03, .16, .02), gun, 0, .08, 0, null); const piv = new THREE.Group(); piv.rotation.z = i / 9 * TAU; b.rotation.y = .5; piv.add(b); fan.add(piv); }
    mk(new THREE.SphereGeometry(.05, 10, 8), chrome, 0, 0, 0, fan);
    intake.scale.y = .95;
  }
  mk(rbox(.3, .2, 3.3, .09), blue, 0, -.46, .3, body);                                                               // keel
  mk(rbox(.34, .22, 2.4, .1), white, 0, .48, 1.05, body);                                                            // dorsal spine
  mk(rbox(.12, .05, 2.2, .02), blue, 0, .6, 1.05, body);
  mk(new THREE.CylinderGeometry(.012, .012, .45, 6), dark, 0, .82, .2, body);                                        // antenna
  for (const z of [-.2, .55]) mk(new THREE.BoxGeometry(.5, .012, .08), dark, 0, -.57, z, body);                     // gear doors seams

  // cockpit: tub, seat, instruments, framed canopy
  mk(new THREE.SphereGeometry(.56, 32, 16, 0, TAU, 0, Math.PI / 2), std(0x15181e, .55, .3), 0, .16, .45, body).scale.set(1, .62, 1.55);
  mk(rbox(.62, .7, .16, .06), rubber, 0, .52, 1.08, body);                                                          // seat back
  mk(rbox(.38, .3, .14, .06), rubber, 0, 1, 1.12, body);                                                             // headrest
  mk(rbox(.66, .14, .5, .05), dark, 0, .18, .95, body);
  mk(rbox(.7, .22, .26, .06), dark, 0, .4, -.32, body);                                                              // glareshield
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(.5, .2), new THREE.MeshBasicMaterial({ map: screenTex(), toneMapped: false }));
  scr.position.set(0, .48, -.18); scr.rotation.x = -.7; body.add(scr); keep.add(scr);
  const hud = new THREE.Mesh(new THREE.PlaneGeometry(.32, .2), new THREE.MeshBasicMaterial({ color: new THREE.Color(.2, 1.4, .9), transparent: true, opacity: .28, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  hud.position.set(0, .66, -.3); hud.rotation.x = -.25; body.add(hud);

  // pilot: Kai in a red hoodie with a gaming headset
  const boy = new THREE.Group(); boy.position.set(0, .3, .62); body.add(boy);
  const skin = phys(0xf2c29b, { roughness: .55, metalness: 0, clearcoat: .15, sheen: .4, sheenColor: new THREE.Color(0xffc9b0) });
  const hoodie = phys(0xe8344e, { roughness: .7, metalness: 0, clearcoat: 0, sheen: 1, sheenRoughness: .6, sheenColor: new THREE.Color(0xff8a9c) }), hair = std(0x3b2416, .62);
  mk(new THREE.CapsuleGeometry(.3, .32, 8, 18), hoodie, 0, .38, 0, boy);
  mk(new THREE.SphereGeometry(.22, 18, 12), hoodie, 0, .62, .18, boy).scale.set(1.4, .8, .9);
  for (const s of [1, -1]) { mk(new THREE.CylinderGeometry(.012, .012, .2, 6), std(0xffffff, .6), s * .07, .52, -.31, boy); mk(new THREE.SphereGeometry(.022, 8, 6), std(0xffffff, .6), s * .07, .41, -.31, boy); }
  const head = new THREE.Group(); head.position.set(0, .9, -.02); boy.add(head);
  mk(new THREE.SphereGeometry(.26, 32, 24), skin, 0, 0, 0, head);
  const eyeW = std(0xffffff, .25), eyeP = std(0x1b2a44, .2, .1), brow = std(0x3b2416, .7);
  for (const s of [1, -1]) {
    mk(new THREE.SphereGeometry(.05, 14, 10), eyeW, s * .09, .02, -.225, head).scale.set(1, 1.15, .6);
    mk(new THREE.SphereGeometry(.028, 12, 8), eyeP, s * .09, .015, -.252, head).scale.set(1, 1.2, .5);
    mk(new THREE.SphereGeometry(.009, 6, 4), glow(0xffffff, 2), s * .08 + .012, .035, -.262, head, false);
    const b = mk(new THREE.BoxGeometry(.08, .016, .02), brow, s * .09, .095, -.236, head); b.rotation.z = s * -.18;
    mk(new THREE.SphereGeometry(.05, 10, 8), skin, s * .25, .0, -.02, head).scale.set(.5, 1, .7);           // ears
  }
  mk(new THREE.SphereGeometry(.03, 10, 8), skin, 0, -.04, -.255, head);                                     // nose
  const mouth = mk(new THREE.TorusGeometry(.045, .01, 6, 16, Math.PI), std(0x8a2b2b, .6), 0, -.1, -.238, head); mouth.rotation.z = Math.PI;
  const cap = mk(new THREE.SphereGeometry(.28, 32, 16, 0, TAU, 0, Math.PI * .55), hair, 0, .02, .02, head); cap.rotation.x = .35;
  for (let i = 0; i < 9; i++) { const a = -1.4 + i * .35; const sp = mk(new THREE.ConeGeometry(.065, .26, 8), hair, Math.sin(a) * .2, .2, .1 + Math.cos(a) * .12, head); sp.rotation.set(.9, 0, -a * .5); }
  mk(new THREE.TorusGeometry(.3, .035, 10, 28, Math.PI), dark, 0, .02, 0, head);
  for (const s of [1, -1]) {
    mk(new THREE.CylinderGeometry(.12, .12, .09, 24).rotateZ(Math.PI / 2), dark, s * .29, 0, 0, head);
    mk(new THREE.CylinderGeometry(.1, .1, .02, 24).rotateZ(Math.PI / 2), std(0x111317, .9), s * .245, 0, 0, head);
    mk(new THREE.TorusGeometry(.1, .018, 8, 24).rotateY(Math.PI / 2), glow(0x2ee8ff, 3), s * .34, 0, 0, head, false);
  }
  mk(new THREE.CylinderGeometry(.015, .015, .32, 6).rotateX(1.2), dark, .27, -.12, -.12, head);
  mk(new THREE.SphereGeometry(.03, 8, 6), dark, .25, -.18, -.26, head);
  for (const s of [1, -1]) { const arm = mk(new THREE.CapsuleGeometry(.08, .34, 6, 10), hoodie, s * .26, .32, -.22, boy); arm.rotation.set(-1.15, 0, s * .25); mk(new THREE.SphereGeometry(.075, 12, 8), skin, s * .14, .16, -.45, boy); }
  mk(new THREE.CylinderGeometry(.03, .04, .3, 10), dark, 0, .04, -.45, boy); mk(new THREE.SphereGeometry(.055, 10, 8), std(0xff3344, .4), 0, .2, -.45, boy);   // control stick
  keep.add(boy);
  // canopy: tinted, iridescent glass with a frame
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x9fdcff, transparent: true, opacity: .26, roughness: .02, metalness: .2, clearcoat: 1, iridescence: .45, iridescenceIOR: 1.4, envMapIntensity: .9, depthWrite: false });
  const wind = new THREE.Mesh(new THREE.SphereGeometry(.72, 40, 20, Math.PI * .12, Math.PI * .76, 0, Math.PI * .42), glass);
  wind.position.set(0, .24, -.02); wind.rotation.y = Math.PI; wind.scale.set(1, 1.12, 1.4); body.add(wind);
  const frame = std(0x2b3039, .35, .85);
  const rib = mk(new THREE.TorusGeometry(.73, .024, 6, 40, Math.PI * .5).rotateY(Math.PI / 2), frame, 0, .24, -.02, body); rib.scale.set(1, 1.12, 1.4);   // centre rib
  const sill = mk(new THREE.TorusGeometry(.7, .03, 6, 48, Math.PI).rotateX(-Math.PI / 2), frame, 0, .44, -.02, body); sill.scale.set(1, 1, 1.4);          // canopy sill

  // wings, tails and hardpoints
  const ws = new THREE.Shape();
  ws.moveTo(.3, -.2); ws.lineTo(3.7, .9); ws.lineTo(4.05, 1.55); ws.lineTo(3.5, 1.75); ws.lineTo(.3, 1.55); ws.closePath();
  const wgeo = new THREE.ExtrudeGeometry(ws, { depth: .12, bevelEnabled: true, bevelThickness: .04, bevelSize: .05, bevelSegments: 3, curveSegments: 6 });
  const flames = [], nav = [], tips = [], fans = [], strobes = [];
  for (const s of [1, -1]) {
    const dih = new THREE.Group(); dih.rotation.z = s * .09; body.add(dih);
    const wg = new THREE.Group(); wg.scale.x = s; dih.add(wg);
    const w = mk(wgeo, white, 0, .06, .2, wg); w.rotation.x = Math.PI / 2;
    const st = mk(new THREE.BoxGeometry(2.9, .05, .26), blue, 2.05, .09, .55, wg); st.rotation.y = -.31;
    mk(new THREE.BoxGeometry(2.4, .05, .14), orange, 1.9, .09, 1.45, wg);
    const le = mk(new THREE.BoxGeometry(3.55, .045, .07), chrome, 2.05, .07, .27, wg); le.rotation.y = -.315;      // leading-edge strip
    mk(new THREE.BoxGeometry(1.3, .02, .02), dark, 3.0, .1, 1.62, wg); mk(new THREE.BoxGeometry(1.3, .02, .02), dark, 1.6, .1, 1.62, wg); // aileron + flap seams
    mk(rbox(.12, .9, 1.0, .05), orange, 3.85, .42, 1.35, wg);
    const navL = mk(new THREE.SphereGeometry(.09, 12, 8), glow(s > 0 ? 0x33ff88 : 0xff3344, 4), 4.02, .1, 1.55, wg, false); nav.push(navL); keep.add(navL);
    const tip = new THREE.Object3D(); tip.position.set(4.05, .1, 1.7); wg.add(tip); tips.push(tip);
    // hardpoint pylon + mini missile
    mk(rbox(.08, .22, .7, .03), dark, 2.4, -.12, .9, wg);
    mk(new THREE.CylinderGeometry(.09, .09, 1.1, 14).rotateX(Math.PI / 2), white, 2.4, -.3, .85, wg);
    mk(new THREE.ConeGeometry(.09, .3, 14).rotateX(-Math.PI / 2), orange, 2.4, -.3, .15, wg);
    for (let k = 0; k < 4; k++) { const fn = mk(new THREE.BoxGeometry(.01, .16, .16), dark, 2.4, -.3, 1.35, wg); fn.rotation.z = k * Math.PI / 2; fn.position.x += Math.cos(k * Math.PI / 2) * .08; fn.position.y += Math.sin(k * Math.PI / 2) * .08; }
    // engine nacelle: lathe body, intake lip, turbine, petal nozzle, glowing core
    const nac = [[.34, 0], [.4, .2], [.42, .8], [.4, 1.35], [.34, 1.6]].map(([r, y]) => new THREE.Vector2(r, y));
    const nm = mk(new THREE.LatheGeometry(nac, 40), gun, .98, -.06, .7, wg); nm.rotation.x = Math.PI / 2;
    mk(new THREE.TorusGeometry(.35, .045, 10, 32), chrome, .98, -.06, .7, wg);
    const tf = new THREE.Group(); tf.position.set(.98, -.06, .74); wg.add(tf); fans.push(tf); keep.add(tf);
    for (let i = 0; i < 12; i++) { const piv = new THREE.Group(); piv.rotation.z = i / 12 * TAU; const b = mk(new THREE.BoxGeometry(.05, .3, .02), chrome, 0, .15, 0, piv); b.rotation.y = .6; tf.add(piv); }
    mk(new THREE.ConeGeometry(.09, .2, 16).rotateX(-Math.PI / 2), chrome, 0, 0, -.05, tf);
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, p = mk(new THREE.BoxGeometry(.13, .03, .42), gun, .98 + Math.cos(a) * .31, -.06 + Math.sin(a) * .31, 2.5, wg); p.rotation.set(0, 0, a + Math.PI / 2); p.rotateX(.18); }
    mk(new THREE.TorusGeometry(.3, .035, 8, 32), chrome, .98, -.06, 2.3, wg);
    mk(new THREE.CylinderGeometry(.24, .29, .3, 28, 1, true).rotateX(Math.PI / 2), glow(0xff9a3a, 1.2, { side: THREE.BackSide }), .98, -.06, 2.42, wg, false);
    mk(new THREE.CircleGeometry(.24, 28), glow(0x9ff0ff, 2.2), .98, -.06, 2.3, wg, false);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(.27, 2.2, 24, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0), burnerMat(0x37c8ff));
    fl.position.set(.98, -.06, 3.62); wg.add(fl); flames.push(fl);
  }
  // twin canted tails with strobes
  const ts = new THREE.Shape(); ts.moveTo(0, 0); ts.lineTo(1.25, 0); ts.lineTo(1.1, .95); ts.lineTo(.55, 1.05); ts.closePath();
  const tgeo = new THREE.ExtrudeGeometry(ts, { depth: .06, bevelEnabled: true, bevelThickness: .02, bevelSize: .025, bevelSegments: 2 });
  for (const s of [1, -1]) {
    const tg = new THREE.Group(); tg.position.set(s * .42, .38, 1.05); tg.rotation.z = -s * .38; body.add(tg);
    const tl = mk(tgeo, white, 0, 0, 0, tg); tl.rotation.y = Math.PI / 2; tl.position.x = .03;
    mk(new THREE.BoxGeometry(.075, .14, .55), orange, 0, .92, .85, tg);
    mk(new THREE.BoxGeometry(.08, .04, .9), blue, 0, .5, .75, tg);
    const sb = mk(new THREE.SphereGeometry(.06, 10, 8), glow(0xffffff, 5), 0, 1.02, 1.05, tg, false); strobes.push(sb); keep.add(sb);
  }
  const cfl = new THREE.Mesh(new THREE.ConeGeometry(.36, 2.6, 24, 1, true).rotateX(Math.PI / 2), burnerMat(0x8fe9ff));
  cfl.position.set(0, 0, 3.6); body.add(cfl); flames.push(cfl);
  mergeStatic(body, keep);
  ship.scale.setScalar(1.1);
  ship.traverse(o => { if (o.isMesh && !o.material.blending && !o.material.transparent && !(o.material.isMeshBasicMaterial)) o.castShadow = true; });
  return { ship, body, flames, head, mats: { white, blue, orange }, nav, strobes, tips, fans };
}

/* ---------------------------------------------------------------- enemies */
function legs(g, xs, y, len, mat = silver(), r = .06) { for (const x of xs) mk(new THREE.CylinderGeometry(r, r, len, 6), mat, x, y, 0, g); }

export const ENEMY = {
  capacitor(v) {
    const col = { a: 0x5b3fd6, b: 0x1f8fff, c: 0x101418 }[v || 'a'] ?? 0x5b3fd6;
    const g = new THREE.Group();
    const sleeve = phys(col, { roughness: .22 });
    mk(new THREE.CylinderGeometry(1, 1, 2.4, 32), sleeve, 0, 0, 0, g);
    mk(new THREE.CylinderGeometry(1.012, 1.012, 2.25, 24, 1, true, -.45, .9), std(0xeef1f5, .35), 0, 0, 0, g);
    mk(new THREE.CylinderGeometry(.94, .94, .1, 32), silver(), 0, 1.22, 0, g);
    for (const r of [0, Math.PI / 2]) { const b = mk(new THREE.BoxGeometry(1.4, .05, .1), std(0x50555c, .5, .8), 0, 1.28, 0, g); b.rotation.y = r + .4; }
    mk(new THREE.TorusGeometry(.99, .05, 8, 40).rotateX(Math.PI / 2), std(col, .3), 0, .9, 0, g);
    mk(new THREE.CylinderGeometry(.92, .92, .12, 24), std(0x222, .8), 0, -1.24, 0, g);
    legs(g, [-.4, .4], -1.9, 1.3);
    return g;
  },
  resistor() {
    const g = new THREE.Group();
    const bm = phys(0x6fb6ff, { roughness: .35, clearcoat: .6 });
    mk(new THREE.CapsuleGeometry(.6, 1.5, 8, 22).rotateZ(Math.PI / 2), bm, 0, 0, 0, g);
    [0x8b4513, 0x111111, 0xff2d2d, 0xd4af37].forEach((c, i) => mk(new THREE.CylinderGeometry(.62, .62, .17, 22).rotateZ(Math.PI / 2), c === 0xd4af37 ? std(c, .25, 1) : phys(c, { roughness: .4 }), -.62 + i * .38 + (i === 3 ? .18 : 0), 0, 0, g));
    for (const s of [1, -1]) mk(new THREE.CylinderGeometry(.06, .06, 1.6, 6).rotateZ(Math.PI / 2), silver(), s * 2.0, 0, 0, g);
    return g;
  },
  toroid() {
    const g = new THREE.Group();
    mk(new THREE.TorusGeometry(1.1, .45, 18, 44), std(0x2f4a3c, .5, .1), 0, 0, 0, g);
    const n = 28, coil = new THREE.InstancedMesh(new THREE.TorusGeometry(.5, .075, 6, 14), std(0xd9823f, .28, 1), n);
    const d = new THREE.Object3D(), Z = new THREE.Vector3(0, 0, 1), T = new THREE.Vector3();
    for (let i = 0; i < n; i++) { const a = i / n * TAU; d.position.set(Math.cos(a) * 1.1, Math.sin(a) * 1.1, 0); T.set(-Math.sin(a), Math.cos(a), 0); d.quaternion.setFromUnitVectors(Z, T); d.updateMatrix(); coil.setMatrixAt(i, d.matrix); }
    coil.castShadow = true; g.add(coil);
    mk(new THREE.CylinderGeometry(.5, .5, .5, 20).rotateX(Math.PI / 2), glow(0xff5a2a, 1.8), 0, 0, 0, g, false);
    return g;
  },
  transistor() {
    const g = new THREE.Group();
    mk(rbox(1.7, 1.9, .75, .08), std(0x15161a, .5, .1), 0, 0, 0, g);
    const tab = mk(new THREE.BoxGeometry(1.7, 1.2, .16), std(0xcfd6de, .2, 1), 0, 1.5, -.27, g);
    mk(new THREE.CylinderGeometry(.25, .25, .2, 16).rotateX(Math.PI / 2), std(0x0, 1), 0, 1.6, -.25, g);
    legs(g, [-.55, 0, .55], -1.8, 1.7, silver(), .07);
    mk(new THREE.CircleGeometry(.18, 16), glow(0xff3a3a, 3), 0, .3, .38, g, false);
    tab.castShadow = true;
    return g;
  },
  chip() {
    const g = new THREE.Group(); const inner = new THREE.Group(); inner.rotation.x = Math.PI / 2; g.add(inner);
    mk(rbox(2.7, .45, 2.7, .08), std(0x16181d, .45, .2), 0, 0, 0, inner);
    const pins = new THREE.InstancedMesh(new THREE.BoxGeometry(.12, .07, .5), silver(), 40); const d = new THREE.Object3D(); let k = 0;
    for (let s = 0; s < 4; s++) for (let i = 0; i < 10; i++) { const o = -1.1 + i * .245; const a = s * Math.PI / 2; d.position.set(Math.cos(a) * 1.55 - Math.sin(a) * o, -.1, Math.sin(a) * 1.55 + Math.cos(a) * o); d.rotation.set(0, -a + Math.PI / 2, 0); d.updateMatrix(); pins.setMatrixAt(k++, d.matrix); }
    inner.add(pins);
    const lab = labelPlane('RX-9', 2, .7, { color: '#cfd6e0', size: 80 }); lab.rotation.x = -Math.PI / 2; lab.position.set(0, .24, .2); inner.add(lab);
    mk(new THREE.CircleGeometry(.14, 16).rotateX(-Math.PI / 2), glow(0x39ff9e, 3), -.9, .235, -.9, inner, false);
    return g;
  },
  led(v) {
    const col = { r: 0xff2b4a, g: 0x22ff88, b: 0x2a8cff }[v || 'r'] ?? 0xff2b4a;
    const g = new THREE.Group();
    const dome = new THREE.MeshPhysicalMaterial({ color: col, transparent: true, opacity: .55, roughness: .05, clearcoat: 1 });
    mk(new THREE.CylinderGeometry(.62, .62, 1.1, 24), dome, 0, 0, 0, g);
    mk(new THREE.SphereGeometry(.62, 24, 12, 0, TAU, 0, Math.PI / 2), dome, 0, .55, 0, g);
    mk(new THREE.CylinderGeometry(.72, .72, .16, 24), dome, 0, -.6, 0, g);
    mk(new THREE.SphereGeometry(.32, 16, 12), glow(col, 4), 0, .35, 0, g, false);
    legs(g, [-.25, .25], -1.4, 1.5);
    return g;
  },
  fan() { const f = buildFan({ ring: 0xff4fd8 }); f.userData = {}; f.scale.setScalar(.62); const g = new THREE.Group(); g.add(f); return g; },
  screw() {
    const g = new THREE.Group(); const inner = new THREE.Group(); inner.rotation.x = -Math.PI / 2; g.add(inner);
    const m = std(0xe4e8ee, .18, 1);
    mk(new THREE.CylinderGeometry(.95, .85, .45, 32), m, 0, 0, 0, inner);
    for (const r of [0, Math.PI / 2]) { const b = mk(new THREE.BoxGeometry(1.2, .2, .2), std(0x333, .6), 0, .2, 0, inner); b.rotation.y = r; }
    mk(new THREE.CylinderGeometry(.34, .34, 1.8, 18), m, 0, -1.1, 0, inner);
    for (let i = 0; i < 6; i++) { const t = mk(new THREE.TorusGeometry(.36, .06, 6, 18).rotateX(Math.PI / 2), m, 0, -.35 - i * .27, 0, inner); t.rotation.z = .12; }
    mk(new THREE.ConeGeometry(.34, .6, 18).rotateX(Math.PI), m, 0, -2.3, 0, inner);
    return g;
  },
  crystal() {
    const g = new THREE.Group();
    const can = mk(new THREE.CapsuleGeometry(.7, 1.5, 8, 24).rotateZ(Math.PI / 2), std(0xf1f4f8, .08, 1), 0, 0, 0, g); can.scale.z = .45;
    mk(rbox(3.3, .3, 1, .1), std(0x1b1d22, .6), 0, -.8, 0, g);
    const l = labelPlane('16.000', 1.8, .5, { color: '#3a4250', size: 84 }); l.position.set(0, 0, .33); g.add(l);
    legs(g, [-.9, .9], -1.5, 1.2);
    return g;
  },
  usb() {
    const g = new THREE.Group();
    mk(rbox(1.4, 1.0, 2.2, .3), phys(0x1d2533, { roughness: .5 }), 0, 0, 0, g);
    mk(new THREE.BoxGeometry(1.05, .45, 1.4), std(0xe3e8ee, .15, 1), 0, 0, 1.75, g);
    for (const x of [-.25, .25]) mk(new THREE.BoxGeometry(.18, .06, .22), std(0x111, .8), x, .23, 1.9, g);
    mk(new THREE.BoxGeometry(.7, .1, 1.2), glow(0x2f8bff, 2.2), 0, -.05, 1.8, g, false);
    mk(new THREE.ConeGeometry(.45, 1, 16).rotateX(-Math.PI / 2), std(0x1d2533, .6), 0, 0, -1.55, g);
    mk(new THREE.CylinderGeometry(.24, .24, 3, 10).rotateX(Math.PI / 2), std(0x2a2f38, .7), 0, 0, -3.4, g);
    return g;
  },
  cursor() {
    const g = new THREE.Group();
    const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0, -3); s.lineTo(.75, -2.3); s.lineTo(1.3, -3.5); s.lineTo(1.85, -3.25); s.lineTo(1.3, -2.05); s.lineTo(2.3, -2.05); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: .4, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 2 }); geo.center();
    mk(geo, phys(0xffffff, { roughness: .2 }), 0, 0, 0, g);
    const back = mk(geo, std(0x0b0d12, .4), 0, 0, -.18, g); back.scale.set(1.14, 1.1, 1);
    return g;
  },
  goblin() {
    const g = new THREE.Group();
    mk(new THREE.BoxGeometry(5.2, 1.5, .25), std(0x1e5c3a, .6), 0, 0, 0, g);
    mk(rbox(5, 1.25, .55, .12), std(0xffd23d, .16, 1), 0, .05, 0, g);
    mk(new THREE.BoxGeometry(5.05, .25, .6), rainbowMat(2.4), 0, .78, 0, g, false);
    for (let i = 0; i < 8; i++) mk(new THREE.BoxGeometry(.3, .35, .3), std(0xffe08a, .2, 1), -2.2 + i * .63, -.95, 0, g);
    const l = labelPlane('FREE RAM', 4, .8, { size: 84, color: '#3a2a00' }); l.position.z = .3; g.add(l);
    const l2 = labelPlane('FREE RAM', 4, .8, { size: 84, color: '#3a2a00' }); l2.position.z = -.3; l2.rotation.y = Math.PI; g.add(l2);
    mk(new THREE.TorusGeometry(3.3, .09, 8, 48), glow(0xffd23d, 3), 0, 0, 0, g, false);
    return g;
  },
  electron() {
    const g = new THREE.Group();
    mk(new THREE.SphereGeometry(.6, 20, 14), glow(0x7fd8ff, 3), 0, 0, 0, g, false);
    mk(new THREE.SphereGeometry(1.0, 20, 14), glowAdd(0x2a7bff, .6, .35), 0, 0, 0, g, false);
    const r1 = mk(new THREE.TorusGeometry(1.35, .05, 6, 48), glow(0xbaf2ff, 2.5), 0, 0, 0, g, false); r1.rotation.x = 1.1;
    const r2 = mk(new THREE.TorusGeometry(1.35, .05, 6, 48), glow(0xbaf2ff, 2.5), 0, 0, 0, g, false); r2.rotation.y = 1.1;
    return g;
  },
};

/* ---------------------------------------------------------------- bosses */
function hueLoop(mat, t, sp = .15, k = 2.4, off = 0) { mat.color.setHSL((t * sp + off) % 1, 1, .55).multiplyScalar(k); }

export const BOSS = {
  keyboard() {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    const white = phys(0xf4f6f9, { roughness: .35 });
    mk(rbox(17, 3.4, 5.6, 1.2, 4), white, 0, 0, 0, body);
    const lg = labelPlane('SPACE', 9, 2.2, { size: 96, color: '#1b2230' }); lg.position.set(0, -.2, 2.82); body.add(lg);
    for (const s of [1, -1]) mk(rbox(2.8, .45, .2, .1), glow(0xff2d55, 3.2), s * 4.6, .95, 2.78, body, false);
    mk(new THREE.BoxGeometry(1.6, 3, 1.6), std(0xff5a1f, .4), 0, -3, 0, body);
    const under = glow(0xff00ff, 2.4);
    mk(rbox(17.8, .4, 6.3, .2), under, 0, -1.9, 0, body, false);
    const orbit = new THREE.Group(); g.add(orbit);
    const hits = [{ obj: body, r: 7.6 }];
    ['W', 'A', 'S', 'D'].forEach((ch, i) => {
      const k = new THREE.Group(); const a = i / 4 * TAU; k.position.set(Math.cos(a) * 12, Math.sin(a) * 7, 0); orbit.add(k);
      mk(rbox(3.6, 3.6, 2.6, .7), white, 0, 0, 0, k);
      const l = labelPlane(ch, 2.2, 2.2, { w: 128, h: 128, size: 96, color: '#ff4f9a' }, 2); l.position.z = 1.32; k.add(l);
      mk(rbox(3.9, 3.9, .3, .1), glow(0x34e6ff, 2.2), 0, 0, -1.4, k, false);
      hits.push({ obj: k, r: 2.6 });
    });
    return { g, hits, update(t, ph) {
      orbit.rotation.z = t * (.8 + ph * .45);
      orbit.children.forEach(k => k.rotation.z = -orbit.rotation.z);
      hueLoop(under, t, .2);
      body.rotation.x = Math.sin(t * .8) * .08; body.rotation.y = Math.sin(t * .5) * .16;
    } };
  },
  aio() {
    const g = new THREE.Group(), core = new THREE.Group(); g.add(core);
    mk(new THREE.CylinderGeometry(4.6, 4.6, 3.2, 56).rotateX(Math.PI / 2), phys(0x14161b, { metalness: .4 }), 0, 0, 0, core);
    mk(new THREE.TorusGeometry(4.6, .28, 12, 64), std(0xe8edf2, .12, 1), 0, 0, 1.6, core);
    const rings = [];
    for (let i = 0; i < 8; i++) { const m = glow(0x00e5ff, 2.4); rings.push(m); mk(new THREE.TorusGeometry(3.9 - i * .42, .1, 8, 56), m, 0, 0, 1.5 - i * .3, core, false); }
    mk(new THREE.CircleGeometry(4.3, 48), new THREE.MeshPhysicalMaterial({ color: 0x223344, transparent: true, opacity: .25, roughness: .02, clearcoat: 1 }), 0, 0, 1.62, core, false);
    const arms = new THREE.Group(); g.add(arms);
    const hits = [{ obj: core, r: 5.6 }], fans = [];
    for (let i = 0; i < 3; i++) {
      const a = Math.PI / 2 + i * TAU / 3, arm = new THREE.Group(); arm.rotation.z = a; arms.add(arm);
      mk(new THREE.CylinderGeometry(.7, .7, 7, 16).rotateZ(Math.PI / 2), std(0x1a1c22, .7, .2), 7.5, 0, -.5, arm);
      const f = buildFan({ ring: [0xff3df0, 0x3dffb0, 0xffb02e][i] }); f.scale.setScalar(2.3); f.position.set(12.3, 0, 0); arm.add(f);
      fans.push(f); hits.push({ obj: f, r: 3.6 });
    }
    return { g, hits, update(t, ph) {
      arms.rotation.z = t * (.3 + ph * .22);
      fans.forEach((f, i) => { f.rotation.z = -arms.rotation.z; f.userData.rot.rotation.z += .3 + ph * .1; hueLoop(f.userData.ringMat, t, .2, 2.4, i / 3); });
      rings.forEach((m, i) => hueLoop(m, t, .25, 2.2, i * .06));
      core.rotation.z = -t * .4;
    } };
  },
  gpu() {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    mk(rbox(24, 8.6, 3.2, .8), phys(0x2b3038, { metalness: .6, roughness: .35 }), 0, 0, 0, body);
    mk(rbox(24.2, 8.8, .4, .2), std(0xc8ced6, .25, 1), 0, 0, -1.8, body);
    for (const y of [3.4, -3.4]) mk(new THREE.BoxGeometry(22, .25, .2), std(0xdfe5ec, .2, 1), 0, y, 1.62, body);
    const rgb = new THREE.MeshBasicMaterial({ map: rainbowTex().clone(), toneMapped: false, color: new THREE.Color(2.4, 2.4, 2.4) });
    rgb.map.needsUpdate = true;
    mk(new THREE.BoxGeometry(23.5, .4, .5), rgb, 0, 4.35, 1.2, body, false);
    mk(new THREE.BoxGeometry(1, 9.4, 3.6), std(0xd8dde4, .3, 1), 12.6, 0, 0, body);
    for (let i = 0; i < 3; i++) mk(new THREE.BoxGeometry(.2, 1.4, 1.1), std(0x111, .8), 13.15, 2.6 - i * 2.2, 0, body);
    mk(new THREE.BoxGeometry(12, 1, .3), glow(0xffc23a, 1.6), -2, -4.8, 0, body, false);
    const lab = labelPlane('GIGACORE 9900', 7, 1, { size: 70, color: '#e8edf2' }); lab.position.set(-7, 3.6, 1.62); body.add(lab);
    const fans = [], hits = [{ obj: body, r: 4.5 }];
    for (const x of [-7.6, 0, 7.6]) { const f = buildFan({ ring: 0x3ee8ff }); f.scale.setScalar(2.4); f.position.set(x, -.2, 1.75); body.add(f); fans.push(f); hits.push({ obj: f, r: 3.6 }); }
    return { g, hits, update(t, ph) {
      fans.forEach((f, i) => { f.userData.rot.rotation.z += .25 + ph * .15 + i * .02; hueLoop(f.userData.ringMat, t, .18, 2.4, i * .2); });
      rgb.map.offset.x = t * .3;
      body.rotation.y = Math.sin(t * .45) * .22; body.rotation.z = Math.sin(t * .6) * .06;
    } };
  },
  ram() {
    const g = new THREE.Group(), core = new THREE.Group(); g.add(core);
    mk(rbox(9, 5, 6, .6), phys(0x22252c, { metalness: .5 }), 0, 0, 0, core);
    for (let i = 0; i < 8; i++) mk(new THREE.BoxGeometry(9.4, .16, 5.8), std(0xd9dee5, .25, 1), 0, 2.7 + i * .42, 0, core);
    const lab = labelPlane('NB-X', 4.4, 1.6, { size: 100, color: '#7ff3ff' }, 2.5); lab.position.set(0, 0, 3.05); core.add(lab);
    mk(rbox(5.4, 2.4, .3, .1), glow(0x10303c, 1), 0, 0, 2.95, core, false);
    const sticks = [], hits = [{ obj: core, r: 6 }];
    const cols = [0xf3f5f8, 0x1a1d24, 0xf3f5f8, 0x1a1d24];
    [-11, -8, 8, 11].forEach((x, i) => {
      const piv = new THREE.Group(); piv.position.set(x, -5, 0); g.add(piv);
      const s = new THREE.Group(); s.position.y = 6; piv.add(s);
      mk(new THREE.BoxGeometry(.4, 11, 3.8), std(0x1e5c3a, .6), 0, 0, 0, s);
      mk(rbox(1, 10, 3.5, .25), phys(cols[i], { metalness: .8, roughness: .25 }), 0, -.2, 0, s);
      const m = glow(0xff00aa, 2.4); mk(new THREE.BoxGeometry(1.05, 1, 3.5), m, 0, 5.4, 0, s, false);
      sticks.push({ piv, m }); hits.push({ obj: s, r: 2.8 });
    });
    return { g, hits, update(t, ph) {
      sticks.forEach((s, i) => { s.piv.rotation.z = Math.sin(t * (1.2 + ph * .5) + i) * .28; hueLoop(s.m, t, .3, 2.4, i * .25); });
      core.rotation.y = Math.sin(t * .7) * .25;
    } };
  },
  io() {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    mk(rbox(21, 12.5, 1.4, .4), std(0xc9ced6, .3, .9), 0, 0, 0, body);
    const dark = std(0x16181d, .6), z = .72;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) {
      mk(new THREE.BoxGeometry(2.1, .95, .3), dark, -8 + c * 2.5, 3.6 - r * 1.5, z, body);
      mk(new THREE.BoxGeometry(1.5, .28, .32), glow(0x2a7dff, 2), -8 + c * 2.5, 3.6 - r * 1.5 + .12, z + .02, body, false);
    }
    for (let c = 0; c < 2; c++) {
      mk(new THREE.BoxGeometry(2.3, 2.1, .36), dark, -8 + c * 2.5, -2.6, z, body);
      mk(new THREE.BoxGeometry(.4, .3, .1), glow(0x33ff66, 3), -8.7 + c * 2.5, -1.75, z + .2, body, false);
      mk(new THREE.BoxGeometry(.4, .3, .1), glow(0xffaa22, 3), -7.3 + c * 2.5, -1.75, z + .2, body, false);
    }
    [0x3cd64b, 0xff6fae, 0x3aa8ff, 0xff9a2e, 0x222222].forEach((c, i) => {
      mk(new THREE.TorusGeometry(.5, .14, 10, 28), phys(c), 8, 4.5 - i * 2.1, z + .05, body);
      mk(new THREE.CircleGeometry(.36, 20), std(0x0, 1), 8, 4.5 - i * 2.1, z + .01, body, false);
    });
    const eye = new THREE.Group(); eye.position.z = .8; body.add(eye);
    mk(new THREE.TorusGeometry(2.6, .35, 16, 56), glow(0xff2a3a, 2.6), 0, 0, 0, eye, false);
    mk(new THREE.CircleGeometry(2.4, 40), std(0x07080a, .3, .5), 0, 0, -.05, eye, false);
    const pupil = mk(new THREE.SphereGeometry(.9, 20, 14), glow(0xff5a2a, 3.5), 0, 0, .3, eye, false);
    const leds = [];
    for (let i = 0; i < 10; i++) { const m = glow(0x33ff99, 3); leds.push(m); mk(new THREE.BoxGeometry(.3, .3, .1), m, -9.5 + i * 2.1, -5.6, z + .02, body, false); }
    return { g, hits: [{ obj: eye, r: 4.6 }, { obj: body, r: 7.5 }], update(t, ph, ctx) {
      pupil.position.x = THREE.MathUtils.clamp((ctx.px - g.position.x) * .08, -1.2, 1.2);
      pupil.position.y = THREE.MathUtils.clamp((ctx.py - g.position.y) * .1, -1.2, 1.2);
      leds.forEach((m, i) => m.color.setRGB(.2, 3, 1.2).multiplyScalar(((Math.sin(t * 8 + i) + 1) / 2) * .9 + .1));
      body.rotation.y = Math.sin(t * .5) * .18;
    } };
  },
  monitor() {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    mk(rbox(22, 13, 1, .35), phys(0x111318, { metalness: .3 }), 0, 0, 0, body);
    const fc = document.createElement('canvas'); fc.width = 256; fc.height = 144;
    const ft = new THREE.CanvasTexture(fc); ft.colorSpace = THREE.SRGBColorSpace; ft.minFilter = THREE.NearestFilter; ft.magFilter = THREE.NearestFilter;
    mk(new THREE.PlaneGeometry(20.8, 11.7), new THREE.MeshBasicMaterial({ map: ft, toneMapped: false, color: new THREE.Color(1.7, 1.7, 1.7) }), 0, 0, .51, body, false);
    mk(new THREE.BoxGeometry(2, 7, 1), std(0xd5dbe2, .25, 1), 0, -9, -1.4, body);
    mk(rbox(10, .6, 5, .25), std(0xd5dbe2, .25, 1), 0, -12.5, -1.4, body);
    const back = glow(0xff00ff, 2); mk(new THREE.TorusGeometry(4, .25, 8, 48), back, 0, 0, -.7, body, false);
    let acc = 0;
    return { g, hits: [{ obj: body, r: 9 }], update(t, ph, ctx) {
      body.rotation.y = Math.sin(t * .5) * .2; hueLoop(back, t, .2);
      acc += 1; if (acc % 3) return;
      const x = fc.getContext('2d'), W = 256, H = 144;
      const grd = x.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, ph >= 2 ? '#ff2a4a' : ph ? '#ff7a2a' : '#2a6bff'); grd.addColorStop(1, ph >= 2 ? '#3a0012' : '#5a1aff');
      x.fillStyle = grd; x.fillRect(0, 0, W, H);
      const lx = THREE.MathUtils.clamp((ctx.px - g.position.x) * .9, -10, 10), ly = THREE.MathUtils.clamp(-(ctx.py - g.position.y) * .9, -8, 8);
      for (const s of [-1, 1]) {
        x.fillStyle = '#fff'; x.fillRect(128 + s * 48 - 24, 40, 48, 40);
        x.fillStyle = '#111'; x.fillRect(128 + s * 48 - 8 + lx, 52 + ly, 16, 16);
        x.fillStyle = '#111'; x.save(); x.translate(128 + s * 48, 34); x.rotate(s * (.15 + ph * .15)); x.fillRect(-28, -4, 56, 8); x.restore();
      }
      x.fillStyle = '#fff';
      for (let i = 0; i < 10; i++) x.fillRect(78 + i * 10, 104 + ((i + Math.floor(t * 6)) % 2) * 6 * (1 + ph), 8, 6);
      x.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 0; y < H; y += 3) x.fillRect(0, y, W, 1);
      ft.needsUpdate = true;
    } };
  },
  cpu() {
    const g = new THREE.Group(), pkg = new THREE.Group(); pkg.rotation.x = Math.PI / 2; g.add(pkg);
    mk(rbox(15, .9, 15, .3), phys(0x1f6b45, { roughness: .4 }), 0, 0, 0, pkg);
    const pads = new THREE.InstancedMesh(new THREE.BoxGeometry(.5, .1, .5), std(0xe7b94a, .25, 1), 56); const d = new THREE.Object3D(); let k = 0;
    for (let s = 0; s < 4; s++) for (let i = 0; i < 14; i++) { const o = -6.5 + i, a = s * Math.PI / 2; d.position.set(Math.cos(a) * 7 - Math.sin(a) * o, .47, Math.sin(a) * 7 + Math.cos(a) * o); d.updateMatrix(); pads.setMatrixAt(k++, d.matrix); }
    pkg.add(pads);
    const dieC = document.createElement('canvas'); dieC.width = dieC.height = 256;
    const dx = dieC.getContext('2d'); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { dx.fillStyle = `hsl(${(i * 30 + j * 20) % 360},90%,${45 + ((i + j) % 2) * 15}%)`; dx.fillRect(i * 32 + 2, j * 32 + 2, 28, 28); }
    const dieT = new THREE.CanvasTexture(dieC); dieT.colorSpace = THREE.SRGBColorSpace;
    const dieM = new THREE.MeshBasicMaterial({ map: dieT, toneMapped: false, color: new THREE.Color(1.4, 1.4, 1.4) });
    mk(rbox(7.5, .5, 7.5, .1), dieM, 0, .6, 0, pkg, false);
    const ihs = new THREE.Group(); ihs.position.y = .95; pkg.add(ihs);
    mk(rbox(11, .9, 11, .5), std(0xd7dce3, .2, 1), 0, 0, 0, ihs);
    const lab = labelPlane('CORE PRIME', 8, 1.6, { size: 84, color: '#3a4250' }); lab.rotation.x = -Math.PI / 2; lab.position.y = .47; ihs.add(lab);
    const lab2 = labelPlane('64 CORES · 6.2 GHz', 7, .9, { size: 56, color: '#4a5260' }); lab2.rotation.x = -Math.PI / 2; lab2.position.set(0, .47, 1.6); ihs.add(lab2);
    const ring = new THREE.InstancedMesh(new THREE.CylinderGeometry(.14, .14, 1.4, 8), std(0xf0c050, .2, 1), 48);
    for (let i = 0; i < 48; i++) { const a = i / 48 * TAU; d.position.set(Math.cos(a) * 12.5, Math.sin(a) * 12.5, 0); d.rotation.set(Math.PI / 2, 0, 0); d.updateMatrix(); ring.setMatrixAt(i, d.matrix); }
    g.add(ring);
    const halo = glow(0x66ffe0, 2.2); mk(new THREE.TorusGeometry(10.8, .12, 8, 80), halo, 0, 0, 0, g, false);
    return { g, hits: [{ obj: pkg, r: 8.6 }], update(t, ph) {
      ihs.position.y += ((ph >= 1 ? 4.5 : .95) - ihs.position.y) * .04;
      dieM.color.setScalar(1.2 + (ph >= 1 ? 1.6 + Math.sin(t * 6) * .5 : 0));
      ring.rotation.z = t * (.6 + ph * .5); hueLoop(halo, t, .15);
      pkg.rotation.y = Math.sin(t * .6) * .2; pkg.rotation.z = Math.sin(t * .4) * .15;
    } };
  },
  case() {
    const g = new THREE.Group(), tower = new THREE.Group(); g.add(tower);
    mk(rbox(11, 22, 20, .8), std(0x15171c, .35, .5), 0, 0, 0, tower);
    const mesh = cvs(256, 512, (x, w, h) => { x.fillStyle = '#0d0f13'; x.fillRect(0, 0, w, h); x.fillStyle = '#2a2f38'; for (let yy = 0; yy < h; yy += 8) for (let xx = (yy / 8 % 2) * 4; xx < w; xx += 8) { x.beginPath(); x.arc(xx, yy, 2.4, 0, TAU); x.fill(); } });
    mk(new THREE.PlaneGeometry(10, 20.4), new THREE.MeshStandardMaterial({ map: ctex(mesh), transparent: true, opacity: .85, roughness: .6, metalness: .5 }), 0, 0, 10.05, tower, false);
    const fans = [];
    for (const y of [-6.4, 0, 6.4]) { const f = buildFan({ ring: 0x40e0ff }); f.scale.setScalar(2.2); f.position.set(0, y, 9.5); tower.add(f); fans.push(f); }
    const inner = new THREE.Group(); tower.add(inner);
    mk(new THREE.BoxGeometry(.4, 17, 16), std(0x1d222b, .6), -4.6, 1, -.5, inner);
    const gpuM = rainbowMat(2.4); mk(new THREE.BoxGeometry(6.5, 1.6, 12), std(0x2b3038, .4, .6), -1.4, -1.5, -1, inner); mk(new THREE.BoxGeometry(6.6, .3, 12), gpuM, -1.4, -.6, -1, inner, false);
    for (let i = 0; i < 4; i++) mk(new THREE.BoxGeometry(.5, 3.6, 4), glow(0xff3ad1, 2.2), -3.4, 5 + 0, -4 + i * .9, inner, false);
    const pumpM = glow(0x3affd0, 2.4); mk(new THREE.TorusGeometry(1.6, .25, 10, 40).rotateY(Math.PI / 2), pumpM, -3.6, 4.5, 3, inner, false);
    mk(new THREE.BoxGeometry(10, 4, 19), std(0x1a1d23, .5, .4), 0, -9, 0, inner);
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x9fd8ff, transparent: true, opacity: .16, roughness: .03, metalness: .1, clearcoat: 1 });
    mk(new THREE.PlaneGeometry(19.4, 21).rotateY(Math.PI / 2), glass, 5.55, 0, 0, tower, false);
    const topM = glow(0xff6a2a, 2.2); mk(new THREE.BoxGeometry(10.6, .3, .3), topM, 0, 11.05, 9.6, tower, false);
    return { g, hits: [{ obj: tower, r: 12 }], update(t, ph) {
      tower.rotation.y = -.55 + Math.sin(t * .4) * .35;
      fans.forEach((f, i) => { f.userData.rot.rotation.z += .3 + ph * .12; hueLoop(f.userData.ringMat, t, .2, 2.4, i * .15); });
      gpuM.map.offset.x = t * .3; hueLoop(pumpM, t, .3); hueLoop(topM, t, .1, 2.2, .5);
      tower.position.y = Math.sin(t * 1.3) * .6;
    } };
  },
};
