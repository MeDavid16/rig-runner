// Themed environmental obstacles: three extra designs per environment, mixed with each stage's original hazard.
// Every builder returns { g, boxes, anim? } where boxes are [x0, y0, z0, x1, y1, z1] in obstacle-local space
// (collision + the red warning outline), and anim(h, dt, t) may move parts (and their boxes).
// Geometry and materials are cached and flagged `keep`, so spawning an obstacle never uploads new GPU data.
import * as THREE from 'three';
import * as M from './models.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];
const GEO = {}, MAT = {};
const geo = (k, f) => { if (!GEO[k]) { GEO[k] = f(); GEO[k].userData.keep = true; } return GEO[k]; };
const mat = (k, f) => MAT[k] || (MAT[k] = f());
const add = (g, geom, m, x, y, z) => { const o = new THREE.Mesh(geom, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
const GY = -2.3, TOP = 24;   // floor height, and a ceiling high enough to block the lane top
const TPL = {};
const tpl = (k, f) => { if (!TPL[k]) { TPL[k] = f(); TPL[k].traverse(c => { if (c.geometry) c.geometry.userData.keep = true; for (const u in c.userData) if (c.userData[u] && typeof c.userData[u] === 'object') delete c.userData[u]; }); } const o = TPL[k].clone(); o.userData.rot = o.getObjectByName('rot'); return o; };
const fan = ring => tpl('fan' + ring, () => M.buildFan({ ring }));
const lbl = (k, text, opt) => mat('lbl' + k, () => new THREE.MeshBasicMaterial({ map: M.labelTex(text, opt), transparent: true, toneMapped: false }));

/* --------------------------------------------------------------------------------------------- keyboard */
const KEYCOL = [0x2e3440, 0x1f8f7a, 0xb5523a, 0x6b4fd8];
function keycap(g, x, y, h, w = 6, d = 6, text) {
  const m = mat('kc' + (text || '') + w, () => M.phys(pick(KEYCOL), { roughness: .45, clearcoat: .4 }));
  add(g, geo(`kc${w}x${h | 0}`, () => M.rbox(w, h, d, .9)), m, x, y + h / 2, 0);
  if (text) { const p = new THREE.Mesh(geo('kcl' + w, () => new THREE.PlaneGeometry(Math.min(w * .7, 5), 2.6)), lbl(text, text, { w: 256, h: 128, size: 64, color: '#e4ecf8' })); p.position.set(x, y + h - .3, d / 2 + .02); g.add(p); }
  add(g, geo('kcg' + w, () => new THREE.BoxGeometry(w + .4, .4, d + .4)), mat('rgb', () => M.glow(0xff3df0, 2)), x, y - .1, 0);
}
const OB_keyboard = [
  () => { // wall of tall keycaps with one gap to slip through
    const g = new THREE.Group(), gap = rnd(-11, 11), boxes = [];
    for (let x = -15; x <= 15; x += 6.6) { if (Math.abs(x - gap) < 4.4) continue; const h = Math.round(rnd(16, 22)); keycap(g, x, GY, h, 6, 6, pick(['W', 'A', 'S', 'D', 'Q', 'E', 'R', 'F'])); boxes.push([x - 3, GY, -3, x + 3, GY + h, 3]); }
    return { g, boxes };
  },
  () => { // a giant spacebar that bobs up and down: fly over or under it
    const g = new THREE.Group(), w = rnd(24, 30), x = rnd(-6, 6), bar = new THREE.Group(); g.add(bar);
    add(bar, geo('space', () => M.rbox(w, 3.2, 6, 1)), mat('spaceM', () => M.phys(0xe6e9ef, { roughness: .4, clearcoat: .5 })), x, 0, 0);
    const p = new THREE.Mesh(geo('spaceL', () => new THREE.PlaneGeometry(10, 2)), lbl('sp', 'SPACE', { w: 512, h: 128, size: 80, color: '#59606e' })); p.position.set(x, 0, 3.02); bar.add(p);
    const y0 = rnd(6, 10), amp = 4, ph = rnd(0, 6), box = [x - w / 2, 0, -3, x + w / 2, 0, 3];
    return { g, boxes: [box], anim: (h, dt, t) => { const y = y0 + Math.sin(t * 1.6 + ph) * amp; bar.position.y = y; box[1] = y - 1.6; box[4] = y + 1.6; } };
  },
  () => { // keys rain down from above as you approach
    const g = new THREE.Group(), boxes = [], parts = [];
    for (let i = 0; i < 4; i++) { const k = new THREE.Group(); g.add(k); const x = -13 + i * 8.7 + rnd(-1.5, 1.5); if (Math.random() < .3) continue; keycap(k, 0, 0, 5, 5, 5, pick(['Esc', 'Tab', 'Ctrl', 'Alt', 'F5'])); k.position.x = x; const ty = rnd(2, 9), b = [x - 2.5, 0, -2.5, x + 2.5, 0, 2.5]; boxes.push(b); parts.push([k, ty, b]); }
    return { g, boxes, anim: (h) => { const u = Math.min(1, Math.max(0, (h.z + 200) / 140)); for (const [k, ty, b] of parts) { const y = ty + (1 - u * u) * 30; k.position.y = y; b[1] = y - .3; b[4] = y + 5.3; } } };
  },
];

/* --------------------------------------------------------------------------------------------- aio cooler */
const finM = () => mat('fin', () => M.std(0xc9d2dc, .25, 1));
const OB_aio = [
  () => { // radiator gate: fin blocks top and bottom, fly through the slot
    const g = new THREE.Group(), gy = Math.round(rnd(5, 11)), half = 2.6, boxes = [];
    for (const [y0, y1] of [[GY, gy - half], [gy + half, TOP]]) { const h = y1 - y0; for (let x = -17; x <= 17; x += 1.1) add(g, geo('rfin' + (h | 0), () => new THREE.BoxGeometry(.18, h, 3)), finM(), x, (y0 + y1) / 2, 0); add(g, geo('rcap' + (h | 0), () => new THREE.BoxGeometry(36, .5, 3.4)), mat('blk', () => M.std(0x1a1d23, .5, .4)), 0, y0 === GY ? y1 : y0, 0); boxes.push([-18, y0, -1.6, 18, y1, 1.6]); }
    add(g, geo('slotglow', () => new THREE.BoxGeometry(36, .12, .3)), mat('cool', () => M.glow(0x2ad8ff, 2)), 0, gy, 1.7);
    return { g, boxes };
  },
  () => { // two big fans spinning side by side with a gap between them
    const g = new THREE.Group(), cx = rnd(-5, 5), boxes = [], fans = [];
    for (const s of [-1, 1]) { const f = fan(0x37d8ff); f.scale.setScalar(2.3); const x = cx + s * 9, y = rnd(5, 11); f.position.set(x, y, 0); g.add(f); fans.push(f); boxes.push([x - 3.5, y - 3.5, -1, x + 3.5, y + 3.5, 1]); }
    return { g, boxes, anim: (h, dt) => { for (const f of fans) { const r = f.userData.rot; if (r) r.rotation.z += dt * 10; } } };
  },
  () => { // coolant tube crossing the lane at a random height, with pump blocks
    const g = new THREE.Group(), y = rnd(4, 12), boxes = [[-18, y - 1.4, -1.4, 18, y + 1.4, 1.4]];
    add(g, geo('tube', () => new THREE.CylinderGeometry(1.2, 1.2, 38, 20).rotateZ(Math.PI / 2)), mat('tubeM', () => new THREE.MeshPhysicalMaterial({ color: 0x9fe8ff, roughness: .1, clearcoat: 1, transmission: 0, opacity: .85, transparent: true })), 0, y, 0);
    add(g, geo('tubeCore', () => new THREE.CylinderGeometry(.7, .7, 38, 12).rotateZ(Math.PI / 2)), mat('cool', () => M.glow(0x2ad8ff, 2)), 0, y, 0);
    for (const x of [-12, 12]) { add(g, geo('pump', () => M.rbox(3.6, 3.6, 3.6, .6)), mat('blk', () => M.std(0x1a1d23, .5, .4)), x, y, 0); boxes.push([x - 1.8, y - 1.8, -1.8, x + 1.8, y + 1.8, 1.8]); }
    return { g, boxes };
  },
];

/* --------------------------------------------------------------------------------------------- gpu */
const OB_gpu = [
  () => { // capacitor forest
    const g = new THREE.Group(), boxes = [];
    for (let i = 0; i < 6; i++) { const x = rnd(-15, 15), h = Math.round(rnd(9, 17)), r = rnd(1.4, 2.2); if (boxes.some(b => Math.abs((b[0] + b[3]) / 2 - x) < 5)) continue;
      add(g, geo('cap' + (h | 0), () => new THREE.CylinderGeometry(1, 1, h, 24)), mat('capB', () => M.std(0x1c1f25, .4, .3)), x, GY + h / 2, 0).scale.set(r, 1, r);
      add(g, geo('capT', () => new THREE.CylinderGeometry(1.05, 1.05, .6, 24)), mat('capT', () => M.std(0xe0e5eb, .2, 1)), x, GY + h, 0).scale.set(r, 1, r);
      boxes.push([x - r, GY, -r, x + r, GY + h, r]); }
    return { g, boxes };
  },
  () => { // copper heat pipes at two heights
    const g = new THREE.Group(), boxes = [], ys = [rnd(3, 6), rnd(10, 13)];
    for (const y of ys) { add(g, geo('hp', () => new THREE.CylinderGeometry(.9, .9, 38, 16).rotateZ(Math.PI / 2)), mat('cu', () => M.std(0xd9823f, .22, 1)), 0, y, 0); boxes.push([-18, y - .9, -.9, 18, y + .9, .9]); }
    return { g, boxes };
  },
  () => { // VRAM chips sliding side to side
    const g = new THREE.Group(), boxes = [], parts = [];
    for (let i = 0; i < 3; i++) { const c = new THREE.Group(); g.add(c); add(c, geo('vram', () => M.rbox(7, 4.5, 7, .5)), mat('vramM', () => M.std(0xffffff, .3, .3, { map: M.labelTex('GDDR7', { w: 256, h: 256, size: 56, color: '#d6dbe3', bg: '#121418' }) })), 0, 0, 0);
      const y = 3 + i * 4.2, ph = rnd(0, 6), sp = rnd(.8, 1.4), b = [0, y - 2.25, -3.5, 0, y + 2.25, 3.5]; boxes.push(b); parts.push([c, y, ph, sp, b]); }
    return { g, boxes, anim: (h, dt, t) => { for (const [c, y, ph, sp, b] of parts) { const x = Math.sin(t * sp + ph) * 11; c.position.set(x, y, 0); b[0] = x - 3.5; b[3] = x + 3.5; } } };
  },
];

/* --------------------------------------------------------------------------------------------- ram */
const OB_ram = [
  () => { // a row of DIMM sticks with one gap
    const g = new THREE.Group(), gap = rnd(-11, 11), boxes = [];
    for (let x = -15; x <= 15; x += 4.2) { if (Math.abs(x - gap) < 3.4) continue; const d = tpl('dimm', () => { const q = new THREE.Group();
        add(q, geo('dPcb', () => new THREE.BoxGeometry(.5, 15, 7)), mat('dPcbM', () => M.std(0x1e5c3a, .6, 0)), 0, 7.5, 0);
        add(q, geo('dSpr', () => M.rbox(1.4, 12, 6.6, .3)), mat('dSprM', () => M.phys(0x2b2f38, { metalness: .8, roughness: .3 })), 0, 7, 0);
        add(q, geo('dTop', () => new THREE.BoxGeometry(1.3, 1.4, 6.4)), mat('dTopM', () => M.glow(0xff3df0, 2.2)), 0, 13.8, 0);
        add(q, geo('dSlot', () => new THREE.BoxGeometry(2, 1.6, 8)), mat('blk', () => M.std(0x1a1d23, .5, .4)), 0, .2, 0); return q; });
      d.position.set(x, GY, 0); g.add(d); boxes.push([x - .8, GY, -3.5, x + .8, GY + 14.6, 3.5]); }
    return { g, boxes };
  },
  () => { // data barriers: glowing bars that slide up and down
    const g = new THREE.Group(), boxes = [], parts = [];
    for (let i = 0; i < 2; i++) { const bar = add(g, geo('dbar', () => new THREE.BoxGeometry(36, .8, .8)), mat('dbarM' + i, () => M.glow(i ? 0xff3df0 : 0x3dd2ff, 2.4)), 0, 0, i * 6); const ph = i * Math.PI, b = [-18, 0, i * 6 - .6, 18, 0, i * 6 + .6]; boxes.push(b); parts.push([bar, ph, b]); }
    return { g, boxes, anim: (h, dt, t) => { for (const [bar, ph, b] of parts) { const y = 8 + Math.sin(t * 1.4 + ph) * 6; bar.position.y = y; b[1] = y - .5; b[4] = y + .5; } } };
  },
  () => { // memory controller block parked in the lane
    const g = new THREE.Group(), x = rnd(-9, 9), y = rnd(4, 10), w = rnd(12, 16);
    add(g, geo('mc', () => M.rbox(1, 1, 1, .08)), mat('mcM', () => M.std(0x23262d, .35, .6, { map: M.labelTex('NB-X', { w: 256, h: 256, size: 70, color: '#c8ccd6', bg: '#202329' }) })), x, y, 0).scale.set(w, 7, 7);
    add(g, geo('mcg', () => new THREE.BoxGeometry(1, .3, 1)), mat('mcG', () => M.glow(0xb06bff, 2)), x, y - 3.6, 0).scale.set(w + .6, 1, 7.6);
    return { g, boxes: [[x - w / 2, y - 3.5, -3.5, x + w / 2, y + 3.5, 3.5]] };
  },
];

/* --------------------------------------------------------------------------------------------- rear i/o */
const plugM = () => mat('plug', () => M.std(0x2b2f36, .4, .5));
const OB_io = [
  () => { // giant plugs lowered from above
    const g = new THREE.Group(), boxes = [], parts = [];
    for (let i = 0; i < 3; i++) { const x = -12 + i * 12 + rnd(-2, 2), p = new THREE.Group(); g.add(p); p.position.x = x;
      add(p, geo('plugB', () => M.rbox(5, 7, 5, .6)), plugM(), 0, 3.5, 0); add(p, geo('plugT', () => new THREE.BoxGeometry(3.4, 2.6, 1.8)), mat('chrome', () => M.std(0xdfe5ea, .15, 1)), 0, -1.2, 0);
      add(p, geo('plugC', () => new THREE.CylinderGeometry(.6, .6, 30, 10)), plugM(), 0, 22, 0);
      const ty = rnd(4, 10), b = [x - 2.5, 0, -2.5, x + 2.5, 0, 2.5]; boxes.push(b); parts.push([p, ty, b]); }
    return { g, boxes, anim: (h) => { const u = Math.min(1, Math.max(0, (h.z + 220) / 150)); for (const [p, ty, b] of parts) { const y = ty + (1 - u) * 20; p.position.y = y; b[1] = y - 2.5; b[4] = TOP; } } };
  },
  () => { // curtain of hanging cables, staggered
    const g = new THREE.Group(), boxes = [];
    for (let x = -16; x <= 16; x += rnd(3.4, 5)) { if (Math.random() < .35) continue; const len = Math.round(rnd(10, 20)); add(g, geo('cab' + (len | 0), () => new THREE.CylinderGeometry(.55, .55, len, 10)), mat('cabM', () => M.std(0x15171b, .7, .1)), x, TOP - len / 2, 0); add(g, geo('cabT', () => M.rbox(1.6, 1.8, 1.6, .3)), mat('chrome', () => M.std(0xdfe5ea, .15, 1)), x, TOP - len, 0); boxes.push([x - .8, TOP - len - .9, -.8, x + .8, TOP, .8]); }
    return { g, boxes };
  },
  () => { // HDMI slab with a port-shaped hole to fly through
    const g = new THREE.Group(), hx = rnd(-7, 7), hy = rnd(5, 10), hw = 5, hh = 3, boxes = [], m = mat('slab', () => M.std(0x30353d, .45, .5));
    const parts = [[-18, GY, hx - hw, TOP], [hx + hw, GY, 18, TOP], [hx - hw, GY, hx + hw, hy - hh], [hx - hw, hy + hh, hx + hw, TOP]];
    for (const [x0, y0, x1, y1] of parts) { add(g, geo('slabU', () => new THREE.BoxGeometry(1, 1, 1.4)), m, (x0 + x1) / 2, (y0 + y1) / 2, 0).scale.set(x1 - x0, y1 - y0, 1); boxes.push([x0, y0, -.7, x1, y1, .7]); }
    for (const [x, y, w, t] of [[hx, hy + hh, hw * 2, .3], [hx, hy - hh, hw * 2, .3], [hx - hw, hy, .3, hh * 2], [hx + hw, hy, .3, hh * 2]]) add(g, geo('hdmiRim', () => new THREE.BoxGeometry(1, 1, .2)), mat('hdmiG', () => M.glow(0xffb02e, 2.2)), x, y, .8).scale.set(w, t, 1);
    return { g, boxes };
  },
];

/* --------------------------------------------------------------------------------------------- monitor */
const OB_monitor = [
  () => { // error popup window sliding across
    const g = new THREE.Group(), w = rnd(14, 18), hgt = rnd(8, 11), y = rnd(5, 9), win = new THREE.Group(); g.add(win);
    add(win, geo('popup', () => new THREE.BoxGeometry(1, 1, .6)), mat('popM', () => M.std(0xaeb6c4, .6, 0)), 0, 0, 0).scale.set(w, hgt, 1);
    add(win, geo('popBar', () => new THREE.BoxGeometry(1, 1, .7)), mat('popBarM', () => M.glow(0x2f6bff, 1.4)), 0, hgt / 2 - .6, 0).scale.set(w, 1.2, 1);
    const t = new THREE.Mesh(geo('popTxt', () => new THREE.PlaneGeometry(10, 3)), lbl('err', 'FATAL ERROR', { w: 512, h: 128, size: 72, color: '#d22b3b' })); t.position.z = .36; win.add(t);
    const ph = rnd(0, 6), b = [0, y - hgt / 2, -.4, 0, y + hgt / 2, .4];
    return { g, boxes: [b], anim: (h, dt, tt) => { const x = Math.sin(tt * .9 + ph) * 9; win.position.set(x, y, 0); b[0] = x - w / 2; b[3] = x + w / 2; } };
  },
  () => { // cluster of dead-pixel cubes
    const g = new THREE.Group(), boxes = [], cx = rnd(-8, 8), cy = rnd(4, 10);
    for (let i = 0; i < 7; i++) { const x = cx + rnd(-7, 7), y = cy + rnd(-4, 4), s = rnd(2.4, 3.6); add(g, geo('px', () => new THREE.BoxGeometry(1, 1, 1)), mat('pxM' + (i % 3), () => M.glow([0xff2a5a, 0x2aff8a, 0x3a6bff][i % 3], 1.2)), x, y, 0).scale.setScalar(s); boxes.push([x - s / 2, y - s / 2, -s / 2, x + s / 2, y + s / 2, s / 2]); }
    return { g, boxes };
  },
  () => { // a giant cursor swooping across the lane
    const g = new THREE.Group(), sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0, -10); sh.lineTo(2.6, -7.6); sh.lineTo(4.4, -11.6); sh.lineTo(6, -10.8); sh.lineTo(4.2, -7); sh.lineTo(7.6, -7); sh.closePath();
    const c = add(g, geo('cursor', () => new THREE.ExtrudeGeometry(sh, { depth: 1.2, bevelEnabled: true, bevelSize: .15, bevelThickness: .15 })), mat('curM', () => M.std(0xc8ccd4, .4, 0)), 0, 0, 0);
    const ph = rnd(0, 6), b = [0, 0, -.8, 0, 0, 1.4];
    return { g, boxes: [b], anim: (h, dt, t) => { const x = Math.sin(t * 1.2 + ph) * 12, y = 13 + Math.cos(t * 1.2 + ph) * 3; c.position.set(x - 3.8, y, 0); b[0] = x - 3.8; b[3] = x + 3.8; b[1] = y - 11.6; b[4] = y; } };
  },
];

/* --------------------------------------------------------------------------------------------- cpu */
const OB_cpu = [
  () => { // transistor gate pillars with glowing tops
    const g = new THREE.Group(), boxes = [], gap = rnd(-10, 10);
    for (let x = -15; x <= 15; x += 5) { if (Math.abs(x - gap) < 4) continue; const h = Math.round(rnd(12, 20)); add(g, geo('pil' + (h | 0), () => new THREE.BoxGeometry(2.6, h, 2.6)), mat('pilM', () => M.std(0x2a3140, .3, .7)), x, GY + h / 2, 0); add(g, geo('pilT', () => new THREE.BoxGeometry(2.8, .5, 2.8)), mat('pilG', () => M.glow(0x37d8ff, 2.4)), x, GY + h, 0); boxes.push([x - 1.3, GY, -1.3, x + 1.3, GY + h, 1.3]); }
    return { g, boxes };
  },
  () => { // electron arc between two pylons, sweeping vertically
    const g = new THREE.Group(), x0 = rnd(-16, -10), x1 = rnd(10, 16), arc = add(g, geo('arc', () => new THREE.CylinderGeometry(.35, .35, 1, 8).rotateZ(Math.PI / 2)), mat('arcM', () => M.glow(0x9fd8ff, 3.2)), 0, 0, 0);
    for (const x of [x0, x1]) add(g, geo('pyl', () => new THREE.CylinderGeometry(.9, 1.4, 26, 10)), mat('pylM', () => M.std(0x1b2230, .4, .8)), x, GY + 13, 0);
    arc.scale.x = x1 - x0; arc.position.x = (x0 + x1) / 2; const ph = rnd(0, 6), b = [x0, 0, -.6, x1, 0, .6];
    return { g, boxes: [b], anim: (h, dt, t) => { const y = 8 + Math.sin(t * 1.8 + ph) * 6; arc.position.y = y; arc.scale.y = arc.scale.z = .8 + Math.random() * .6; b[1] = y - .5; b[4] = y + .5; } };
  },
  () => { // stacked silicon die blocks with a gap
    const g = new THREE.Group(), boxes = [], gy = rnd(5, 11);
    for (const [y0, y1] of [[GY, gy - 2.8], [gy + 2.8, TOP]]) for (let x = -15; x <= 15; x += 7.5) { add(g, geo('die', () => new THREE.BoxGeometry(1, 1, 4)), mat('dieM', () => M.std(0x3a4660, .25, .9)), x, (y0 + y1) / 2, 0).scale.set(7, y1 - y0, 1); boxes.push([x - 3.5, y0, -2, x + 3.5, y1, 2]); }
    add(g, geo('dieLine', () => new THREE.BoxGeometry(36, .15, .2)), mat('pilG', () => M.glow(0x37d8ff, 2.4)), 0, gy - 2.8, 2.1);
    add(g, geo('dieLine', () => new THREE.BoxGeometry(36, .15, .2)), mat('pilG', () => M.glow(0x37d8ff, 2.4)), 0, gy + 2.8, 2.1);
    return { g, boxes };
  },
];

/* --------------------------------------------------------------------------------------------- the whole rig (outside, inside) */
const OB_caseOut = [
  () => { // a giant coffee mug on the desk
    const g = new THREE.Group(), x = rnd(-10, 10), r = 5, h = 12;
    add(g, geo('mug', () => new THREE.CylinderGeometry(r, r * .92, h, 32, 1, true)), mat('mugM', () => M.phys(pick([0xe8e2d6, 0x2b5fd9, 0xc23b3b]), { roughness: .3, clearcoat: .8, side: THREE.DoubleSide })), x, GY + h / 2, 0);
    add(g, geo('mugH', () => new THREE.TorusGeometry(2.6, .7, 10, 24, Math.PI)), mat('mugM2', () => M.phys(0xe8e2d6, { roughness: .3 })), x + r + .2, GY + h / 2, 0).rotation.z = -Math.PI / 2;
    add(g, geo('coffee', () => new THREE.CircleGeometry(4.8, 28).rotateX(-Math.PI / 2)), mat('cof', () => M.std(0x2a160c, .2, 0)), x, GY + h - 1, 0);
    return { g, boxes: [[x - r, GY, -r, x + r + 3, GY + h, r]] };
  },
  () => { // a stack of books
    const g = new THREE.Group(), x = rnd(-8, 8), boxes = []; let y = GY;
    for (let i = 0; i < 4; i++) { const t = rnd(2.2, 3.4), w = rnd(14, 18); add(g, geo('book', () => M.rbox(1, 1, 1, .05)), mat('bk' + i, () => M.std([0x8a2b2b, 0x2b4f8a, 0x2b7a4f, 0xc7a23b][i], .7, 0)), x + rnd(-1, 1), y + t / 2, 0).scale.set(w, t, 9); boxes.push([x - w / 2, y, -4.5, x + w / 2, y + t, 4.5]); y += t; }
    return { g, boxes };
  },
  () => { // desk lamp arm swinging across
    const g = new THREE.Group(), arm = new THREE.Group(); g.add(arm);
    add(arm, geo('lampArm', () => new THREE.CylinderGeometry(.55, .55, 26, 10).rotateZ(Math.PI / 2)), mat('lampM', () => M.std(0x1d2026, .3, .8)), 0, 0, 0);
    add(arm, geo('lampHead', () => new THREE.ConeGeometry(3, 4, 20, 1, true)), mat('lampM', () => M.std(0x1d2026, .3, .8)), 13, -1.5, 0);
    add(arm, geo('lampBulb', () => new THREE.SphereGeometry(1.2, 14, 10)), mat('bulb', () => M.glow(0xffe6a8, 2.6)), 13, -3, 0);
    const ph = rnd(0, 6), b = [0, 0, -.8, 0, 0, .8];
    return { g, boxes: [b], anim: (h, dt, t) => { const x = Math.sin(t * .8 + ph) * 8, y = 10 + Math.sin(t * 1.6 + ph) * 2.5; arm.position.set(x, y, 0); b[0] = x - 13; b[3] = x + 16; b[1] = y - 3.5; b[4] = y + .6; } };
  },
];
const OB_caseIn = [
  () => { // sagging graphics card spanning the top half
    const g = new THREE.Group(), y = rnd(9, 13);
    add(g, geo('gcard', () => M.rbox(30, 3, 9, .4)), mat('gcM', () => M.std(0x1c1f25, .4, .6)), 0, y, 0);
    for (const x of [-9, 0, 9]) { const f = fan(0xff4a8a); f.scale.setScalar(1.15); f.rotation.x = Math.PI / 2; f.position.set(x, y - 1.6, 0); g.add(f); }
    add(g, geo('gcStrip', () => new THREE.BoxGeometry(30, .25, .3)), mat('gcG', () => M.glow(0xff4a8a, 2.2)), 0, y + 1.6, 4.6);
    return { g, boxes: [[-15, y - 2.2, -4.5, 15, y + 1.5, 4.5]] };
  },
  () => { // vertical cable bundle columns
    const g = new THREE.Group(), boxes = [], gap = rnd(-10, 10);
    for (let x = -14; x <= 14; x += 7) { if (Math.abs(x - gap) < 4.5) continue; for (let k = 0; k < 4; k++) add(g, geo('cb', () => new THREE.CylinderGeometry(.45, .45, 28, 8)), mat('cbM' + k, () => M.std([0x1a1a1a, 0xd23b3b, 0xd9b23b, 0x1a1a1a][k], .6, 0)), x + (k % 2) * 1 - .5, GY + 14, (k > 1 ? 1 : 0) - .5); boxes.push([x - 1.2, GY, -1.2, x + 1.2, TOP, 1.2]); }
    return { g, boxes };
  },
  () => { // a PSU block with a spinning fan grille
    const g = new THREE.Group(), x = rnd(-8, 8), y = rnd(4, 9);
    add(g, geo('psu', () => M.rbox(14, 8, 9, .6)), mat('psuM', () => M.std(0x262a31, .45, .6)), x, y, 0);
    const f = fan(0x9fd8ff); f.scale.setScalar(1.5); f.position.set(x, y, 4.6); g.add(f);
    return { g, boxes: [[x - 7, y - 4, -4.5, x + 7, y + 4, 4.5]], anim: (h, dt) => { const r = f.userData.rot; if (r) r.rotation.z += dt * 12; } };
  },
];

export const OBSTACLES = { keyboard: OB_keyboard, aio: OB_aio, gpu: OB_gpu, ram: OB_ram, io: OB_io, monitor: OB_monitor, cpu: OB_cpu, caseOut: OB_caseOut, caseIn: OB_caseIn };

export function warmObstacles(name) { const g = new THREE.Group(); for (const f of OBSTACLES[name] || []) g.add(f().g); return g; }
