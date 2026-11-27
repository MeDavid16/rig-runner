// 48 stage-themed enemies: 6 per stage, tier 1 (opening) to tier 6 (mini-elite just before the boss).
import * as THREE from 'three';
import * as M from './models.js';
const { std, phys, glow, glowAdd, rbox, mk, labelPlane, TAU } = M;
const chrome = () => std(0xe8edf2, .12, 1), gold = () => std(0xf0c050, .18, 1), copper = () => std(0xd9823f, .22, 1), black = () => std(0x15171c, .45, .3);
const glass = (c = 0xdff4ff, o = .35) => new THREE.MeshPhysicalMaterial({ color: c, transparent: true, opacity: o, roughness: .04, metalness: .1, clearcoat: 1 });
function grp(...kids) { const g = new THREE.Group(); kids.forEach(k => g.add(k)); return g; }
function inst(geo, mat, pts, colors) { const im = new THREE.InstancedMesh(geo, mat, pts.length), d = new THREE.Object3D(), c = new THREE.Color(); pts.forEach((p, i) => { d.position.set(p[0], p[1], p[2]); d.rotation.set(p[3] || 0, p[4] || 0, p[5] || 0); d.scale.setScalar(p[6] || 1); d.updateMatrix(); im.setMatrixAt(i, d.matrix); if (colors) im.setColorAt(i, c.set(colors[i % colors.length])); }); im.castShadow = true; return im; }
function cable(g, len, col = 0x20242c, r = .22, z0 = -1) { mk(new THREE.CylinderGeometry(r, r, len, 10).rotateX(Math.PI / 2), phys(col, { roughness: .5 }), 0, 0, z0 - len / 2, g); }
function spinner(g, name = 'spin') { const s = new THREE.Group(); s.name = name; g.add(s); return s; }
function face(inner) { inner.rotation.x = Math.PI / 2; return inner; }   // lay a "top-up" part so its top faces the player (+z)

