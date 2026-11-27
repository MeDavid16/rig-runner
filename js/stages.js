// Stage definitions + procedural scrolling environments and hazards.
import * as THREE from 'three';
import * as M from './models.js';
import { KEY_PALETTES } from './pieces.js';
const { cvs, ctex, std, phys, glow, rbox, mk, TAU } = M;

export const CHUNK_L = 60;
const L = CHUNK_L;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];
const KEYS = 'QWERTYUIOPASDFGHJKLZXCVBNM1234567890'.split('');

function inst(geo, mat, items, { cast = false, recv = true } = {}) {
  const im = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  const d = new THREE.Object3D(), c = new THREE.Color();
  items.forEach((it, i) => {
    d.position.set(it.p[0], it.p[1], it.p[2]);
    d.rotation.set(...(it.r || [0, 0, 0]));
    const s = it.s ?? 1; if (Array.isArray(s)) d.scale.set(s[0], s[1], s[2]); else d.scale.setScalar(s);
    d.updateMatrix(); im.setMatrixAt(i, d.matrix);
    if (it.c != null) im.setColorAt(i, c.set(it.c));
  });
  im.count = items.length; im.castShadow = cast; im.receiveShadow = recv;
  im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
  im.computeBoundingSphere(); return im;
}
function flat(mesh) { mesh.rotation.x = -Math.PI / 2; return mesh; }

/* ---------------- ground textures ---------------- */
const T = {
  brushed: () => cvs(512, 512, (g, w, h) => { g.fillStyle = '#d4d9e0'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1200; i++) { const l = Math.random() < .5; g.fillStyle = l ? `rgba(255,255,255,${Math.random() * .25})` : `rgba(90,100,115,${Math.random() * .12})`; g.fillRect(0, Math.random() * h, w, 1); } }),
  radiator: () => cvs(512, 512, (g, w, h) => { g.fillStyle = '#8f99a4'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 6) { g.fillStyle = '#eef2f6'; g.fillRect(0, y, w, 3); g.fillStyle = '#5b636c'; g.fillRect(0, y + 3, w, 1); } for (let x = 0; x < w; x += 128) { g.fillStyle = '#6b737c'; g.fillRect(x, 0, 22, h); g.fillStyle = '#c9d1da'; g.fillRect(x + 3, 0, 4, h); } }),
  pcb: (base = '#14703d', trace = '#e2bb4e', silk = '#f4f4f0') => cvs(1024, 1024, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    g.strokeStyle = trace; g.lineCap = 'round';
    for (let i = 0; i < 90; i++) { g.lineWidth = pick([3, 4, 6]); g.beginPath(); let x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); for (let k = 0; k < 4; k++) { if (Math.random() < .5) x += rnd(-260, 260); else y += rnd(-260, 260); g.lineTo(x, y); } g.stroke(); g.fillStyle = trace; g.beginPath(); g.arc(x, y, 7, 0, TAU); g.fill(); }
    for (let i = 0; i < 40; i++) { g.fillStyle = trace; const x = Math.random() * w, y = Math.random() * h; for (let k = 0; k < 6; k++) g.fillRect(x + k * 14, y, 8, 22); }
    g.fillStyle = silk; g.font = `600 22px ${M.FONT}`; for (let i = 0; i < 40; i++) g.fillText(pick(['C', 'R', 'L', 'Q', 'U']) + ((Math.random() * 900) | 0), Math.random() * w, Math.random() * h);
    g.strokeStyle = silk; g.lineWidth = 2; for (let i = 0; i < 18; i++) g.strokeRect(Math.random() * w, Math.random() * h, rnd(40, 140), rnd(30, 90));
  }),
  perf: () => cvs(512, 512, (g, w, h) => { g.fillStyle = '#c3cad3'; g.fillRect(0, 0, w, h); for (let y = 8; y < h; y += 16) for (let x = 8 + ((y / 16) % 2) * 8; x < w; x += 16) { g.fillStyle = '#5e6772'; g.beginPath(); g.arc(x, y, 4.5, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(x + 1, y + 1.5, 3.5, 0, Math.PI); g.fill(); } }),
  pixels: () => cvs(1024, 1024, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h); const N = 32, P = w / N;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u = i / N, v = j / N;
      let r = .5 + .5 * Math.sin(u * 6.28 + 0), gg = .5 + .5 * Math.sin(u * 6.28 + 2.1 + v * 3), b = .5 + .5 * Math.sin(v * 6.28 + 4.2);
      if (Math.abs(Math.sin(u * 12.56) * .15 + .55 - v) < .04) { r = 1; gg = 1; b = 1; }
      const sw = P / 3 - 2;
      [[r, '255,40,60'], [gg, '40,255,90'], [b, '50,110,255']].forEach(([k, c], s) => { g.fillStyle = `rgba(${c},${.15 + k * .85})`; g.fillRect(i * P + 1 + s * (sw + 1), j * P + 2, sw, P - 4); });
    }
  }),
  die: () => cvs(1024, 1024, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, '#8fd3ff'); grd.addColorStop(.35, '#c89bff'); grd.addColorStop(.7, '#7ff2d0'); grd.addColorStop(1, '#8fd3ff');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const x = i * 256 + 14, y = j * 256 + 14; g.fillStyle = `hsla(${(i * 70 + j * 40) % 360},70%,62%,.85)`; g.fillRect(x, y, 228, 228);
      g.fillStyle = 'rgba(255,255,255,.35)'; for (let k = 0; k < 228; k += 9) g.fillRect(x, y + k, 228, 3);
      g.strokeStyle = '#ffd56b'; g.lineWidth = 5; g.strokeRect(x, y, 228, 228);
    }
  }),
  wood: () => cvs(1024, 1024, (g, w, h) => {
    for (let x = 0; x < w; x += 128) { g.fillStyle = `hsl(${28 + Math.random() * 6},${45 + Math.random() * 10}%,${58 + Math.random() * 8}%)`; g.fillRect(x, 0, 128, h); g.fillStyle = 'rgba(70,40,15,.35)'; g.fillRect(x, 0, 3, h); }
    g.strokeStyle = 'rgba(110,60,25,.18)'; g.lineWidth = 2;
    for (let i = 0; i < 160; i++) { const x = Math.random() * w; g.beginPath(); g.moveTo(x, 0); for (let y = 0; y <= h; y += 64) g.lineTo(x + Math.sin(y * .01 + i) * 8, y); g.stroke(); }
  }),
  rgbSurface: () => cvs(512, 512, (g, w, h) => { for (let i = 0; i < w; i++) { g.fillStyle = `hsl(${(i / w) * 360},100%,60%)`; g.fillRect(i, 0, 1, h); } }),
};

