// Set pieces: extra themed landmarks dropped into scenery chunks so each stage keeps changing.
// Every piece builds into a chunk group spanning local z 0 … -60. The flight corridor (|x| < 17, y 1–15) stays clear.
import * as THREE from 'three';
import * as M from './models.js';
const { std, phys, glow, glowAdd, rbox, mk, labelPlane, TAU } = M;
const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[(Math.random() * a.length) | 0], side = () => (Math.random() < .5 ? -1 : 1);
const G0 = -2.3;
function inst(geo, mat, pts, cols) { const im = new THREE.InstancedMesh(geo, mat, pts.length), d = new THREE.Object3D(), c = new THREE.Color(); pts.forEach((p, i) => { d.position.set(p[0], p[1], p[2]); d.rotation.set(p[3] || 0, p[4] || 0, p[5] || 0); const s = p[6] ?? 1; Array.isArray(s) ? d.scale.set(...s) : d.scale.setScalar(s); d.updateMatrix(); im.setMatrixAt(i, d.matrix); if (cols) im.setColorAt(i, c.set(cols[i % cols.length])); }); im.receiveShadow = true; return im; }
const arch = (x0, x1, y, z, r, mat) => { const c = new THREE.CatmullRomCurve3([new THREE.Vector3(x0, G0, z), new THREE.Vector3(x0 * .6, y, z), new THREE.Vector3(x1 * .6, y, z), new THREE.Vector3(x1, G0, z)]); return new THREE.Mesh(new THREE.TubeGeometry(c, 48, r, 12), mat); };