const B = {
  /* ---------------- Stage 1 · Keyboard */
  keycap(v) {
    const col = { a: 0x2b303b, b: 0x1f8f7a, c: 0xb5523a }[v || 'a'];
    const g = new THREE.Group();
    mk(rbox(2.6, 2.6, 1.5, .5, 3), phys(col, { roughness: .45, clearcoat: .3 }), 0, 0, 0, g);
    mk(rbox(2.1, 2.1, .2, .4, 2), phys(col, { roughness: .35 }), 0, 0, .74, g);
    const l = labelPlane('WASDQERF'[Math.random() * 8 | 0], 1.6, 1.6, { w: 128, h: 128, size: 100, color: '#e4ecf8' }); l.position.z = .86; g.add(l);
    const stem = new THREE.Group(); stem.position.z = -1.2; g.add(stem);
    mk(new THREE.BoxGeometry(.8, .22, .9), glow(0xff3355, 1.6), 0, 0, 0, stem, false); mk(new THREE.BoxGeometry(.22, .8, .9), glow(0xff3355, 1.6), 0, 0, 0, stem, false);
    mk(rbox(2.9, 2.9, .2, .1, 1), glowAdd(0xff5af0, 1.2, .55), 0, 0, -.9, g, false);
    return g;
  },
  mxswitch() {
    const g = new THREE.Group(), inner = face(new THREE.Group()); g.add(inner);
    mk(rbox(2.2, .9, 2.2, .15), black(), 0, -.45, 0, inner);
    mk(rbox(2.2, .9, 2.2, .15), glass(0x9fd8ff, .42), 0, .45, 0, inner, false);
    const st = spinner(inner, 'spinY'); mk(new THREE.BoxGeometry(.9, 1.5, .3), glow(0x2a8cff, 1.8), 0, .9, 0, st, false); mk(new THREE.BoxGeometry(.3, 1.5, .9), glow(0x2a8cff, 1.8), 0, .9, 0, st, false);
    for (let i = 0; i < 5; i++) mk(new THREE.TorusGeometry(.35, .05, 6, 18).rotateX(Math.PI / 2), chrome(), 0, -.2 + i * .14, 0, inner);
    for (const x of [-.6, .5]) mk(new THREE.CylinderGeometry(.07, .07, 1, 8), gold(), x, -1.3, .3, inner);
    mk(new THREE.CylinderGeometry(.18, .18, .6, 10), black(), 0, -1.1, 0, inner);
    return g;
  },
  spacebar() {
    const g = new THREE.Group();
    mk(rbox(7, 1.9, 1.3, .55, 3), phys(0xe9edf3, { roughness: .4 }), 0, 0, 0, g);
    const l = labelPlane('SPACE', 3.2, .8, { size: 80, color: '#2a3242' }); l.position.z = .66; g.add(l);
    for (const x of [-2.6, 2.6]) { mk(rbox(.7, .7, .9, .1), glass(0xffd0a0, .5), x, 0, -.9, g, false); mk(new THREE.BoxGeometry(.25, .25, .9), glow(0xff8a2a, 2), x, 0, -.9, g, false); }
    mk(new THREE.CylinderGeometry(.05, .05, 5.2, 8).rotateZ(Math.PI / 2), chrome(), 0, -.6, -1.3, g);
    mk(new THREE.BoxGeometry(7.2, .12, .12), glow(0x3de8ff, 2.2), 0, -1, .4, g, false);
    return g;
  },
  stabilizer() {
    const g = new THREE.Group();
    mk(new THREE.TorusGeometry(2.2, .09, 8, 40, Math.PI), chrome(), 0, -.4, 0, g).rotation.z = Math.PI;
    for (const x of [-2.2, 2.2]) { mk(rbox(1.1, 1.4, 1.1, .15), black(), x, 0, 0, g); mk(rbox(1.15, .5, 1.15, .1), glass(0xd0e8ff, .45), x, .9, 0, g, false); mk(new THREE.BoxGeometry(.4, .4, .4), glow(0xffb02e, 2), x, .9, 0, g, false); }
    const core = spinner(g); mk(new THREE.OctahedronGeometry(.8), glow(0xffd23d, 2.2), 0, 0, 0, core, false); mk(new THREE.TorusGeometry(1.1, .06, 6, 32), glow(0xffffff, 1.6), 0, 0, 0, core, false);
    return g;
  },
  keypuller() {
    const g = new THREE.Group();
    mk(new THREE.TorusGeometry(1.2, .22, 12, 36), phys(0xff3d7a, { roughness: .35 }), 0, 0, -2, g);
    for (const s of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(s * .6, 0, -1.2), new THREE.Vector3(s * .9, 0, .4), new THREE.Vector3(s * .7, 0, 1.6), new THREE.Vector3(s * .25, 0, 2.1)]);
      mk(new THREE.TubeGeometry(curve, 24, .09, 8), chrome(), 0, 0, 0, g);
      mk(new THREE.SphereGeometry(.16, 10, 8), glow(0xff3355, 2.5), s * .25, 0, 2.15, g, false);
    }
    return g;
  },
  numpad() {
    const g = new THREE.Group(), inner = face(new THREE.Group()); g.add(inner);
    mk(rbox(4.6, .7, 5.8, .3), std(0x9aa3ad, .3, .85), 0, -.4, 0, inner);
    const pts = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) pts.push([-1.3 + c * 1.3, .2, -1.95 + r * 1.3]);
    inner.add(inst(rbox(1.15, .7, 1.15, .25, 2), phys(0xffffff, { roughness: .45 }), pts, ['#2b303b', '#2b303b', '#5b46a8', '#2b303b', '#1f8f7a', '#2b303b']));
    const l = labelPlane('NUM', 1.6, .6, { size: 80, color: '#59ffa0' }, 2); l.rotation.x = -Math.PI / 2; l.position.set(0, .05, 2.6); inner.add(l);
    mk(new THREE.BoxGeometry(4.8, .15, 6), glowAdd(0x59ffa0, 1.3, .6), 0, -.82, 0, inner, false);
    return g;
  },

  /* ---------------- Stage 2 · AIO cooler */
  droplet() {
    const g = new THREE.Group();
    const prof = []; for (let i = 0; i <= 20; i++) { const t = i / 20, a = t * Math.PI; prof.push(new THREE.Vector2(Math.sin(a) * (1 - t * .55) * 1.15, -1.1 + t * 3.1 - Math.cos(a) * .2)); }
    const d = mk(new THREE.LatheGeometry(prof, 32), new THREE.MeshPhysicalMaterial({ color: 0x3ad8ff, transparent: true, opacity: .72, roughness: .02, clearcoat: 1, metalness: .05 }), 0, 0, 0, g); d.rotation.x = -Math.PI / 2;
    mk(new THREE.SphereGeometry(.45, 16, 12), glow(0x7ff0ff, 2), 0, 0, -.3, g, false);
    mk(new THREE.SphereGeometry(.18, 10, 8), glow(0xffffff, 2.5), .45, .45, .4, g, false);
    return g;
  },
  bubble() {
    const g = new THREE.Group();
    mk(new THREE.SphereGeometry(1.4, 32, 20), new THREE.MeshPhysicalMaterial({ color: 0xbff3ff, transparent: true, opacity: .22, roughness: 0, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.6 }), 0, 0, 0, g, false);
    mk(new THREE.TorusGeometry(1.38, .03, 6, 48), glowAdd(0x9ff0ff, 1.4, .5), 0, 0, 0, g, false);
    mk(new THREE.SphereGeometry(.28, 12, 8), glow(0xffffff, 2.2), -.55, .6, .9, g, false);
    mk(new THREE.SphereGeometry(.12, 8, 6), glow(0xffffff, 2), -.2, .9, .9, g, false);
    return g;
  },
  fitting() {
    const g = new THREE.Group(), s = spinner(g);
    mk(new THREE.CylinderGeometry(1.15, 1.15, .9, 6).rotateX(Math.PI / 2), chrome(), 0, 0, 0, s);
    mk(new THREE.CylinderGeometry(.75, .75, 1.2, 24).rotateX(Math.PI / 2), std(0x20242c, .3, .9), 0, 0, .9, s);
    for (let i = 0; i < 3; i++) mk(new THREE.ConeGeometry(.62, .45, 24, 1, true).rotateX(Math.PI / 2), chrome(), 0, 0, 1.4 + i * .38, s);
    mk(new THREE.TorusGeometry(.78, .12, 8, 24), black(), 0, 0, .5, s);
    mk(new THREE.CircleGeometry(.4, 20), glow(0x2ad8ff, 2), 0, 0, 2.45, s, false);
    return g;
  },
  miniRad() {
    const g = new THREE.Group();
    mk(rbox(3.6, 2.3, .9, .15), std(0x2b3039, .35, .8), 0, 0, 0, g);
    g.add(inst(new THREE.BoxGeometry(.06, 2, .85), std(0xd8dee6, .25, 1), Array.from({ length: 26 }, (_, i) => [-1.65 + i * .13, 0, .05])));
    for (const x of [-.9, .9]) { const f = M.buildFan({ ring: 0x3dffb0, k: 2 }); f.userData = {}; f.scale.setScalar(.48); f.position.set(x, 0, .5); f.getObjectByName('rot').name = 'spin'; g.add(f); }
    for (const x of [-1.6, 1.6]) mk(new THREE.CylinderGeometry(.22, .22, 1.4, 12), glass(0x9ff0ff, .5), x, 1.6, -.2, g, false);
    return g;
  },
  pumpTurret() {
    const g = new THREE.Group();
    mk(new THREE.CylinderGeometry(1.7, 1.7, 1.3, 40).rotateX(Math.PI / 2), phys(0x15171c, { metalness: .4 }), 0, 0, 0, g);
    mk(new THREE.TorusGeometry(1.7, .14, 10, 48), chrome(), 0, 0, .66, g);
    const s = spinner(g); for (let i = 0; i < 5; i++) mk(new THREE.TorusGeometry(1.4 - i * .22, .06, 6, 40), glow(new THREE.Color().setHSL(i / 5, 1, .55), 2.2), 0, 0, .6 - i * .16, s, false);
    for (const x of [-.8, .8]) mk(new THREE.CylinderGeometry(.25, .25, 1, 14), chrome(), x, 1.8, 0, g);
    mk(new THREE.SphereGeometry(.35, 14, 10), glow(0xff3df0, 2.6), 0, 0, .3, g, false);
    return g;
  },
  tubeSerpent() {
    const g = new THREE.Group(), pts = []; for (let i = 0; i <= 12; i++) pts.push(new THREE.Vector3(Math.sin(i * .9) * 1.1, Math.cos(i * .7) * .4, 2.2 - i * .75));
    const c = new THREE.CatmullRomCurve3(pts);
    mk(new THREE.TubeGeometry(c, 80, .6, 14), glass(0xcff6ff, .32), 0, 0, 0, g, false);
    mk(new THREE.TubeGeometry(c, 80, .36, 10), glow(0x2ad8ff, 1.5), 0, 0, 0, g, false);
    const head = new THREE.Group(); head.position.copy(pts[0]); g.add(head);
    mk(new THREE.CylinderGeometry(.85, .85, 1, 6).rotateX(Math.PI / 2), chrome(), 0, 0, .3, head);
    for (const x of [-.4, .4]) mk(new THREE.SphereGeometry(.18, 10, 8), glow(0xff3355, 3), x, .45, .75, head, false);
    mk(new THREE.CylinderGeometry(.7, .7, .6, 6).rotateX(Math.PI / 2), chrome(), pts[12].x, pts[12].y, pts[12].z, g);
    return g;
  },

  /* ---------------- Stage 3 · Graphics card */
  vramChip() {
    const g = new THREE.Group(), inner = face(new THREE.Group()); g.add(inner);
    mk(rbox(2.8, .45, 2.8, .08), std(0x121418, .4, .3), 0, 0, 0, inner);
    const balls = []; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) balls.push([-1.1 + i * .44, -.3, -1.1 + j * .44]);
    inner.add(inst(new THREE.SphereGeometry(.1, 8, 6), std(0xc8ced6, .2, 1), balls));
    const l = labelPlane('GDDR7', 2.2, .7, { size: 80, color: '#d6dbe3' }); l.rotation.x = -Math.PI / 2; l.position.y = .24; inner.add(l);
    mk(new THREE.BoxGeometry(2.9, .08, 2.9), glowAdd(0x5fffd0, 1, .5), 0, -.25, 0, inner, false);
    return g;
  },
  choke() {
    const g = new THREE.Group();
    mk(rbox(2.2, 2, 2.2, .25), std(0x6f767f, .32, .85), 0, 0, 0, g);
    const l = labelPlane('R47', 1.6, .8, { size: 90, color: '#eef2f6' }); l.position.z = 1.11; g.add(l);
    mk(new THREE.BoxGeometry(2.3, .3, 2.3), copper(), 0, -1.1, 0, g);
    for (const x of [-.7, .7]) mk(new THREE.BoxGeometry(.5, .3, .1), glow(0xffa53a, 2.2), x, -1.1, 1.17, g, false);
    return g;
  },
  shaderCore() {
    const g = new THREE.Group();
    mk(new THREE.CylinderGeometry(1.25, 1.25, 1.9, 6).rotateX(Math.PI / 2), glass(0x9ffff0, .25), 0, 0, 0, g, false);
    mk(new THREE.CylinderGeometry(.75, .75, 1.6, 6).rotateX(Math.PI / 2), glow(0x39ffb5, 2), 0, 0, 0, g, false);
    const s = spinner(g); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; mk(new THREE.BoxGeometry(.35, .35, .35), std(0xd8dee6, .2, 1), Math.cos(a) * 2, Math.sin(a) * 2, 0, s); }
    mk(new THREE.TorusGeometry(2, .04, 6, 48), glow(0x39ffb5, 1.6), 0, 0, 0, s, false);
    return g;
  },
  blower() {
    const g = new THREE.Group();
    mk(rbox(3, 2.4, 1.6, .3), phys(0x2b3038, { metalness: .6 }), 0, 0, 0, g);
    mk(new THREE.BoxGeometry(3.05, .25, 1.65), glow(0xff3a5a, 2.2), 0, 1.05, 0, g, false);
    mk(new THREE.CylinderGeometry(.95, .95, .2, 32).rotateX(Math.PI / 2), black(), 0, 0, .8, g);
    const s = spinner(g); s.position.z = .85;
    s.add(inst(new THREE.BoxGeometry(.06, .5, .3), std(0x15171c, .5, .2), Array.from({ length: 22 }, (_, i) => { const a = i / 22 * TAU; return [Math.cos(a) * .7, Math.sin(a) * .7, 0, 0, 0, a + .4]; })));
    mk(new THREE.CircleGeometry(.4, 24), glow(0xff3a5a, 1.8), 0, 0, .12, s, false);
    return g;
  },
  heatpipeLancer() {
    const g = new THREE.Group();
    for (const [x, y] of [[-.5, 0], [.5, 0], [0, .7]]) { mk(new THREE.CylinderGeometry(.22, .22, 4.6, 14).rotateX(Math.PI / 2), copper(), x, y, .3, g); mk(new THREE.SphereGeometry(.24, 12, 8), glow(0xffa53a, 3), x, y, 2.6, g, false); }
    g.add(inst(new THREE.BoxGeometry(2.2, 2, .07), std(0xd8dee6, .2, 1), Array.from({ length: 12 }, (_, i) => [0, .3, -1.9 + i * .16])));
    mk(new THREE.ConeGeometry(.5, 1, 12).rotateX(Math.PI / 2), glowAdd(0xff8a2a, 1.4, .6), 0, .2, 3.1, g, false);
    return g;
  },
  tensorCore() {
    const g = new THREE.Group(), s = spinner(g, 'spinY'), pts = [], cols = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) { pts.push([(i - 1) * 1.1, (j - 1) * 1.1, (k - 1) * 1.1]); cols.push(new THREE.Color().setHSL(.33 + (i + j + k) * .03, .9, .35 + ((i + j + k) % 2) * .15)); }
    s.add(inst(rbox(.92, .92, .92, .12, 2), std(0xffffff, .25, .6), pts, cols));
    mk(new THREE.SphereGeometry(.7, 16, 12), glow(0x76ff3a, 3), 0, 0, 0, s, false);
    mk(new THREE.TorusGeometry(2.4, .07, 8, 56), glow(0x76ff3a, 2), 0, 0, 0, g, false);
    return g;
  },

  /* ---------------- Stage 4 · Northbridge & RAM */
  miniDimm() {
    const g = new THREE.Group();
    mk(new THREE.BoxGeometry(4, 1.4, .14), std(0x1e5c3a, .6), 0, 0, 0, g);
    g.add(inst(rbox(.7, .55, .16, .05), std(0x121418, .4, .2), [-1.5, -.5, .5, 1.5].map(x => [x, .15, .12])));
    mk(new THREE.BoxGeometry(3.8, .28, .16), glow(0xffc23a, 1.5), 0, -.62, 0, g, false);
    mk(new THREE.BoxGeometry(4, .25, .3), M.rainbowMat(2), 0, .72, 0, g, false);
    return g;
  },
  latch() {
    const g = new THREE.Group(), s = new THREE.Shape();
    s.moveTo(-.3, -1.6); s.lineTo(.3, -1.6); s.lineTo(.3, 1); s.lineTo(1.3, 1.6); s.lineTo(1.1, 1.95); s.lineTo(-.3, 1.3); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: .9, bevelEnabled: true, bevelSize: .08, bevelThickness: .08, bevelSegments: 2 }); geo.center();
    mk(geo, phys(0xf4f6f9, { roughness: .35 }), 0, 0, 0, g);
    mk(new THREE.CylinderGeometry(.2, .2, 1.2, 12).rotateX(Math.PI / 2), chrome(), -.1, -1.2, 0, g);
    mk(new THREE.SphereGeometry(.18, 10, 8), glow(0xff3355, 3), .6, 1.15, .55, g, false);
    return g;
  },
  bitFlipper() {
    const g = new THREE.Group(), s = spinner(g);
    const z = mk(new THREE.TorusGeometry(.8, .22, 12, 36), glow(0x3de8ff, 2.4), -1.1, 0, 0, s, false); z.scale.y = 1.35;
    mk(new THREE.BoxGeometry(.42, 2.2, .42), glow(0xff3df0, 2.4), 1.1, 0, 0, s, false);
    mk(new THREE.BoxGeometry(.5, .3, .42), glow(0xff3df0, 2.4), .9, .95, 0, s, false).rotation.z = .6;
    mk(new THREE.SphereGeometry(2.1, 20, 14), glowAdd(0x8a7bff, .5, .25), 0, 0, 0, g, false);
    return g;
  },
  cacheLine() {
    const g = new THREE.Group(), cols = Array.from({ length: 8 }, (_, i) => new THREE.Color().setHSL(.55 + i * .04, 1, .55).multiplyScalar(2));
    g.add(inst(rbox(.75, .75, .75, .12, 2), new THREE.MeshBasicMaterial({ toneMapped: false }), Array.from({ length: 8 }, (_, i) => [-3.15 + i * .9, Math.sin(i) * .2, 0]), cols));
    mk(new THREE.BoxGeometry(7.6, .12, .12), chrome(), 0, -.55, 0, g); mk(new THREE.BoxGeometry(7.6, .12, .12), chrome(), 0, .55, 0, g);
    return g;
  },
  spdHub() {
    const g = new THREE.Group();
    mk(rbox(2.4, 2.4, .6, .15), std(0x121418, .4, .3), 0, 0, 0, g);
    const l = labelPlane('SPD', 1.6, .7, { size: 90, color: '#7ff3ff' }, 2); l.position.z = .32; g.add(l);
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + Math.PI / 4; const r = mk(new THREE.CylinderGeometry(.06, .06, 1.8, 8), chrome(), Math.cos(a) * 1.9, Math.sin(a) * 1.9, 0, g); r.rotation.z = a - Math.PI / 2; mk(new THREE.SphereGeometry(.2, 10, 8), glow(0x7ff3ff, 3), Math.cos(a) * 2.8, Math.sin(a) * 2.8, 0, g, false); }
    return g;
  },
  nbSentry() {
    const g = new THREE.Group();
    mk(rbox(4, 4, 1.4, .3), phys(0x1d2027, { metalness: .5 }), 0, 0, -.4, g);
    g.add(inst(new THREE.BoxGeometry(4.2, .12, 1.8), std(0xd2d8e0, .2, 1), Array.from({ length: 12 }, (_, i) => [0, -1.9 + i * .345, -.2])));
    const eye = new THREE.Group(); eye.position.z = .9; g.add(eye);
    mk(new THREE.TorusGeometry(1.1, .2, 12, 40), glow(0xff2a3a, 2.4), 0, 0, 0, eye, false);
    mk(new THREE.CircleGeometry(1, 32), std(0x07080a, .3, .5), 0, 0, -.05, eye, false);
    mk(new THREE.SphereGeometry(.42, 16, 12), glow(0xff6a2a, 3.4), 0, 0, .15, eye, false);
    return g;
  },

  /* ---------------- Stage 5 · Rear I/O */
  hdmi() {
    const g = new THREE.Group(), s = new THREE.Shape();
    s.moveTo(-1.1, .4); s.lineTo(1.1, .4); s.lineTo(1.1, -.05); s.lineTo(.8, -.4); s.lineTo(-.8, -.4); s.lineTo(-1.1, -.05); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 1.2, bevelEnabled: false }); geo.translate(0, 0, .7);
    mk(geo, chrome(), 0, 0, 0, g);
    mk(new THREE.BoxGeometry(1.6, .2, .1), glow(0xffd23d, 1.6), 0, .05, 1.92, g, false);
    mk(rbox(2.6, 1.3, 1.6, .3), phys(0x1d2533, { roughness: .5 }), 0, 0, -.2, g);
    const l = labelPlane('HDMI', 1.4, .5, { size: 80, color: '#c8d0dc' }); l.position.set(0, .66, -.2); l.rotation.x = -Math.PI / 2; g.add(l);
    cable(g, 3.5);
    return g;
  },
  rj45() {
    const g = new THREE.Group();
    mk(rbox(1.6, 1.4, 2.4, .12), glass(0xe8f4ff, .45), 0, 0, .3, g, false);
    g.add(inst(new THREE.BoxGeometry(.1, .12, 1.4), gold(), Array.from({ length: 8 }, (_, i) => [-.62 + i * .177, .58, .7])));
    const tab = mk(new THREE.BoxGeometry(.6, .1, 1.6), glass(0xe8f4ff, .6), 0, -.85, 0, g, false); tab.rotation.x = -.25;
    mk(new THREE.CylinderGeometry(.55, .4, .9, 14).rotateX(Math.PI / 2), phys(0x2f8bff), 0, 0, -1.3, g);
    cable(g, 3, 0x2f8bff, .3, -1.7);
    for (const x of [-.4, .4]) mk(new THREE.BoxGeometry(.25, .18, .05), glow(x < 0 ? 0x33ff66 : 0xffaa22, 3), x, -.4, 1.52, g, false);
    return g;
  },
  jack() {
    const g = new THREE.Group();
    const segs = [[.3, .6, chrome()], [.32, .12, black()], [.3, .5, chrome()], [.32, .12, black()], [.3, .8, chrome()]]; let z = 2.4;
    for (const [r, l, m] of segs) { mk(new THREE.CylinderGeometry(r, r, l, 18).rotateX(Math.PI / 2), m, 0, 0, z - l / 2, g); z -= l; }
    mk(new THREE.SphereGeometry(.3, 14, 10), chrome(), 0, 0, 2.4, g);
    mk(new THREE.CylinderGeometry(.6, .5, 1.6, 20).rotateX(Math.PI / 2), phys(0x3cd64b, { roughness: .4 }), 0, 0, -.5, g);
    mk(new THREE.TorusGeometry(.62, .06, 6, 24), glow(0x3cd64b, 2.4), 0, 0, .3, g, false);
    cable(g, 3, 0x20242c, .2, -1.3);
    return g;
  },
  dpPlug() {
    const g = new THREE.Group(), s = new THREE.Shape();
    s.moveTo(-1, .4); s.lineTo(1, .4); s.lineTo(1, -.4); s.lineTo(-.7, -.4); s.lineTo(-1, -.1); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 1.3, bevelEnabled: false }); geo.translate(0, 0, .6);
    mk(geo, chrome(), 0, 0, 0, g);
    mk(rbox(2.4, 1.3, 1.8, .25), phys(0x111318), 0, 0, -.3, g);
    mk(new THREE.BoxGeometry(.5, .14, 1.6), glow(0xff3355, 2.2), 0, .72, -.3, g, false);
    for (const x of [-.7, .7]) mk(new THREE.BoxGeometry(.25, .25, .25), std(0xe0e5ea, .2, 1), x, .72, .4, g);
    cable(g, 3.2);
    return g;
  },
  antenna() {
    const g = new THREE.Group(), s = spinner(g);
    mk(new THREE.CylinderGeometry(.55, .55, .8, 20).rotateX(Math.PI / 2), gold(), 0, -1.8, 0, g);
    mk(new THREE.CylinderGeometry(.32, .38, 4, 16), black(), 0, .2, 0, g);
    mk(new THREE.SphereGeometry(.38, 14, 10), glow(0x3de8ff, 3), 0, 2.3, 0, g, false);
    for (let i = 0; i < 3; i++) mk(new THREE.TorusGeometry(.9 + i * .55, .045, 6, 40, Math.PI * .7), glow(0x3de8ff, 2 - i * .4), 0, 2.3, 0, s, false).rotation.z = Math.PI * .15;
    return g;
  },
  usbHub() {
    const g = new THREE.Group();
    mk(rbox(4.4, 1.6, 2.6, .35), phys(0x2b3038, { metalness: .5 }), 0, 0, 0, g);
    for (let i = 0; i < 4; i++) { const x = -1.5 + i; mk(new THREE.BoxGeometry(.75, .4, .1), std(0x07080a, .6), x, 0, 1.31, g, false); mk(new THREE.BoxGeometry(.55, .12, .11), glow(0x2a7dff, 2.4), x, .05, 1.32, g, false); mk(new THREE.SphereGeometry(.07, 8, 6), glow(0x33ff66, 3.5), x, .55, 1.3, g, false); }
    mk(new THREE.BoxGeometry(4.5, .1, 2.7), glow(0x2a7dff, 1.6), 0, -.82, 0, g, false);
    cable(g, 3, 0x20242c, .28, -1.3);
    return g;
  },

  /* ---------------- Stage 6 · Monitor */
  roguePixel() {
    const g = new THREE.Group();
    mk(rbox(2.2, 2.2, 2.2, .2), glass(0x202436, .35), 0, 0, 0, g, false);
    [0xff2a55, 0x2aff7a, 0x2a7dff].forEach((c, i) => mk(new THREE.BoxGeometry(.5, 1.8, .5), glow(c, 2.4), -.65 + i * .65, 0, 0, g, false));
    return g;
  },
  deadPixel() {
    const g = new THREE.Group(), s = spinner(g);
    mk(rbox(2.3, 2.3, 2.3, .12), phys(0x050506, { roughness: .2 }), 0, 0, 0, g);
    [[0xff00ff, .5], [0x00ffa0, -.4], [0x00e5ff, .1]].forEach(([c, y], i) => mk(new THREE.BoxGeometry(2.8, .2, .2), glow(c, 2.2), (i - 1) * .4, y, 1.2, s, false));
    return g;
  },
  popup() {
    const g = new THREE.Group();
    const c = M.cvs(256, 180, (x, w, h) => { x.fillStyle = '#f6f8fc'; x.fillRect(0, 0, w, h); x.fillStyle = '#ff4fa8'; x.fillRect(0, 0, w, 30); x.fillStyle = '#fff'; x.font = `700 17px ${M.FONT}`; x.fillText('YOU WON A PRIZE!!', 10, 21); x.fillStyle = '#ff3355'; x.fillRect(w - 28, 4, 22, 22); x.fillStyle = '#fff'; x.fillText('X', w - 22, 21); x.fillStyle = '#1f2a3a'; x.font = `700 26px ${M.FONT}`; x.fillText('CLICK HERE', 40, 100); x.fillStyle = '#ffd23d'; x.fillRect(60, 125, 136, 34); x.fillStyle = '#1f2a3a'; x.font = `700 18px ${M.FONT}`; x.fillText('FREE RGB', 88, 148); });
    mk(rbox(4.2, 3, .3, .1), std(0xc8ced8, .4, .2), 0, 0, -.18, g);
    mk(new THREE.PlaneGeometry(4, 2.8), new THREE.MeshBasicMaterial({ map: M.ctex(c), toneMapped: false, color: new THREE.Color(.95, .95, .95) }), 0, 0, 0, g, false);
    mk(new THREE.PlaneGeometry(4.6, 3.4), glowAdd(0xff4fa8, .8, .35), 0, 0, -.35, g, false);
    return g;
  },
  spinnerRing() {
    const g = new THREE.Group(), s = spinner(g);
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; mk(new THREE.SphereGeometry(.22 + i * .025, 12, 8), glow(0xffffff, .5 + i * .25), Math.cos(a) * 1.6, Math.sin(a) * 1.6, 0, s, false); }
    mk(new THREE.TorusGeometry(1.6, .05, 6, 48), glowAdd(0x8a7bff, 1, .5), 0, 0, 0, g, false);
    mk(new THREE.SphereGeometry(.5, 16, 12), phys(0x1f2a3a), 0, 0, 0, g);
    return g;
  },
  folder() {
    const g = new THREE.Group();
    const back = new THREE.Shape(); back.moveTo(-1.8, -1.2); back.lineTo(1.8, -1.2); back.lineTo(1.8, 1.1); back.lineTo(-.2, 1.1); back.lineTo(-.5, 1.5); back.lineTo(-1.8, 1.5); back.closePath();
    mk(new THREE.ExtrudeGeometry(back, { depth: .2, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 1 }), phys(0xe8a52a, { roughness: .4 }), 0, 0, -.3, g);
    mk(new THREE.BoxGeometry(3, 2.2, .05), std(0xffffff, .6), .1, .2, 0, g);
    const f = mk(rbox(3.7, 2.2, .2, .08), phys(0xffc542, { roughness: .4 }), 0, -.15, .2, g); f.rotation.x = -.18;
    mk(new THREE.BoxGeometry(3.8, .12, .1), glow(0xffd23d, 1.6), 0, -1.25, .3, g, false);
    return g;
  },
  bsodPanel() {
    const g = new THREE.Group();
    mk(rbox(4.6, 3.2, .4, .12), phys(0x101318, { metalness: .4 }), 0, 0, -.1, g);
    const c = M.cvs(256, 176, (x, w, h) => { x.fillStyle = '#1f5fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = `600 64px ${M.FONT}`; x.fillText(':(', 20, 80); x.font = `600 14px ${M.FONT}`; x.fillText('Your enemy ran into a problem', 20, 120); x.fillText('and wants to restart YOU.', 20, 140); x.fillText('0% complete', 20, 162); });
    mk(new THREE.PlaneGeometry(4.3, 2.95), new THREE.MeshBasicMaterial({ map: M.ctex(c), toneMapped: false, color: new THREE.Color(1.3, 1.3, 1.3) }), 0, 0, .11, g, false);
    mk(new THREE.TorusGeometry(2.9, .08, 6, 48), glow(0x2a6bff, 2.2), 0, 0, -.3, g, false);
    return g;
  },

  /* ---------------- Stage 7 · CPU */
  nanoFet() {
    const g = new THREE.Group(), inner = face(new THREE.Group()); g.add(inner);
    mk(rbox(2.8, .4, 2, .08), std(0x9aa6b8, .3, .8), 0, -.3, 0, inner);
    for (let i = 0; i < 3; i++) mk(rbox(.25, 1, 1.8, .05), std(0xc89bff, .25, .6), -.6 + i * .6, .3, 0, inner);
    mk(rbox(2.4, .5, .5, .08), gold(), 0, .7, 0, inner);
    mk(new THREE.BoxGeometry(2.5, .08, .6), glow(0x66ffe0, 2), 0, .98, 0, inner, false);
    return g;
  },
  photon() {
    const g = new THREE.Group();
    mk(new THREE.SphereGeometry(.7, 16, 12), glow(0xfff6b0, 3), 0, 0, 0, g, false);
    mk(new THREE.CapsuleGeometry(.45, 4, 4, 12).rotateX(Math.PI / 2), glowAdd(0xffd23d, 1.2, .5), 0, 0, -2.2, g, false);
    mk(new THREE.SphereGeometry(1.2, 16, 12), glowAdd(0xffd23d, .7, .3), 0, 0, 0, g, false);
    return g;
  },
  alu() {
    const g = new THREE.Group();
    mk(rbox(2.6, 2.6, 2.6, .3), std(0xf0c050, .2, 1), 0, 0, 0, g);
    [['+', 0, 0, 1.31, 0], ['×', 1.31, 0, 0, Math.PI / 2], ['÷', -1.31, 0, 0, -Math.PI / 2], ['−', 0, 0, -1.31, Math.PI]].forEach(([ch, x, y, z, ry]) => { const l = labelPlane(ch, 1.8, 1.8, { w: 128, h: 128, size: 110, color: '#3a2a00' }); l.position.set(x, y, z); l.rotation.y = ry; g.add(l); });
    mk(new THREE.BoxGeometry(2.9, .14, 2.9), glow(0xffd23d, 2), 0, 0, 0, g, false);
    return g;
  },
  threadWeaver() {
    const g = new THREE.Group(), s = spinner(g, 'spinY'), a = [], b = [], rungs = [];
    for (let i = 0; i < 16; i++) { const t = i * .45, y = -2.6 + i * .35; a.push([Math.cos(t) * 1, y, Math.sin(t) * 1]); b.push([Math.cos(t + Math.PI), y, Math.sin(t + Math.PI)]); if (i % 2 === 0) rungs.push([0, y, 0, 0, -t, 0]); }
    s.add(inst(new THREE.SphereGeometry(.22, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false, color: new THREE.Color(2.6, .6, 2.4) }), a));
    s.add(inst(new THREE.SphereGeometry(.22, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false, color: new THREE.Color(.5, 2.4, 2.6) }), b));
    s.add(inst(new THREE.BoxGeometry(2, .06, .06), std(0xe8edf2, .2, 1), rungs));
    return g;
  },
  branchPredictor() {
    const g = new THREE.Group();
    mk(new THREE.IcosahedronGeometry(.8, 1), phys(0x2b3040, { metalness: .6 }), 0, 0, 0, g);
    mk(new THREE.IcosahedronGeometry(.5, 0), glow(0xff8a2a, 2.6), 0, 0, .3, g, false);
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + Math.PI / 2, arm = new THREE.Group(); arm.rotation.z = a; g.add(arm); mk(new THREE.CylinderGeometry(.12, .12, 1.6, 10).rotateZ(Math.PI / 2), chrome(), 1.4, 0, 0, arm); mk(new THREE.ConeGeometry(.38, .8, 16).rotateZ(-Math.PI / 2), glow(0xff8a2a, 2.2), 2.4, 0, 0, arm, false); }
    return g;
  },
  coreSentinel() {
    const g = new THREE.Group();
    mk(rbox(4.4, 4.4, .6, .2), phys(0x1f6b45, { roughness: .4 }), 0, 0, -.2, g);
    mk(rbox(3.4, 3.4, .5, .15), std(0xb7c0cf, .1, 1), 0, 0, .15, g);
    g.add(inst(new THREE.BoxGeometry(.7, .7, .1), new THREE.MeshBasicMaterial({ toneMapped: false }), [[-.6, -.6, .45], [.6, -.6, .45], [-.6, .6, .45], [.6, .6, .45]], [new THREE.Color(.4, 2.6, 2.2), new THREE.Color(2.6, .5, 2.4), new THREE.Color(2.6, 2, .4), new THREE.Color(.5, 1.4, 2.8)]));
    const s = spinner(g); for (let i = 0; i < 2; i++) { const r = mk(new THREE.TorusGeometry(3.1 + i * .5, .07, 8, 56), glow(0x66ffe0, 2 - i * .5), 0, 0, 0, s, false); r.rotation.x = .5 + i; }
    return g;
  },

  /* ---------------- Stage 8 · The whole rig */
  zipTie() {
    const g = new THREE.Group(), pts = []; for (let i = 0; i <= 24; i++) { const a = i / 24 * TAU * .85; pts.push(new THREE.Vector3(Math.cos(a) * 1.6, Math.sin(a) * 1.6, Math.sin(i * .5) * .2)); }
    mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, .18, 6), phys(0x111214, { roughness: .5 }), 0, 0, 0, g);
    mk(rbox(.7, .6, .5, .1), phys(0x111214), 1.6, 0, 0, g);
    mk(new THREE.TorusGeometry(1.6, .05, 4, 40), glow(0xff3df0, 1.6), 0, 0, -.2, g, false);
    return g;
  },
  dustBunny() {
    const g = new THREE.Group();
    mk(new THREE.IcosahedronGeometry(1.5, 2), std(0x9a9aa3, 1, 0), 0, 0, 0, g);
    const tufts = []; for (let i = 0; i < 60; i++) { const v = new THREE.Vector3().randomDirection(); tufts.push([v.x * 1.45, v.y * 1.45, v.z * 1.45, Math.atan2(v.z, v.y), 0, -Math.atan2(v.x, v.y), .8 + Math.random() * .6]); }
    g.add(inst(new THREE.ConeGeometry(.16, .7, 5), std(0xb8b8c0, 1, 0), tufts));
    for (const x of [-.55, .55]) { mk(new THREE.SphereGeometry(.42, 16, 12), std(0xffffff, .3), x, .35, 1.25, g); mk(new THREE.SphereGeometry(.2, 12, 8), std(0x07080a, .1), x + (x < 0 ? .08 : -.08), .32, 1.6, g); mk(new THREE.SphereGeometry(.06, 8, 6), glow(0xffffff, 2), x + .04, .42, 1.78, g, false); }
    mk(new THREE.TorusGeometry(.25, .06, 6, 16, Math.PI), std(0x3a2a2a, .8), 0, -.35, 1.42, g).rotation.z = Math.PI;
    return g;
  },
  psuBrick() {
    const g = new THREE.Group();
    mk(rbox(3.6, 2.2, 2.8, .25), std(0x15171c, .4, .6), 0, 0, 0, g);
    const f = M.buildFan({ ring: 0xffd23d, k: 2 }); f.userData = {}; f.getObjectByName('rot').name = 'spin'; f.scale.setScalar(.6); f.position.set(-.7, 0, 1.45); g.add(f);
    const l = labelPlane('850W', 1.2, .5, { size: 80, color: '#ffd23d' }, 1.5); l.position.set(1.15, .6, 1.42); g.add(l);
    for (let i = 0; i < 3; i++) mk(new THREE.BoxGeometry(.5, .35, .1), std(0x07080a, .6), 1.15, -.1 - i * .45, 1.42, g);
    for (let i = 0; i < 4; i++) mk(new THREE.CylinderGeometry(.09, .09, 2.4, 8).rotateX(Math.PI / 2), phys([0xffd23d, 0xff3355, 0x15171c, 0x15171c][i]), -1 + i * .25, -.6, -2.4, g);
    return g;
  },
  rgbStrip() {
    const g = new THREE.Group(), cols = Array.from({ length: 12 }, (_, i) => new THREE.Color().setHSL(i / 12, 1, .55).multiplyScalar(2.4));
    mk(rbox(7.4, .7, .4, .15), phys(0x15171c), 0, 0, -.1, g);
    g.add(inst(new THREE.BoxGeometry(.4, .4, .2), new THREE.MeshBasicMaterial({ toneMapped: false }), Array.from({ length: 12 }, (_, i) => [-3.3 + i * .6, 0, .15]), cols));
    mk(new THREE.BoxGeometry(7.6, .9, .1), glowAdd(0xffffff, .5, .35), 0, 0, .3, g, false);
    return g;
  },
  sataViper() {
    const g = new THREE.Group(), s = new THREE.Shape();
    s.moveTo(-1.3, -.35); s.lineTo(1.3, -.35); s.lineTo(1.3, .35); s.lineTo(-.9, .35); s.lineTo(-.9, .7); s.lineTo(-1.3, .7); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 1.2, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 1 }); geo.translate(0, 0, .2);
    mk(geo, phys(0x111318), 0, 0, 0, g);
    mk(new THREE.BoxGeometry(2.2, .1, .1), gold(), .1, 0, 1.46, g);
    for (const x of [-.6, .6]) mk(new THREE.SphereGeometry(.13, 10, 8), glow(0xff3355, 3), x, .2, 1.5, g, false);
    const pts = []; for (let i = 0; i < 10; i++) pts.push(new THREE.Vector3(Math.sin(i * .8) * .8, 0, -i * .5));
    mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, .2, 4), phys(0xd4202f, { roughness: .45 }), 0, 0, 0, g).scale.set(1, .35, 1);
    return g;
  },
  miniTower() {
    const g = new THREE.Group();
    mk(rbox(2.6, 4.4, 3.6, .25), std(0x15171c, .35, .5), 0, 0, 0, g);
    mk(new THREE.PlaneGeometry(3.4, 4.1).rotateY(Math.PI / 2), glass(0x9fd8ff, .22), 1.32, 0, 0, g, false);
    const inner = [[0xff3df0, 1.2], [0x3de8ff, 0], [0xffd23d, -1.2]];
    inner.forEach(([c, y]) => mk(new THREE.TorusGeometry(.5, .08, 8, 28), glow(c, 2.4), 0, y, 1.82, g, false));
    mk(new THREE.BoxGeometry(.2, 3, 2.6), M.rainbowMat(2), 1.1, 0, -.2, g, false);
    mk(new THREE.BoxGeometry(2.7, .12, .12), glow(0xff6a2a, 2.2), 0, 2.15, 1.8, g, false);
    return g;
  },
};