/* ---------------- environments ---------------- */
const ENV = {
  keyboard() {
    const COLS = 23, ROWS = 8, STEP = 7.5, W = COLS * STEP;
    const off = r => (r % 4) * 1.9;
    const legC = cvs(2048, 712, (g, w, h) => {
      const cw = w / COLS, rh = h / ROWS; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `700 ${cw * .34}px ${M.FONT}`; g.fillStyle = 'rgba(215,228,245,.85)';
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) g.fillText(pick(KEYS), (c + .5) * cw + off(r) / STEP * cw, (r + .5) * rh);
    });
    const legT = ctex(legC); legT.wrapS = legT.wrapT = THREE.ClampToEdgeWrapping;
    const legM = new THREE.MeshBasicMaterial({ map: legT, transparent: true, depthWrite: false });
    const rbC = cvs(512, 512, (g, w, h) => { for (let i = -h; i < w; i++) { g.strokeStyle = `hsl(${((i + h) / (w + h)) * 720 % 360},100%,58%)`; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); } });
    const rbT = ctex(rbC, [2, 1]); const rbM = new THREE.MeshBasicMaterial({ map: rbT, toneMapped: false, color: new THREE.Color(1.3, 1.3, 1.3) });
    const keyGeo = rbox(6.5, 2.4, 6.5, .95, 2), keyM = phys(0xffffff, { roughness: .5, clearcoat: .25, metalness: 0 });
    const keyCols = ['#2b303b', '#2b303b', '#2b303b', '#353b48', '#2b303b', '#1f8f7a', '#b5523a', '#5b46a8'];
    return {
      mirror: false,
      ground: { canvas: T.brushed(), tile: 50, rough: .4, metal: .6, color: 0x5a6270 },
      sky: [0x0b1a3a, 0x2b4a8c, 0x141c30], fog: [0x233a6e, 70, 390], exposure: .9,
      light: { sun: 0xffe9d0, sunI: 1.9, hs: 0x9fb8ff, hg: 0x20283a, hi: .7 },
      chunk() {
        const g = new THREE.Group(), keys = [], pal = Math.random() < .4 ? keyCols : pick(KEY_PALETTES);
        for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) keys.push({ p: [-W / 2 + (c + .5) * STEP + off(r), -1.05, -L + (r + .5) * STEP], c: pick(pal) });
        g.add(inst(keyGeo, keyM, keys));
        const lp = flat(new THREE.Mesh(new THREE.PlaneGeometry(W, L), legM)); lp.position.set(0, .17, -L / 2); g.add(lp);
        const rp = flat(new THREE.Mesh(new THREE.PlaneGeometry(W + 6, L), rbM)); rp.position.set(0, -2.0, -L / 2); g.add(rp);
        return g;
      },
      tick(dt) { rbT.offset.x += dt * .12; },
      hazard() {
        const h = rnd(9, 22), x = rnd(-14, 14), g = new THREE.Group();
        const k = new THREE.Group(); g.add(k); k.position.x = x;
        mk(rbox(6.4, h, 6.4, 1), phys(pick([0x3a404d, 0x1f8f7a, 0xb5523a]), { roughness: .45 }), 0, h / 2 - 2.3, 0, k);
        const l = M.labelPlane(pick(KEYS), 4.5, 4.5, { w: 128, h: 128, size: 100, color: '#e4ecf8' }); l.position.set(0, h / 2 - 2.3 - h / 2 + h - 2.5, 3.22); k.add(l);
        mk(new THREE.BoxGeometry(6.8, .5, 6.8), glow(0xff3df0, 2.2), 0, -1.9, 0, k, false);
        return { g, boxes: [[x - 3.2, -2.3, -3.2, x + 3.2, h - 2.3, 3.2]], grow: k };
      },
    };
  },

  aio() {
    const tubeOut = new THREE.MeshPhysicalMaterial({ color: 0xe8f6ff, transparent: true, opacity: .3, roughness: .04, clearcoat: 1 });
    const coolant = glow(0x2ad8ff, 1.1);
    const spin = [];
    const fittings = std(0xd9dfe6, .15, 1);
    return {
      ground: { canvas: T.radiator(), tile: 26, rough: .35, metal: .85, color: 0x6c7682 },
      sky: [0x06212e, 0x12506a, 0x0b2430], fog: [0x134a60, 70, 390], exposure: .9,
      light: { sun: 0xe6f6ff, sunI: 1.9, hs: 0x8fd8ff, hg: 0x10242e, hi: .7 },
      chunk(i) {
        const g = new THREE.Group();
        for (const s of [1, -1]) {
          const f = M.buildFan({ ring: s > 0 ? 0xff3df0 : 0x3dffb0 }); f.scale.setScalar(4.2); f.rotation.x = -Math.PI / 2; f.position.set(s * 36, -1.2, -30); g.add(f); spin.push(f);
          mk(new THREE.CylinderGeometry(1.4, 1.4, L, 24, 1, true).rotateX(Math.PI / 2), tubeOut, s * 22, 1.6, -L / 2, g, false);
          mk(new THREE.CylinderGeometry(.9, .9, L, 16).rotateX(Math.PI / 2), coolant, s * 22, 1.6, -L / 2, g, false);
          mk(new THREE.CylinderGeometry(1.7, 1.7, 2, 24).rotateX(Math.PI / 2), fittings, s * 22, 1.6, -4, g);
        }
        if (i % 2 === 0) {
          const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-30, -2, -40), new THREE.Vector3(-20, 22, -40), new THREE.Vector3(20, 22, -40), new THREE.Vector3(30, -2, -40)]);
          mk(new THREE.TubeGeometry(curve, 48, 1.3, 16), tubeOut, 0, 0, 0, g, false);
          mk(new THREE.TubeGeometry(curve, 48, .85, 12), coolant, 0, 0, 0, g, false);
        }
        if (i % 3 === 1) {
          const s = pick([1, -1]); const pump = new THREE.Group(); pump.position.set(s * 50, 8, -20); pump.rotation.y = -s * Math.PI / 2; g.add(pump);
          mk(new THREE.CylinderGeometry(6, 6, 4, 48).rotateX(Math.PI / 2), phys(0x15171c), 0, 0, 0, pump);
          for (let k = 0; k < 6; k++) mk(new THREE.TorusGeometry(5 - k * .65, .14, 8, 48), glow(new THREE.Color().setHSL(k / 6, 1, .55), 2.2), 0, 0, 2 - k * .35, pump, false);
          mk(new THREE.CylinderGeometry(2, 3, 12, 24), std(0xdfe4ea, .2, 1), 0, -10, 0, pump);
        }
        return g;
      },
      tick(dt, t) { for (const f of spin) f.userData.rot.rotation.z += dt * 6; coolant.color.setRGB(.18, 1.05 + Math.sin(t * 2) * .2, 1.5); },
      hazard() {
        const g = new THREE.Group(); const x = rnd(-12, 12), y = rnd(5, 11);
        const f = M.buildFan({ ring: 0xff9a2e }); f.scale.setScalar(2.6); f.position.set(x, y, 0); g.add(f);
        return { g, boxes: [[x - 3.9, y - 3.9, -1, x + 3.9, y + 3.9, 1]], spin: f };
      },
    };
  },

  gpu() {
    const vram = M.labelTex('GDDR7  16Gb', { w: 512, h: 512, size: 64, color: '#d6dbe3', bg: '#121418' });
    const vM = std(0xffffff, .3, .3, { map: vram });
    const chokeM = std(0x6f767f, .35, .8, { map: M.labelTex('R22', { w: 256, h: 256, size: 96, color: '#e8ecf0', bg: '#5a6169' }) });
    const capTop = std(0xe0e5eb, .2, 1), capBody = std(0x1c1f25, .4, .3);
    const fin = std(0xe6ebf0, .22, 1), copper = std(0xd9823f, .22, 1);
    return {
      ground: { canvas: T.pcb('#0d4a2a', '#c9a443', '#cfd8cf'), tile: 70, rough: .55, metal: .15, color: 0xb8c2b8 },
      sky: [0x04170f, 0x0f4a35, 0x07231a], fog: [0x0f4434, 70, 390], exposure: .9,
      light: { sun: 0xf2fff6, sunI: 1.9, hs: 0x9fffd0, hg: 0x0c2018, hi: .7 },
      chunk(i) {
        const g = new THREE.Group();
        const chips = [], chokes = [], caps = [];
        for (const s of [1, -1]) {
          for (let k = 0; k < 4; k++) chips.push({ p: [s * 12, -1.8, -6 - k * 14] });
          for (let k = 0; k < 6; k++) chokes.push({ p: [s * 21, -.8, -4 - k * 10] });
          g.add(finStack(s));
          mk(new THREE.CylinderGeometry(.9, .9, L, 16).rotateX(Math.PI / 2), copper, s * 30, 8, -L / 2, g, false);
          mk(new THREE.CylinderGeometry(.9, .9, L, 16).rotateX(Math.PI / 2), copper, s * 30, 3, -L / 2, g, false);
        }
        for (let k = 0; k < 26; k++) { const s = pick([1, -1]); caps.push({ p: [s * rnd(14, 26), -1.6, -rnd(2, 58)] }); }
        g.add(inst(rbox(5.2, 1, 5.2, .15), vM, chips));
        g.add(inst(rbox(3.4, 3, 3.4, .3), chokeM, chokes, { cast: false }));
        g.add(inst(new THREE.CylinderGeometry(1, 1, 1.6, 20), capBody, caps));
        g.add(inst(new THREE.CylinderGeometry(.95, .95, .12, 20), capTop, caps.map(c => ({ p: [c.p[0], -.75, c.p[2]] }))));
        if (i % 3 === 0) {
          mk(rbox(17, .6, 17, .2), phys(0x1a5c3a), 0, -2, -30, g);
          mk(rbox(10, .5, 10, .15), std(0xb7c0cf, .06, 1), 0, -1.5, -30, g);
          mk(new THREE.BoxGeometry(10.4, .1, 10.4), glow(0x5fffd0, 1.8), 0, -1.75, -30, g, false);
        }
        return g;
        function finStack(s) { const im = M.finStack(50, 16, 18, .25, 1.2, fin); im.position.set(s * 42, 6.7, -.5); return im; }
      },
      tick() {},
      hazard() {
        const g = new THREE.Group(), gap = 10, gx = rnd(-10, 10);
        const boxes = [];
        for (const [a, b] of [[-46, gx - gap / 2], [gx + gap / 2, 46]]) {
          const w = b - a, cx = (a + b) / 2;
          const items = []; for (let x = a + .4; x < b; x += 1.1) items.push({ p: [x, 8.7, 0] });
          g.add(inst(new THREE.BoxGeometry(.25, 22, 3), fin, items));
          mk(new THREE.BoxGeometry(w, .8, 3.6), copper, cx, 19.9, 0, g, false);
          boxes.push([a, -2.3, -1.8, b, 20, 1.8]);
        }
        mk(new THREE.BoxGeometry(gap, .3, .3), glow(0x5fffd0, 3), gx, 19.6, 1.6, g, false);
        return { g, boxes };
      },
    };
  },

  ram() {
    const rgbT = M.rainbowTex().clone(); rgbT.needsUpdate = true;
    const rgbM = new THREE.MeshBasicMaterial({ map: rgbT, toneMapped: false, color: new THREE.Color(1.5, 1.5, 1.5) });
    const nbFin = std(0xd2d8e0, .2, 1), nbBase = phys(0x1d2027, { metalness: .5 });
    return {
      ground: { canvas: T.pcb('#1c2230', '#5d6b80', '#aab4c4'), tile: 70, rough: .45, metal: .2 },
      sky: [0x120c2e, 0x3a2a7a, 0x170f33], fog: [0x34276e, 70, 390], exposure: .9,
      light: { sun: 0xf0e8ff, sunI: 1.9, hs: 0xb8a8ff, hg: 0x1a1430, hi: .7 },
      chunk(i) {
        const g = new THREE.Group();
        [21, 25, 29, 33].forEach((x, k) => { for (const s of [1, -1]) { const r = M.buildRam(L - 4, [0x8c96a6, 0x23262e, 0x5b46a8, 0x3a404d][k], rgbM); r.position.set(s * x, -2.3, -L / 2); g.add(r); } });
        if (i % 2 === 0) {
          const nb = new THREE.Group(); nb.position.set(0, -2.3, -30); g.add(nb);
          mk(rbox(11, 1.4, 11, .3), nbBase, 0, .7, 0, nb);
          const fs = M.finStack(8, 10.6, 1.2, .3, 1.35, nbFin); fs.position.set(0, 2, 4.7); nb.add(fs);
          mk(new THREE.BoxGeometry(4, .1, 4), glow(0x7ff3ff, 2.4), 0, 2.65, 0, nb, false);
        }
        return g;
      },
      tick(dt) { rgbT.offset.x += dt * .25; },
      hazard() {
        const g = new THREE.Group(), x = rnd(-11, 11), h = rnd(9, 13);
        const r = M.buildRam(10, pick([0x8c96a6, 0x23262e]), rgbM); r.rotation.y = Math.PI / 2; r.position.set(x, -2.3, 0); r.scale.y = h / 10.4; g.add(r);
        return { g, boxes: [[x - 6, -2.3, -1, x + 6, h - 2.3, 1]] };
      },
    };
  },

  io() {
    const wallC = cvs(1024, 1024, (g, w, h) => {
      g.fillStyle = '#cfd5dc'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * .3})`; g.fillRect(0, Math.random() * h, w, 1); }
      const port = (x, y, pw, ph, inner, tongue) => { g.fillStyle = '#2b3038'; g.fillRect(x - 4, y - 4, pw + 8, ph + 8); g.fillStyle = inner; g.fillRect(x, y, pw, ph); if (tongue) { g.fillStyle = tongue; g.fillRect(x + pw * .15, y + ph * .3, pw * .7, ph * .3); } };
      for (let col = 0; col < 4; col++) { const x = 60 + col * 240;
        port(x, 80, 120, 46, '#111', '#2a7dff'); port(x, 150, 120, 46, '#111', '#2a7dff'); port(x, 240, 150, 52, '#0c0d10', '#666');
        port(x, 330, 120, 110, '#16181c', null); g.fillStyle = '#ffd24a'; for (let k = 0; k < 8; k++) g.fillRect(x + 14 + k * 12, 340, 6, 30);
        ['#3cd64b', '#ff6fae', '#3aa8ff'].forEach((c, k) => { g.fillStyle = c; g.beginPath(); g.arc(x + 30 + k * 45, 520, 18, 0, TAU); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(x + 30 + k * 45, 520, 8, 0, TAU); g.fill(); });
        port(x, 600, 140, 50, '#111', '#e0e0e0'); g.fillStyle = '#e5b23a'; g.beginPath(); g.arc(x + 60, 760, 26, 0, TAU); g.fill(); g.fillStyle = '#7a5a10'; g.beginPath(); g.arc(x + 60, 760, 10, 0, TAU); g.fill();
        g.fillStyle = '#333'; g.font = `600 22px ${M.FONT}`; g.fillText(pick(['USB 3.2', 'HDMI 2.1', 'LAN 10G', 'DP 2.0', 'WIFI 7']), x, 860);
      }
    });
    const ledC = cvs(1024, 1024, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); for (let col = 0; col < 4; col++) { const x = 60 + col * 240; g.fillStyle = '#2a7dff'; g.fillRect(x + 18, 94, 84, 14); g.fillRect(x + 18, 164, 84, 14); g.fillStyle = '#33ff66'; g.fillRect(x + 8, 450, 20, 12); g.fillStyle = '#ffaa22'; g.fillRect(x + 92, 450, 20, 12); } });
    const wallM = new THREE.MeshStandardMaterial({ map: ctex(wallC), emissiveMap: ctex(ledC, [1, 1], true), emissive: new THREE.Color(1.4, 1.4, 1.4), roughness: .4, metalness: .6, color: 0x7d8590 });
    const cableM = phys(0x20242c, { roughness: .5 });
    const gold = std(0xe5b23a, .2, 1);
    return {
      mirror: false,
      ground: { canvas: T.perf(), tile: 18, rough: .4, metal: .8, color: 0x6a717c },
      sky: [0x1a0c26, 0x7a3a2a, 0x2a1414], fog: [0x5a2e26, 70, 390], exposure: .9,
      light: { sun: 0xffd9b0, sunI: 2.0, hs: 0xffb48a, hg: 0x24140f, hi: .7 },
      chunk() {
        const g = new THREE.Group();
        for (const s of [1, -1]) {
          const wall = mk(new THREE.PlaneGeometry(L, 52), wallM, s * 32, 23.7, -L / 2, g, false); wall.rotation.y = -s * Math.PI / 2; wall.receiveShadow = true;
          for (let k = 0; k < 2; k++) {
            const y0 = rnd(6, 28), z0 = -rnd(8, 52);
            const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 32, y0, z0), new THREE.Vector3(s * 28, y0 + 1, z0), new THREE.Vector3(s * 24, y0 * .5, z0 - 4), new THREE.Vector3(s * 23, -2.3, z0 - 12)]);
            mk(new THREE.TubeGeometry(curve, 30, .7, 10), cableM, 0, 0, 0, g, false);
            mk(new THREE.BoxGeometry(2.4, 1.6, 2.2), std(0x30353e, .4, .3), s * 30.9, y0, z0, g, false);
          }
          const ant = mk(new THREE.CylinderGeometry(.5, .5, 12, 12), std(0x15171b, .5), s * 26, 30, -20, g, false); ant.rotation.z = s * .9;
          mk(new THREE.CylinderGeometry(1, 1, 1.4, 16).rotateZ(Math.PI / 2), gold, s * 31.4, 26.5, -20, g, false);
        }
        return g;
      },
      tick() {},
      hazard() {
        const g = new THREE.Group(), y = rnd(4, 12);
        mk(new THREE.CylinderGeometry(.9, .9, 80, 14).rotateZ(Math.PI / 2), cableM, 0, y, 0, g);
        for (const x of [-12, 0, 12]) mk(new THREE.TorusGeometry(1.1, .2, 8, 20).rotateY(Math.PI / 2), glow(0xff8a2a, 2.2), x, y, 0, g, false);
        return { g, boxes: [[-40, y - 1, -1, 40, y + 1, 1]] };
      },
    };
  },

  monitor() {
    const winTex = () => {
      const c = cvs(512, 340, (g, w, h) => {
        g.fillStyle = '#f6f8fc'; g.fillRect(0, 0, w, h); const hue = rnd(180, 330);
        g.fillStyle = `hsl(${hue},85%,55%)`; g.fillRect(0, 0, w, 40);
        ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(22 + i * 22, 20, 7, 0, TAU); g.fill(); });
        g.fillStyle = '#fff'; g.font = `700 20px ${M.FONT}`; g.fillText(pick(['Settings', 'Benchmark', 'Overlay', 'Driver Update', 'FPS 240']), 100, 27);
        for (let i = 0; i < 6; i++) { g.fillStyle = '#d5dbe6'; g.fillRect(24, 70 + i * 34, rnd(180, 460), 14); }
        g.fillStyle = `hsl(${hue},85%,55%)`; g.fillRect(24, 290, rnd(150, 460), 20);
      });
      return ctex(c, [1, 1]);
    };
    const winMats = [0, 1, 2].map(() => new THREE.MeshBasicMaterial({ map: winTex(), toneMapped: false, color: new THREE.Color(.75, .75, .75) }));
    const bezel = phys(0x0e1014, { metalness: .4 });
    return {
      mirror: false,
      ground: { canvas: T.pixels(), tile: 48, rough: .25, metal: .1, emissive: .45, color: 0x000000 },
      sky: [0x12072a, 0x3a1a6a, 0x12082a], fog: [0x2c1557, 70, 390], exposure: .9,
      light: { sun: 0xf6eaff, sunI: 1.8, hs: 0xc8a8ff, hg: 0x140a24, hi: .7 },
      chunk(i) {
        const g = new THREE.Group();
        for (const s of [1, -1]) {
          const w = mk(new THREE.PlaneGeometry(15, 10), pick(winMats), s * rnd(24, 34), rnd(6, 20), -rnd(10, 50), g, false); w.rotation.y = -s * .45;
          mk(new THREE.BoxGeometry(3, 26, L), bezel, s * 52, 10.7, -L / 2, g, false);
          mk(new THREE.BoxGeometry(.3, 26, L), glow(s > 0 ? 0xff3df0 : 0x3de8ff, 2), s * 50.4, 10.7, -L / 2, g, false);
        }
        if (i % 2) { const c = M.ENEMY.cursor(); c.scale.setScalar(3.2); c.position.set(pick([-1, 1]) * rnd(24, 36), rnd(10, 22), -30); c.rotation.z = .3; g.add(c); }
        return g;
      },
      tick() {},
      hazard() {
        const g = new THREE.Group(), x = rnd(-13, 13), h = rnd(10, 20);
        const cols = [0xff2a55, 0x2aff7a, 0x2a7dff];
        for (let k = 0; k < Math.ceil(h / 2.2); k++) mk(new THREE.BoxGeometry(5, 2, 5), glow(cols[k % 3], 1.8), x, -1.3 + k * 2.2, 0, g, false);
        return { g, boxes: [[x - 2.5, -2.3, -2.5, x + 2.5, h - 2.3, 2.5]] };
      },
    };
  },

  cpu() {
    const towerM = std(0x8a96a8, .28, .85), topM = new THREE.MeshBasicMaterial({ toneMapped: false, color: 0xffffff });
    const gold = std(0xf0c050, .18, 1);
    const streakM = glow(0xb6fff5, 2.6);
    const streaks = [];
    return {
      ground: { canvas: T.die(), tile: 80, rough: .3, metal: .75, emissive: .06, color: 0x6f7a8c },
      sky: [0x031a1c, 0x0e4c50, 0x062226], fog: [0x0d4448, 70, 390], exposure: .9,
      light: { sun: 0xeafffd, sunI: 1.9, hs: 0x8ff6ec, hg: 0x081c1e, hi: .7 },
      chunk(i) {
        const g = new THREE.Group(), towers = [], tops = [];
        for (let k = 0; k < 26; k++) {
          const s = pick([1, -1]), x = s * rnd(22, 64), z = -rnd(3, 57), h = rnd(2, 16), w = rnd(3, 7), d = rnd(3, 7);
          const hue = (x * 3 + z * 2 + 360) % 360;
          towers.push({ p: [x, -2.3 + h / 2, z], s: [w, h, d], c: new THREE.Color().setHSL(hue / 360, .55, .78) });
          tops.push({ p: [x, -2.3 + h + .06, z], s: [w * .8, .12, d * .8], c: new THREE.Color().setHSL(hue / 360, 1, .6).multiplyScalar(1.4) });
        }
        g.add(inst(new THREE.BoxGeometry(1, 1, 1), towerM, towers, { cast: false }));
        g.add(inst(new THREE.BoxGeometry(1, 1, 1), topM, tops, { recv: false }));
        if (i % 2 === 0) { const a = mk(new THREE.TorusGeometry(22, .6, 10, 64, Math.PI), gold, 0, -2.3, -30, g, false); a.scale.y = 1.15; }
        for (let k = 0; k < 4; k++) { const s = mk(new THREE.BoxGeometry(.22, .22, 9), streakM, pick([-1, 1]) * rnd(18, 30), rnd(-1.5, 2), -rnd(0, 60), g, false); streaks.push(s); }
        return g;
      },
      tick(dt) { for (const s of streaks) { s.position.z -= dt * 120; if (s.position.z < -L) s.position.z += L; } },
      hazard() {
        const g = new THREE.Group(), x = rnd(-13, 13);
        for (const yy of [-2.3, 18]) mk(new THREE.CylinderGeometry(1.6, 1.6, 1.2, 20), gold, x, yy, 0, g);
        const arc = mk(new THREE.CylinderGeometry(.5, .5, 20, 10), glow(0x9ffcff, 3.2), x, 7.8, 0, g, false);
        const halo = mk(new THREE.CylinderGeometry(1.3, 1.3, 20, 14), M.glowAdd(0x3ab8ff, 1.2, .45), x, 7.8, 0, g, false);
        return { g, boxes: [[x - 1.5, -2.3, -1.5, x + 1.5, 18, 1.5]], flicker: [arc, halo] };
      },
    };
  },

  caseOut() {
    const caseM = std(0x15171c, .35, .55), glassM = new THREE.MeshPhysicalMaterial({ color: 0xbfe4ff, transparent: true, opacity: .18, roughness: .03, clearcoat: 1 });
    const fans = [];
    return {
      ground: { canvas: T.wood(), tile: 70, rough: .5, metal: 0, color: 0x6e5a4a },
      sky: [0x0e1530, 0x3b2f5a, 0x1a1424], fog: [0x33294f, 75, 400], exposure: .9,
      light: { sun: 0xffe2c0, sunI: 2.0, hs: 0xb0a0ff, hg: 0x1c1410, hi: .7 },
      chunk(i) {
        const g = new THREE.Group();
        for (const s of [1, -1]) {
          const c = new THREE.Group(); c.position.set(s * 56, 28, -L / 2); g.add(c);
          mk(rbox(36, 60, 56, 2), caseM, 0, 0, 0, c, false);
          mk(new THREE.PlaneGeometry(54, 56).rotateY(-s * Math.PI / 2), glassM, -s * 18.1, 0, 0, c, false);
          for (let k = 0; k < 3; k++) { const f = M.buildFan({ ring: [0xff3df0, 0x3de8ff, 0xffd23d][k] }); f.scale.setScalar(4.4); f.rotation.y = -s * Math.PI / 2; f.position.set(-s * 14, 12 - k * 15, 14); c.add(f); fans.push(f); }
          mk(new THREE.BoxGeometry(.5, 6, 30), M.rainbowMat(2.2), -s * 15, -10, -6, c, false);
          mk(new THREE.BoxGeometry(.5, 3, 34), glow(0xff3ad1, 2.2), -s * 15, 18, -6, c, false);
        }
        if (i % 2) {
          const mouse = new THREE.Group(); mouse.position.set(pick([-1, 1]) * 28, -2.3, -30); g.add(mouse);
          const b = mk(new THREE.SphereGeometry(4, 32, 18, 0, TAU, 0, Math.PI / 2), phys(0x101216), 0, 0, 0, mouse); b.scale.set(1, .7, 1.6);
          mk(new THREE.TorusGeometry(4, .15, 8, 48).rotateX(Math.PI / 2), M.rainbowMat(2.2), 0, .2, 0, mouse, false).scale.set(1, 1.6, 1);
        }
        return g;
      },
      tick(dt) { for (const f of fans) f.userData.rot.rotation.z += dt * 5; },
      hazard: null,
    };
  },

  caseIn() {
    const wallM = std(0x1b1e24, .4, .6), ram = M.rainbowTex().clone(); ram.needsUpdate = true;
    const rgbM = new THREE.MeshBasicMaterial({ map: ram, toneMapped: false, color: new THREE.Color(2.3, 2.3, 2.3) });
    const fans = [];
    return {
      ground: { canvas: T.pcb('#2a2f38', '#93a1b3', '#e7ebf0'), tile: 70, rough: .45, metal: .3 },
      sky: [0x05060f, 0x1c2147, 0x0b0d1a], fog: [0x1a1f40, 70, 380], exposure: .95,
      light: { sun: 0xe8ecff, sunI: 1.7, hs: 0x9aa8ff, hg: 0x0c0e18, hi: .8 },
      chunk(i) {
        const g = new THREE.Group();
        for (const s of [1, -1]) {
          mk(new THREE.BoxGeometry(2, 50, L), wallM, s * 48, 22.7, -L / 2, g, false);
          for (let k = 0; k < 3; k++) mk(new THREE.TorusGeometry(2.2, .5, 10, 28).rotateY(Math.PI / 2), std(0x0b0c0f, .8), s * 46.8, 4 + k * 10, -15 - k * 12, g, false);
          const f = M.buildFan({ ring: s > 0 ? 0x3de8ff : 0xff3df0 }); f.scale.setScalar(4.5); f.rotation.x = Math.PI / 2; f.position.set(s * 30, 38, -30); g.add(f); fans.push(f);
        }
        const gpu = new THREE.Group(); gpu.position.set(-28, 9, -L / 2); g.add(gpu);
        mk(rbox(18, 3.4, L - 6, .6), phys(0x2b3038, { metalness: .6 }), 0, 0, 0, gpu, false);
        mk(new THREE.BoxGeometry(18.2, .4, L - 6), rgbM, 0, 1.9, 0, gpu, false);
        for (const z of [-18, 0, 18]) { const f = M.buildFan({ ring: 0xffd23d }); f.scale.setScalar(1.9); f.rotation.x = Math.PI / 2; f.position.set(0, -1.9, z); gpu.add(f); fans.push(f); }
        [23, 27, 31].forEach(x => { const r = M.buildRam(L - 6, 0xf3f5f8, rgbM); r.position.set(x, -2.3, -L / 2); g.add(r); });
        if (i % 2 === 0) { const shroud = mk(rbox(80, 6, L, .5), std(0x16181d, .45, .4), 0, -5, -L / 2, g, false); shroud.position.y = -5.3; }
        return g;
      },
      tick(dt) { for (const f of fans) f.userData.rot.rotation.z += dt * 6; ram.offset.x += dt * .25; },
      hazard: null,
    };
  },
};

export function makeEnv(name) { return ENV[name](); }
export function makeHazard(envName, envObj) {
  if (envObj.hazard) return envObj.hazard();
  const pool = ['keyboard', 'aio', 'gpu', 'ram', 'io', 'cpu'];
  const e = (makeHazard._c ||= {}); const n = pick(pool);
  e[n] ||= ENV[n]();
  return e[n].hazard();
}

/* ---------------- stage list ---------------- */
export const STAGES = [
  { name: 'The Keyboard', sub: 'Mechanical switches · RGB underglow', envs: ['keyboard'], roster: ['capacitor', 'resistor', 'screw', 'led'], boss: { taunts: ["You'll never press me. I'm the biggest key on the board.", 'Stop. MASHING. ME!', 'Ctrl+Z! CTRL+Z! Why is nothing undoing?!', 'Spacebar... released...'], id: 'keyboard', name: 'Spacebar Titan', atk: ['aimedBurst', 'fan', 'minions', 'spiral', 'ring'] } },
  { name: 'AIO Cooler', sub: 'Radiator fins · coolant loops · 140 mm fans', envs: ['aio'], roster: ['fan', 'screw', 'capacitor', 'toroid'], boss: { taunts: ['My coolant flows at 3,000 RPM, kid.', "You're making me run hot!", 'Thermal throttling engaged... wait, that makes me WEAKER—', 'Gurgle... leak... detected...'], id: 'aio', name: 'Pump Hydra', atk: ['spiral', 'aimedBurst', 'ring', 'minions', 'fan'] } },
  { name: 'Graphics Card', sub: 'VRAM fields · power stages · the GPU die', envs: ['gpu'], roster: ['toroid', 'capacitor', 'transistor', 'chip'], boss: { taunts: ["I render worlds in 8K. You're about six pixels.", 'My fans are getting louder. That is bad news for you.', 'Ray-traced RAGE MODE!', 'Display driver has stopped responding...'], id: 'gpu', name: 'Gigacore Colossus', atk: ['fan', 'laser', 'aimedBurst', 'spiral', 'mines'] } },
  { name: 'Northbridge & RAM', sub: 'DIMM canyons · memory controller', envs: ['ram'], roster: ['chip', 'resistor', 'crystal', 'transistor'], boss: { taunts: ['I remember every move you are going to make.', 'Allocating more bullets...', 'OUT OF MEMORY? NEVER! ...probably never.', 'Segmentation fault (core dumped)'], id: 'ram', name: 'Memory Controller', atk: ['ring', 'laser', 'minions', 'fan', 'mines'] } },
  { name: 'Rear I/O', sub: 'USB, HDMI, LAN and audio ports', envs: ['io'], roster: ['usb', 'led', 'screw', 'capacitor'], boss: { taunts: ['It takes you three tries to plug in a USB stick.', 'All ports open. Bullets incoming.', 'WRONG WAY UP! FLIP IT! FLIP IT AGAIN!', 'Device disconnected. *ba-dum*'], id: 'io', name: 'I/O Fortress', atk: ['aimedBurst', 'mines', 'laser', 'spiral', 'ring'] } },
  { name: 'Gaming Monitor', sub: '240 Hz · millions of subpixels', envs: ['monitor'], roster: ['cursor', 'led', 'electron', 'chip'], boss: { taunts: ["I've watched you rage-quit for years.", 'Your FPS is dropping. Mine is fine.', 'Screen tearing! My FACE is tearing!', 'No signal...'], id: 'monitor', name: 'Panel Overlord', atk: ['spiral', 'laser', 'fan', 'mines', 'ring'] } },
  { name: 'The CPU', sub: 'Silicon city · 64 cores at 6 GHz', envs: ['cpu'], roster: ['electron', 'transistor', 'crystal', 'chip'], boss: { taunts: ['Sixty-four cores. One of you. Do the math.', 'Boosting clocks to 7 GHz!', 'Thermal limit? I AM the thermal limit!', 'Halt and catch fire...'], id: 'cpu', name: 'Core Prime', atk: ['spiral', 'laser', 'ring', 'aimedBurst', 'mines', 'fan'] } },
  { name: 'The Whole Rig', sub: 'Outside the case, then inside it', envs: ['caseOut', 'caseIn'], roster: ['capacitor', 'fan', 'chip', 'usb', 'cursor', 'electron', 'toroid', 'led'], boss: { taunts: ['I contain everything. Including your defeat.', 'Spinning up all nine RGB fans!', 'Cable management... ABANDONED!', 'Shutting down... did you remember... to save...'], id: 'case', name: 'The Case', atk: ['spiral', 'laser', 'minions', 'fan', 'mines', 'ring', 'aimedBurst'] } },
];