export const PIECES = {
  keyboard: [
    function bigKeys(g) { // tower keys: ESC / ENTER / SHIFT / F12 at the sides
      const s = side();
      ['ESC', 'ENTER', 'SHIFT', 'F12', 'CTRL', 'ALT'].sort(() => Math.random() - .5).slice(0, 3).forEach((t, i) => {
        const h = rnd(7, 14), w = t.length > 3 ? 10 : 7, x = s * (28 + i * 2 + w / 2), z = -10 - i * 18;
        mk(rbox(w, h, 7, 1.1, 2), phys(pick([0x3a404d, 0x1f8f7a, 0xb5523a, 0x5b46a8]), { roughness: .4 }), x, G0 + h / 2, z, g, false);
        const l = labelPlane(t, w * .8, 2.4, { size: 90, color: '#e4ecf8' }); l.position.set(x, G0 + h - 2, z + 3.52); g.add(l);
        mk(new THREE.BoxGeometry(w + .6, .4, 7.6), glow(new THREE.Color().setHSL(Math.random(), 1, .55), 2), x, G0 + .2, z, g, false);
      });
    },
    function lightShow(g) { // RGB light beams shooting up from the board
      for (let i = 0; i < 8; i++) { const x = side() * rnd(20, 60), z = -rnd(2, 58), h = rnd(25, 60); mk(new THREE.CylinderGeometry(.5, 1.1, h, 10, 1, true), glowAdd(new THREE.Color().setHSL(Math.random(), 1, .5), 1.3, .45), x, G0 + h / 2, z, g, false); }
    },
    function keyRain(g) { // loose keycaps tumbling through the air
      for (let i = 0; i < 14; i++) { const x = side() * rnd(22, 55), y = rnd(6, 34), z = -rnd(2, 58); const k = mk(rbox(5, 2, 5, .8, 2), phys(pick([0x3a404d, 0x1f8f7a, 0xb5523a, 0x5b46a8, 0xd9d2c0])), x, y, z, g, false); k.rotation.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); }
    },
    function cableArch(g) { // a braided USB cable arching high over the flight path
      const z = -rnd(15, 45); g.add(arch(-60, 60, 34, z, 1.4, phys(0x1a1d24, { roughness: .55 })));
      for (const x of [-60, 60]) mk(rbox(4, 3, 6, .5), std(0xd8dee6, .2, 1), x, G0 + 1.5, z, g, false);
      for (let i = 0; i < 6; i++) mk(new THREE.TorusGeometry(1.6, .12, 6, 24).rotateY(Math.PI / 2), glow(0x3de8ff, 2), -25 + i * 10, 33.5 - Math.abs(-25 + i * 10) * .04, z, g, false);
    },
  ],
  aio: [
    function waterfall(g) { // glowing coolant cascades
      for (let i = 0; i < 3; i++) { const s = side(), x = s * rnd(28, 46), z = -8 - i * 18; mk(new THREE.PlaneGeometry(6, 34), glowAdd(0x2ad8ff, 1.1, .5), x, 15, z, g, false).rotation.y = -s * .5; mk(new THREE.CylinderGeometry(4, 4, .6, 24), glow(0x7ff0ff, 1.4), x, G0 + .3, z, g, false); }
    },
    function finCanyon(g) { // radiator walls closing in on both sides
      for (const s of [-1, 1]) g.add(inst(new THREE.BoxGeometry(14, 22, .25), std(0xd8dee6, .25, 1), Array.from({ length: 40 }, (_, i) => [s * 30, G0 + 11, -1 - i * 1.45])));
      for (const s of [-1, 1]) mk(new THREE.BoxGeometry(14.5, .6, 60), glow(0x3dffb0, 1.5), s * 30, G0 + 22, -30, g, false);
    },
    function reservoir(g) { // tall glass coolant reservoir with glowing liquid
      const s = side(), x = s * rnd(28, 40), z = -rnd(15, 45);
      mk(new THREE.CylinderGeometry(5, 5, 26, 32, 1, true), new THREE.MeshPhysicalMaterial({ color: 0xdff4ff, transparent: true, opacity: .25, roughness: .02, clearcoat: 1 }), x, G0 + 13, z, g, false);
      mk(new THREE.CylinderGeometry(4.6, 4.6, 18, 28), glow(0x2ad8ff, 1.1), x, G0 + 9, z, g, false);
      for (const y of [0, 26]) mk(new THREE.CylinderGeometry(5.4, 5.4, 1.2, 32), std(0x15171c, .3, .8), x, G0 + y, z, g, false);
    },
    function bubbles(g) { // clusters of air bubbles drifting beside the path
      const m = new THREE.MeshPhysicalMaterial({ color: 0xbff3ff, transparent: true, opacity: .22, roughness: 0, clearcoat: 1 });
      for (let i = 0; i < 18; i++) mk(new THREE.SphereGeometry(rnd(1, 4), 20, 14), m, side() * rnd(22, 55), rnd(2, 30), -rnd(2, 58), g, false);
    },
  ],
  gpu: [
    function powerConnector(g) { // giant 16-pin power connector with yellow wires
      const s = side(), x = s * 36, z = -rnd(20, 40);
      mk(rbox(16, 8, 8, .6), std(0x15171c, .5, .2), x, G0 + 4, z, g, false);
      for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) mk(new THREE.BoxGeometry(1.6, 1.6, .3), glow(0xffc23a, 1.6), x - 5 + c * 2, G0 + 3 + r * 2.6, z + 4.05, g, false);
      for (let i = 0; i < 6; i++) g.add(arch(x - 5 + i * 2, x + s * 40, 14 + i, z + 5, .45, phys(0xffd23d, { roughness: .4 })));
    },
    function capCity(g) { // a dense skyline of capacitors
      const pts = [], tops = []; for (let i = 0; i < 70; i++) { const x = side() * rnd(19, 60), z = -rnd(1, 59), h = rnd(2, 9); pts.push([x, G0 + h / 2, z, 0, 0, 0, [1, h, 1]]); tops.push([x, G0 + h + .06, z]); }
      g.add(inst(new THREE.CylinderGeometry(1.2, 1.2, 1, 18), phys(0x1c1f25, { roughness: .3 }), pts, ['#1c1f25', '#3a2f6b', '#1d3a6b']));
      g.add(inst(new THREE.CylinderGeometry(1.12, 1.12, .12, 18), std(0xe0e5eb, .2, 1), tops));
    },
    function ioBracket(g) { // giant PCIe bracket with display ports
      const s = side(), x = s * 44, z = -30;
      mk(new THREE.BoxGeometry(1.2, 40, 24), std(0xd8dee6, .25, 1), x, G0 + 20, z, g, false);
      for (let i = 0; i < 4; i++) { mk(new THREE.BoxGeometry(1.4, 3, 6), std(0x07080a, .6), x - s * .2, G0 + 8 + i * 6, z, g, false); mk(new THREE.BoxGeometry(1.5, .4, 4), glow(0x5fffd0, 1.6), x - s * .3, G0 + 8 + i * 6, z, g, false); }
    },
    function backplate(g) { // tall brushed backplate wall with vents and a glowing logo
      const s = side(), x = s * 40;
      mk(new THREE.BoxGeometry(1.5, 30, 58), std(0x8a939e, .3, .9), x, G0 + 15, -30, g, false);
      g.add(inst(new THREE.BoxGeometry(.4, 1, 6), std(0x111318, .6), Array.from({ length: 24 }, (_, i) => [x - s * .6, G0 + 4 + (i % 8) * 3, -10 - Math.floor(i / 8) * 16])));
      mk(new THREE.BoxGeometry(.3, 4, 14), glow(0x5fffd0, 2.2), x - s * .8, G0 + 24, -30, g, false);
    },
  ],
  ram: [
    function socketPins(g) { // a field of gold CPU-socket pins
      for (const s of [-1, 1]) { const pts = []; for (let i = 0; i < 18; i++) for (let j = 0; j < 14; j++) pts.push([s * (20 + i * 1.4), G0 + .6, -4 - j * 1.4]); g.add(inst(new THREE.ConeGeometry(.3, 1.2, 6), std(0xf0c050, .2, 1), pts)); }
    },
    function m2drive(g) { // an NVMe drive slab with chips and a label
      const s = side(), x = s * 30, z = -30;
      mk(new THREE.BoxGeometry(10, .6, 40), std(0x1e3a2a, .6), x, G0 + 1, z, g, false);
      for (let i = 0; i < 3; i++) mk(rbox(7, .8, 7, .2), std(0x121418, .4, .3), x, G0 + 1.6, z - 12 + i * 11, g, false);
      const l = labelPlane('NVMe 4TB', 8, 2, { size: 90, color: '#7ff3ff' }, 1.6); l.rotation.x = -Math.PI / 2; l.position.set(x, G0 + 2.1, z + 15); g.add(l);
      mk(new THREE.BoxGeometry(10.2, .2, 40.2), glow(0x7ff3ff, 1.4), x, G0 + .6, z, g, false);
    },
    function rgbTower(g) { // a stack of glowing rings
      const x = side() * rnd(26, 40), z = -rnd(10, 50);
      for (let i = 0; i < 10; i++) mk(new THREE.TorusGeometry(4 - i * .2, .35, 10, 40), glow(new THREE.Color().setHSL(i / 10, 1, .55), 2), x, G0 + 2 + i * 3, z, g, false).rotation.x = Math.PI / 2;
      mk(new THREE.CylinderGeometry(.6, .6, 32, 12), std(0x15171c, .4, .6), x, G0 + 16, z, g, false);
    },
    function coinCell(g) { // a giant CR2032 battery standing on edge
      const s = side(), x = s * 34, z = -rnd(15, 45);
      mk(new THREE.CylinderGeometry(9, 9, 2.4, 48).rotateZ(Math.PI / 2), std(0xdfe4ea, .15, 1), x, G0 + 9, z, g, false);
      const l = labelPlane('CR2032 3V', 10, 2.4, { size: 90, color: '#3a4250' }); l.rotation.y = -s * Math.PI / 2; l.position.set(x - s * 1.25, G0 + 9, z); g.add(l);
    },
  ],
  io: [
    function cableCanopy(g) { // cables strung overhead like a jungle canopy
      for (let i = 0; i < 5; i++) g.add(arch(-32, 32, rnd(24, 34), -rnd(4, 56), rnd(.5, 1), phys(pick([0x20242c, 0x2f8bff, 0x3cd64b, 0xff6fae]), { roughness: .5 })));
    },
    function giantPlug(g) { // an enormous HDMI plug lying beside the path
      const s = side(), x = s * 24, z = -30, grp = new THREE.Group(); grp.position.set(x, G0 + 3, z); grp.rotation.y = s * .5; g.add(grp);
      mk(rbox(10, 6, 14, 1.2), phys(0x1d2533), 0, 0, 0, grp, false); mk(new THREE.BoxGeometry(8, 2.6, 6), std(0xe3e8ee, .15, 1), 0, 0, 10, grp, false); mk(new THREE.BoxGeometry(6, .5, 1), glow(0xffd23d, 1.6), 0, 0, 13.1, grp, false);
      mk(new THREE.CylinderGeometry(2, 2, 24, 16).rotateX(Math.PI / 2), phys(0x20242c), 0, 0, -18, grp, false);
    },
    function router(g) { // a Wi-Fi router with antennas and blinking LEDs
      const s = side(), x = s * 32, z = -rnd(15, 45);
      mk(rbox(16, 3, 10, .8), phys(0x15171c), x, G0 + 1.5, z, g, false);
      for (let i = 0; i < 4; i++) { const a = mk(new THREE.CylinderGeometry(.5, .5, 14, 10), std(0x15171c, .5), x - 6 + i * 4, G0 + 9, z - 4, g, false); a.rotation.z = (i - 1.5) * .18; }
      for (let i = 0; i < 6; i++) mk(new THREE.SphereGeometry(.3, 8, 6), glow(i % 2 ? 0x33ff66 : 0x3de8ff, 3), x - 5 + i * 2, G0 + 3.1, z + 5, g, false);
    },
    function jackRings(g) { // floating rings in audio-jack colors
      [0x3cd64b, 0xff6fae, 0x3aa8ff, 0xff9a2e].forEach((c, i) => { for (const s of [-1, 1]) mk(new THREE.TorusGeometry(3, .4, 12, 40), glow(c, 2), s * 24, 18 + Math.sin(i) * 3, -6 - i * 15, g, false).rotation.y = Math.PI / 2; });
    },
  ],
  monitor: [
    function taskbar(g) { // a giant glowing taskbar with app icons
      const s = side(), x = s * 30; mk(new THREE.BoxGeometry(2, 4, 58), phys(0x1a1d2a), x, G0 + 2, -30, g, false);
      for (let i = 0; i < 9; i++) mk(rbox(.6, 2.6, 2.6, .4), glow(new THREE.Color().setHSL(i / 9, .9, .55), 1.8), x - s * 1.2, G0 + 2, -5 - i * 6, g, false);
    },
    function glyphs(g) { // floating code glyphs
      ['>_', '{ }', '01', '</>', 'FPS', 'Ctrl', '#!'].sort(() => Math.random() - .5).slice(0, 4).forEach((t, i) => { const l = labelPlane(t, 9, 4.5, { size: 110, color: pick(['#7ff3ff', '#ff7ad9', '#ffd23d', '#59ffa0']) }, 1.8); l.position.set(side() * rnd(24, 40), rnd(8, 26), -6 - i * 14); l.rotation.y = -Math.sign(l.position.x) * .4; g.add(l); });
    },
    function cursorTrail(g) { // a giant cursor with fading ghost copies
      const s = side(), x0 = s * 30;
      for (let i = 0; i < 5; i++) { const c = M.ENEMY.cursor(); c.scale.setScalar(4 - i * .3); c.position.set(x0 + s * i * 3, 14 + i * 2, -10 - i * 9); c.rotation.z = .3; c.traverse(o => { if (o.isMesh && i) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 1 - i * .18; } }); g.add(c); }
    },
    function progressBars(g) { // loading bars that never quite finish
      for (let i = 0; i < 4; i++) { const s = side(), x = s * rnd(24, 36), y = rnd(6, 24), z = -5 - i * 14, w = 14, p = rnd(.3, .97);
        mk(new THREE.BoxGeometry(w, 1.4, .3), std(0x1a1d2a, .5), x, y, z, g, false).rotation.y = -s * .35;
        const b = mk(new THREE.BoxGeometry(w * p, 1, .35), glow(0x59ffa0, 1.8), x - s * Math.cos(.35) * w * (1 - p) / 2, y, z + Math.sin(.35) * w * (1 - p) / 2 * s, g, false); b.rotation.y = -s * .35; }
    },
  ],
  cpu: [
    function cacheGrid(g) { // fields of tiny glowing SRAM cells
      for (const s of [-1, 1]) { const pts = [], cols = []; for (let i = 0; i < 14; i++) for (let j = 0; j < 20; j++) { pts.push([s * (20 + i * 1.5), G0 + .4, -2 - j * 2.8]); cols.push(new THREE.Color().setHSL(.45 + ((i + j) % 6) * .04, 1, .5).multiplyScalar(1.6)); } g.add(inst(new THREE.BoxGeometry(1, .5, 2), new THREE.MeshBasicMaterial({ toneMapped: false }), pts, cols)); }
    },
    function pillars(g) { // electron stream pillars
      for (let i = 0; i < 6; i++) { const x = side() * rnd(20, 50), z = -rnd(4, 56); mk(new THREE.CylinderGeometry(.35, .35, 50, 8), glow(0x9ffcff, 2.4), x, 22, z, g, false); mk(new THREE.CylinderGeometry(1.4, 1.4, 50, 14, 1, true), glowAdd(0x3ab8ff, .8, .3), x, 22, z, g, false); }
    },
    function wafers(g) { // floating silicon wafers
      for (let i = 0; i < 3; i++) { const w = new THREE.Group(); w.position.set(side() * rnd(30, 50), rnd(12, 30), -8 - i * 20); w.rotation.set(rnd(-.6, .6), rnd(0, 6), rnd(-.4, .4)); g.add(w);
        mk(new THREE.CylinderGeometry(9, 9, .3, 48), std(0xb8c2d8, .1, 1), 0, 0, 0, w, false);
        { const pm = new THREE.Mesh(new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: M.ctex(M.cvs(128, 128, (x) => { for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) { x.fillStyle = `hsl(${(a * 40 + b * 25) % 360},80%,60%)`; x.fillRect(a * 16 + 1, b * 16 + 1, 14, 14); } })), transparent: true, opacity: .8, toneMapped: false })); pm.position.y = .2; w.add(pm); }; }
    },
    function bridges(g) { // golden interconnect arches over the path
      for (let i = 0; i < 3; i++) g.add(arch(-40, 40, 30 + i * 3, -8 - i * 20, .9, std(0xf0c050, .18, 1)));
    },
  ],
  caseOut: [
    function mug(g) { // a giant coffee mug on the desk
      const s = side(), x = s * 28, z = -30;
      mk(new THREE.CylinderGeometry(7, 6.5, 14, 40, 1, true), phys(pick([0xffffff, 0xff6b3d, 0x3d7bff])), x, G0 + 7, z, g, false);
      mk(new THREE.CircleGeometry(6.8, 40).rotateX(-Math.PI / 2), std(0x3a2414, .2), x, G0 + 12.5, z, g, false);
      mk(new THREE.TorusGeometry(3.4, .9, 12, 32), phys(0xffffff), x + s * 7.5, G0 + 7, z, g, false).rotation.y = Math.PI / 2;
      const l = labelPlane('GG', 6, 4, { size: 110, color: '#1f2a3a' }); l.position.set(x - s * .5, G0 + 7, z + 6.9); g.add(l);
    },
    function headset(g) { // giant gaming headphones
      const s = side(), x = s * 34, z = -32;
      mk(new THREE.TorusGeometry(10, 1.1, 12, 48, Math.PI), phys(0x15171c), x, G0 + 4, z, g, false);
      for (const dz of [-10, 10]) { mk(new THREE.CylinderGeometry(4.5, 4.5, 3, 32).rotateX(Math.PI / 2), phys(0x15171c), x + dz, G0 + 4, z, g, false); mk(new THREE.TorusGeometry(4.6, .25, 8, 40), glow(0xff3df0, 2), x + dz, G0 + 4, z + 1.6, g, false); }
    },
    function deskLamp(g) { // a desk lamp throwing a warm cone of light
      const s = side(), x = s * 40, z = -30;
      mk(new THREE.CylinderGeometry(6, 7, 1.5, 32), std(0x2a2f38, .3, .8), x, G0 + .75, z, g, false);
      const arm = mk(new THREE.CylinderGeometry(.6, .6, 30, 12), std(0x2a2f38, .3, .8), x, G0 + 15, z, g, false); arm.rotation.z = -s * .35;
      mk(new THREE.ConeGeometry(5, 6, 24, 1, true), std(0x2a2f38, .3, .8, { side: THREE.DoubleSide }), x - s * 9, G0 + 29, z, g, false).rotation.z = s * .4;
      mk(new THREE.ConeGeometry(14, 30, 32, 1, true), glowAdd(0xffd9a0, .35, .25), x - s * 15, G0 + 14, z, g, false).rotation.z = s * .4;
    },
    function monitorBack(g) { // the back of a huge monitor with its stand
      const s = side(), x = s * 46, z = -30;
      mk(rbox(4, 30, 50, 1.5), phys(0x1a1d22), x, G0 + 24, z, g, false); mk(new THREE.BoxGeometry(3, 12, 4), std(0xd5dbe2, .25, 1), x, G0 + 6, z, g, false);
      mk(new THREE.BoxGeometry(.3, 28, 46), glowAdd(0x7a4dff, 1, .5), x - s * 2.3, G0 + 24, z, g, false);
    },
  ],
  caseIn: [
    function psu(g) { // power supply with a fan of cables
      const s = side(), x = s * 32, z = -30;
      mk(rbox(16, 9, 20, .6), std(0x15171c, .4, .6), x, G0 + 4.5, z, g, false);
      const l = labelPlane('1200W PLATINUM', 12, 2, { size: 64, color: '#ffd23d' }, 1.5); l.position.set(x, G0 + 7, z + 10.1); g.add(l);
      for (let i = 0; i < 5; i++) g.add(arch(x - s * 8, x - s * 40, 10 + i * 2, z - 6 + i * 3, .5, phys([0xffd23d, 0x15171c, 0xff3355, 0x15171c, 0xffd23d][i])));
    },
    function cableBundle(g) { // braided cable bundles arching overhead
      for (let i = 0; i < 4; i++) g.add(arch(-45, 45, 26 + i * 1.5, -6 - i * 14, 1.1, phys(pick([0xff3df0, 0x3de8ff, 0xffffff, 0x15171c]), { roughness: .6 })));
    },
    function towerCooler(g) { // a tower air cooler with heatpipes and a fan
      const s = side(), x = s * 34, z = -rnd(15, 45);
      g.add(inst(new THREE.BoxGeometry(12, .25, 10), std(0xd8dee6, .25, 1), Array.from({ length: 40 }, (_, i) => [x, G0 + 3 + i * .55, z])));
      for (let i = 0; i < 4; i++) mk(new THREE.CylinderGeometry(.4, .4, 26, 10), std(0xd9823f, .22, 1), x - 3 + i * 2, G0 + 13, z, g, false);
      const f = M.buildFan({ ring: 0xff3df0 }); f.scale.setScalar(4); f.position.set(x - s * 6.2, G0 + 14, z); f.rotation.y = s * Math.PI / 2; g.add(f);
    },
    function ssd(g) { // a 2.5-inch SSD bolted to the floor
      const s = side(), x = s * 30, z = -rnd(15, 45);
      mk(rbox(10, 1.4, 14, .4), std(0x2a2f38, .3, .8), x, G0 + .8, z, g, false);
      const l = labelPlane('SSD 2TB', 7, 2, { size: 90, color: '#e8edf2' }); l.rotation.x = -Math.PI / 2; l.position.set(x, G0 + 1.55, z); g.add(l);
      mk(new THREE.BoxGeometry(10.3, .2, 14.3), glow(0x3de8ff, 1.4), x, G0 + .1, z, g, false);
    },
  ],
};
// Alternate colorways for the keyboard so stretches of the board look different.
export const KEY_PALETTES = [
  ['#2b303b', '#2b303b', '#2b303b', '#353b48', '#2b303b', '#1f8f7a', '#b5523a', '#5b46a8'],
  ['#d9d2c0', '#d9d2c0', '#cfc6b0', '#d9d2c0', '#8a8272', '#b5523a'],               // retro beige
  ['#15171c', '#15171c', '#15171c', '#c9a24a', '#15171c'],                           // black and gold
  ['#f2b8d8', '#b8e4f2', '#c8f2b8', '#f2e6b8', '#d8c8f2'],                           // pastel
  ['#1d2a4a', '#1d2a4a', '#2a3d6b', '#3de8ff', '#1d2a4a'],                           // deep blue
];