/* ------------------------------------------------------------------ definitions
 * beh: drift snake swoop hover kami spin circle zigzag orbit dash weave
 * fire: aimed aimed3 ring spread5 burst spiral homing laser mines (array = cycle)
 * traits: armored (takes 55% damage), split [type, n], popshot (ring of bullets on death), spawner (summons tier-1 minions)  */
const D = (stage, tier, id, name, o) => ({ stage, tier, id, name, hp: [0, 30, 42, 56, 72, 95, 260][tier], r: 1.8, spd: 34, xp: tier >= 6 ? 8 : tier >= 3 ? 2 : 1, sc: 100 + tier * 60, anim: 'tumble', ...o });
export const NEW_DEFS = [
  D(0, 1, 'keycap', 'Keycap Drone', { beh: 'drift', col: 0xff5af0, vars: ['a', 'b', 'c'], quips: ['Unplugged!', 'Key-nocked out!'] }),
  D(0, 2, 'mxswitch', 'Blue Switch', { beh: 'zigzag', fire: 'aimed', rate: 2.4, col: 0x2a8cff, anim: 'yaw', quips: ['*clicky*', 'Switched off!'] }),
  D(0, 3, 'spacebar', 'Spacebar Glider', { beh: 'swoop', fire: 'spread5', rate: 2.6, r: 2.8, col: 0x3de8ff, anim: 'bank', quips: ['Spacebar spaced!'] }),
  D(0, 4, 'stabilizer', 'Stabilizer Bot', { beh: 'orbit', fire: 'burst', rate: 2.4, r: 2.6, col: 0xffd23d, anim: 'face', quips: ['Destabilized!'] }),
  D(0, 5, 'keypuller', 'Keycap Puller', { beh: 'kami', armored: 1, spd: 44, col: 0xff3d7a, anim: 'point', quips: ['Pulled apart!'] }),
  D(0, 6, 'numpad', 'Numpad Carrier', { beh: 'hover', fire: ['spiral', 'spread5'], rate: 1.9, r: 3.4, col: 0x59ffa0, anim: 'face', armored: 1, split: ['keycap', 3], quips: ['NUM LOCK OFF!'] }),

  D(1, 1, 'droplet', 'Coolant Droplet', { beh: 'snake', col: 0x3ad8ff, quips: ['Evaporated!', 'Drip... drop.'] }),
  D(1, 2, 'bubble', 'Air Bubble', { beh: 'drift', r: 1.9, col: 0xbff3ff, popshot: 1, spd: 28, anim: 'bob', quips: ['*pop*', 'Air lock cleared!'] }),
  D(1, 3, 'fitting', 'Rogue Fitting', { beh: 'weave', fire: 'aimed3', rate: 2.4, col: 0xe8edf2, anim: 'point', quips: ['Loose fitting!'] }),
  D(1, 4, 'miniRad', 'Mini Radiator', { beh: 'orbit', fire: 'spread5', rate: 2.5, r: 2.4, col: 0x3dffb0, anim: 'face', quips: ['Fins folded!'] }),
  D(1, 5, 'pumpTurret', 'Pump Turret', { beh: 'dash', fire: 'spiral', rate: 2, r: 2.2, col: 0xff3df0, anim: 'face', armored: 1, quips: ['Pump dumped!'] }),
  D(1, 6, 'tubeSerpent', 'Tube Serpent', { beh: 'snake', fire: ['homing', 'spread5'], rate: 1.8, r: 3, spd: 26, col: 0x2ad8ff, anim: 'slither', armored: 1, split: ['droplet', 4], quips: ['Loop drained!'] }),

  D(2, 1, 'vramChip', 'VRAM Chip', { beh: 'drift', fire: 'aimed', rate: 3, col: 0x5fffd0, anim: 'spinZ', quips: ['Memory leak!'] }),
  D(2, 2, 'choke', 'Power Choke', { beh: 'zigzag', fire: 'burst', rate: 2.8, col: 0xffa53a, quips: ['Choked!', 'Coil whine stopped!'] }),
  D(2, 3, 'shaderCore', 'Shader Core', { beh: 'orbit', fire: 'spiral', rate: 2.2, r: 2.2, col: 0x39ffb5, anim: 'face', quips: ['Shaded out!'] }),
  D(2, 4, 'blower', 'Blower Fan', { beh: 'swoop', fire: 'spread5', rate: 2.2, r: 2.2, col: 0xff3a5a, anim: 'bank', quips: ['Blown out!'] }),
  D(2, 5, 'heatpipeLancer', 'Heatpipe Lancer', { beh: 'dash', fire: 'laser', rate: 2.6, r: 2.2, col: 0xffa53a, anim: 'point', armored: 1, quips: ['Thermal paste: gone!'] }),
  D(2, 6, 'tensorCore', 'Tensor Core', { beh: 'hover', fire: ['homing', 'spiral', 'laser'], rate: 1.7, r: 3.2, col: 0x76ff3a, anim: 'face', armored: 1, split: ['vramChip', 3], quips: ['Matrix unmultiplied!'] }),

  D(3, 1, 'miniDimm', 'Mini DIMM', { beh: 'drift', fire: 'aimed', rate: 3, r: 2.2, col: 0xffc23a, quips: ['Dual channel? Zero channel.'] }),
  D(3, 2, 'latch', 'Slot Latch', { beh: 'zigzag', spd: 40, col: 0xf4f6f9, anim: 'roll', quips: ['Unlatched!'] }),
  D(3, 3, 'bitFlipper', 'Bit Flipper', { beh: 'weave', fire: 'burst', rate: 2.4, r: 2.2, col: 0xff3df0, anim: 'face', quips: ['0 → 1 → dead', 'Bit flipped!'] }),
  D(3, 4, 'cacheLine', 'Cache Line', { beh: 'swoop', fire: 'spread5', rate: 2.2, r: 3.4, col: 0x3de8ff, anim: 'bank', quips: ['Cache miss!'] }),
  D(3, 5, 'spdHub', 'SPD Hub', { beh: 'orbit', fire: 'homing', rate: 2.4, r: 2.6, col: 0x7ff3ff, anim: 'spinZ', armored: 1, quips: ['XMP disabled!'] }),
  D(3, 6, 'nbSentry', 'Northbridge Sentry', { beh: 'hover', fire: ['laser', 'mines', 'spread5'], rate: 1.8, r: 3.2, col: 0xff2a3a, anim: 'face', armored: 1, split: ['latch', 3], quips: ['Bridge out!'] }),

  D(4, 1, 'hdmi', 'HDMI Plug', { beh: 'swoop', col: 0xffd23d, anim: 'point', quips: ['No signal!', 'Input changed!'] }),
  D(4, 2, 'rj45', 'RJ45 Clip', { beh: 'zigzag', fire: 'aimed', rate: 2.4, col: 0x2f8bff, anim: 'point', quips: ['Packet lost!', 'Lag spike!'] }),
  D(4, 3, 'jack', 'Audio Jack', { beh: 'dash', fire: 'burst', rate: 2.2, col: 0x3cd64b, anim: 'point', quips: ['Muted!', 'Jacked up!'] }),
  D(4, 4, 'dpPlug', 'DisplayPort Prowler', { beh: 'kami', armored: 1, spd: 46, col: 0xff3355, anim: 'point', quips: ['Port closed!'] }),
  D(4, 5, 'antenna', 'Wi-Fi Antenna', { beh: 'orbit', fire: ['spiral', 'homing'], rate: 2, r: 2.4, col: 0x3de8ff, anim: 'face', quips: ['Signal lost!', '0 bars!'] }),
  D(4, 6, 'usbHub', 'USB Hub Mothership', { beh: 'hover', fire: ['spread5', 'mines'], rate: 1.8, r: 3.2, col: 0x2a7dff, anim: 'face', armored: 1, spawner: 'hdmi', split: ['rj45', 3], quips: ['Hub unplugged!'] }),

  D(5, 1, 'roguePixel', 'Rogue Pixel', { beh: 'snake', col: 0x2aff7a, quips: ['Pixel perfect!', 'Refreshed!'] }),
  D(5, 2, 'deadPixel', 'Dead Pixel', { beh: 'dash', fire: 'aimed', rate: 2.2, col: 0xff00ff, anim: 'face', quips: ['Already dead!', 'Stuck no more!'] }),
  D(5, 3, 'popup', 'Popup Ad', { beh: 'swoop', fire: 'spread5', rate: 2.2, r: 2.6, col: 0xff4fa8, anim: 'face', quips: ['Ad blocked!', 'Closed the X!'] }),
  D(5, 4, 'spinnerRing', 'Loading Spinner', { beh: 'orbit', fire: 'spiral', rate: 2, r: 2.2, col: 0x8a7bff, anim: 'face', quips: ['Done loading!', '100%!'] }),
  D(5, 5, 'folder', 'Folder Icon', { beh: 'zigzag', fire: 'burst', rate: 2, r: 2.4, col: 0xffd23d, anim: 'face', split: ['roguePixel', 2], quips: ['Folder deleted!', 'Recycled!'] }),
  D(5, 6, 'bsodPanel', 'Glitch Panel', { beh: 'hover', fire: ['laser', 'homing', 'spiral'], rate: 1.7, r: 3.2, col: 0x2a6bff, anim: 'face', armored: 1, split: ['deadPixel', 3], quips: ['Blue screen... YOURS!'] }),

  D(6, 1, 'nanoFet', 'Nano-FET', { beh: 'drift', spd: 40, col: 0xc89bff, quips: ['Gate closed!', '3 nanometers of nothing!'] }),
  D(6, 2, 'photon', 'Photon', { beh: 'weave', spd: 50, col: 0xffd23d, anim: 'point', quips: ['Light work!'] }),
  D(6, 3, 'alu', 'ALU Block', { beh: 'zigzag', fire: 'burst', rate: 2, col: 0xf0c050, anim: 'yaw', quips: ['Divided by zero!', 'Carry the one!'] }),
  D(6, 4, 'threadWeaver', 'Thread Weaver', { beh: 'orbit', fire: 'spiral', rate: 1.9, r: 2.6, col: 0xff4fd8, anim: 'face', quips: ['Thread killed!', 'Race condition lost!'] }),
  D(6, 5, 'branchPredictor', 'Branch Predictor', { beh: 'dash', fire: ['spread5', 'laser'], rate: 2, r: 2.6, col: 0xff8a2a, anim: 'spinZ', armored: 1, quips: ["Didn't see THAT coming!"] }),
  D(6, 6, 'coreSentinel', 'Core Sentinel', { beh: 'hover', fire: ['laser', 'spiral', 'homing', 'mines'], rate: 1.6, r: 3.4, col: 0x66ffe0, anim: 'face', armored: 1, split: ['nanoFet', 4], quips: ['Core dumped!'] }),

  D(7, 1, 'zipTie', 'Zip-Tie Snake', { beh: 'snake', col: 0xff3df0, anim: 'spinZ', quips: ['Snipped!', 'Cable management!'] }),
  D(7, 2, 'dustBunny', 'Dust Bunny', { beh: 'drift', hp: 60, spd: 24, r: 2.2, col: 0xb8b8c0, popshot: 1, anim: 'bob', quips: ['Vacuumed!', 'Achoo!', 'Compressed air: 1, bunny: 0'] }),
  D(7, 3, 'psuBrick', 'PSU Brick', { beh: 'orbit', fire: 'spread5', rate: 2.2, r: 2.6, col: 0xffd23d, anim: 'face', quips: ['Power cut!', '80+ Bronze at best'] }),
  D(7, 4, 'rgbStrip', 'RGB Strip', { beh: 'swoop', fire: 'burst', rate: 1.8, r: 3.6, col: 0xff4fd8, anim: 'bank', quips: ['Lights out!', '-10 FPS from RGB!'] }),
  D(7, 5, 'sataViper', 'SATA Viper', { beh: 'dash', fire: ['homing', 'laser'], rate: 2, r: 2.2, col: 0xd4202f, anim: 'point', armored: 1, quips: ['Drive not detected!'] }),
  D(7, 6, 'miniTower', 'Mini Tower', { beh: 'hover', fire: ['spiral', 'laser', 'mines', 'spread5'], rate: 1.5, r: 3.4, col: 0x3de8ff, anim: 'face', armored: 1, spawner: 'dustBunny', split: ['rgbStrip', 2], quips: ['Case closed!'] }),
];
export const NEW_BUILD = B;
