// Rig Runner audio engine: a synthesized symphony orchestra in a convolution concert hall,
// one composed theme per stage (+ boss arrangements, title and victory), and layered modern SFX.
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const MODES = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], hminor: [0, 2, 3, 5, 7, 8, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11], mixo: [0, 2, 4, 5, 7, 9, 10], phryg: [0, 1, 3, 5, 7, 8, 11],
};

/* ------------------------------------------------------------------ the score
 * Every stage is its own piece: different genre, meter, tempo, mode, orchestration and melody.
 * beats × spb = steps per bar. motif: per-bar melody as [degree offset from chord root, steps] (sums to steps per bar).
 * Each song carries its own boss arrangement (bossMode/bossBpm/bossProg/bossMotif). */
const SONGS = {
  title: { name: 'Overture', style: 'overture', root: 48, mode: 'major', bpm: 72, beats: 4, spb: 4, prog: [0, 5, 3, 4, 0, 5, 1, 4], mel: 'horn', melA: 1,
    motif: [[[4, 8], [2, 4], [4, 4]], [[5, 6], [4, 2], [2, 8]], [[0, 8], [2, 4], [4, 4]], [[7, 12], [6, 4]]] },
  // 1 · Keyboard — heroic brass fanfare, 4/4 march-adventure in D major
  s0: { name: 'Keycap Heroes (Fanfare)', style: 'fanfare', root: 50, mode: 'major', bpm: 126, beats: 4, spb: 4, prog: [0, 4, 5, 3, 0, 4, 3, 4], mel: 'brass',
    motif: [[[0, 3], [0, 1], [4, 4], [7, 8]], [[6, 3], [4, 1], [2, 4], [4, 8]], [[5, 3], [4, 1], [2, 4], [0, 8]], [[1, 4], [2, 4], [4, 8]]],
    bossMode: 'hminor', bossBpm: 146, bossProg: [0, 5, 3, 4, 0, 1, 4, 4], bossMotif: [[[0, 2], [0, 2], [0, 2], [4, 6], [3, 4]], [[2, 4], [1, 4], [0, 8]], [[4, 2], [4, 2], [4, 2], [7, 6], [6, 4]], [[4, 8], [-1, 8]]] },
  // 2 · AIO cooler — swirling aquatic waltz in 3/4, E dorian
  s1: { name: 'Coolant Waltz', style: 'waltz', root: 52, mode: 'dorian', bpm: 138, beats: 3, spb: 2, prog: [0, 3, 6, 2, 0, 5, 1, 4], mel: 'flute', melA: 1,
    motif: [[[4, 4], [2, 2]], [[1, 6]], [[2, 2], [3, 2], [4, 2]], [[0, 6]], [[4, 2], [5, 2], [6, 2]], [[7, 4], [6, 2]], [[4, 4], [2, 2]], [[4, 6]]],
    bossMode: 'hminor', bossBpm: 176, bossProg: [0, 4, 0, 5, 3, 1, 4, 4], bossMotif: [[[0, 2], [1, 2], [0, 2]], [[-1, 6]], [[0, 2], [4, 2], [3, 2]], [[1, 6]]] },
  // 3 · Graphics card — industrial forge in 7/8 (2+2+3), C phrygian, anvils and taiko
  s2: { name: 'Silicon Forge (7/8)', style: 'forge', root: 48, mode: 'phryg', bpm: 300, beats: 7, spb: 2, prog: [0, 0, 1, 0, 5, 4, 1, 0], mel: 'brassLow',
    motif: [[[0, 4], [1, 4], [0, 6]], [[3, 4], [2, 4], [1, 6]], [[0, 2], [0, 2], [1, 4], [-1, 6]], [[4, 8], [3, 6]]],
    bossMode: 'phryg', bossBpm: 344, bossProg: [0, 1, 0, 6, 0, 1, 5, 4], bossMotif: [[[0, 2], [0, 2], [0, 2], [1, 8]], [[0, 4], [-1, 4], [-2, 6]], [[4, 2], [4, 2], [5, 4], [4, 6]], [[1, 8], [0, 6]]] },
  // 4 · RAM — baroque counterpoint: harpsichord Alberti bass, flute melody answered in canon by cellos
  s3: { name: 'Memory Fugue', style: 'baroque', root: 54, mode: 'hminor', bpm: 104, beats: 4, spb: 4, prog: [0, 3, 4, 0, 5, 1, 4, 0], mel: 'flute', melA: 1, canon: 'cello',
    motif: [[[0, 2], [2, 2], [4, 2], [7, 2], [6, 4], [4, 4]], [[5, 2], [4, 2], [2, 2], [4, 2], [1, 8]], [[2, 2], [4, 2], [6, 2], [9, 2], [8, 4], [6, 4]], [[7, 4], [4, 4], [0, 8]]],
    bossMode: 'hminor', bossBpm: 132, bossProg: [0, 4, 0, 4, 5, 1, 4, 4], bossMotif: [[[0, 1], [1, 1], [0, 1], [-1, 1], [0, 4], [4, 4], [3, 4]], [[2, 2], [1, 2], [0, 4], [1, 8]], [[4, 1], [5, 1], [4, 1], [3, 1], [4, 4], [7, 4], [6, 4]], [[4, 8], [0, 8]]] },
  // 5 · Rear I/O — military march in 2/4, B♭ minor, snare rolls and unison horns
  s4: { name: 'March of the Ports (2/4)', style: 'march', root: 46, mode: 'minor', bpm: 112, beats: 2, spb: 4, prog: [0, 4, 0, 4, 3, 0, 4, 0], mel: 'horn',
    motif: [[[0, 3], [0, 1], [0, 4]], [[2, 3], [3, 1], [4, 4]], [[4, 3], [3, 1], [2, 2], [1, 2]], [[0, 8]], [[4, 3], [4, 1], [5, 4]], [[7, 3], [6, 1], [5, 4]], [[4, 2], [3, 2], [2, 2], [1, 2]], [[0, 8]]],
    bossMode: 'hminor', bossBpm: 128, bossProg: [0, 0, 5, 4, 0, 0, 1, 4], bossMotif: [[[0, 2], [0, 2], [0, 2], [0, 2]], [[1, 4], [0, 4]], [[4, 2], [4, 2], [4, 2], [4, 2]], [[5, 4], [4, 4]]] },
  // 6 · Monitor — music-box lullaby in 6/8, A lydian, no drums, choir shimmer
  s5: { name: 'Pixel Lullaby (6/8)', style: 'lullaby', root: 57, mode: 'lydian', bpm: 80, beats: 2, spb: 3, prog: [0, 1, 0, 1, 3, 2, 1, 0], mel: 'flute', melA: 1,
    motif: [[[4, 3], [2, 3]], [[3, 6]], [[2, 2], [4, 1], [6, 3]], [[5, 6]], [[4, 3], [2, 3]], [[1, 6]], [[2, 3], [1, 3]], [[0, 6]]],
    bossMode: 'phryg', bossBpm: 104, bossProg: [0, 1, 0, 1, 5, 4, 1, 0], bossMotif: [[[0, 3], [1, 3]], [[0, 6]], [[4, 3], [3, 3]], [[1, 6]]] },
  // 7 · CPU — hypnotic minimalism in 5/4, G harmonic minor, layered mallets building up
  s6: { name: 'Sixty-Four Cores (5/4)', style: 'minimal', root: 55, mode: 'hminor', bpm: 150, beats: 5, spb: 4, prog: [0, 0, 5, 5, 3, 3, 4, 4], mel: 'horn',
    motif: [[[0, 8], [4, 6], [2, 6]], [[1, 10], [4, 10]], [[0, 4], [2, 4], [4, 4], [6, 8]], [[7, 20]]],
    bossMode: 'hminor', bossBpm: 172, bossProg: [0, 5, 0, 5, 1, 4, 1, 4], bossMotif: [[[0, 4], [0, 4], [4, 4], [3, 8]], [[1, 4], [0, 4], [-1, 12]], [[4, 4], [4, 4], [7, 4], [6, 8]], [[4, 20]]] },
  // 8 · The whole rig — epic choral finale, half-time 4/4 in D minor, brass chorale and taiko
  s7: { name: 'The Whole Rig (Choral Finale)', style: 'epic', root: 50, mode: 'minor', bpm: 84, beats: 4, spb: 4, prog: [0, 5, 2, 6, 3, 0, 4, 4], mel: 'horn', melA: 1, lift: 1,
    motif: [[[0, 8], [4, 8]], [[3, 4], [2, 4], [0, 8]], [[5, 8], [4, 4], [3, 4]], [[4, 16]]],
    bossMode: 'hminor', bossBpm: 100, bossProg: [0, 5, 1, 4, 0, 5, 3, 4], bossMotif: [[[0, 4], [0, 4], [4, 8]], [[3, 4], [1, 4], [0, 8]], [[4, 4], [4, 4], [7, 8]], [[6, 8], [4, 8]]] },
  win: { name: 'Victory', style: 'fanfare', root: 50, mode: 'major', bpm: 100, beats: 4, spb: 4, prog: [0, 3, 4, 0, 5, 3, 4, 0], mel: 'brass', melA: 1,
    motif: [[[0, 3], [0, 1], [4, 4], [7, 8]], [[5, 4], [4, 4], [2, 8]], [[4, 3], [4, 1], [5, 4], [7, 8]], [[9, 4], [7, 4], [7, 8]]] },
};
// Orchestral seating: violins and woodwinds stage left, low strings and trombones stage right.
const SEAT = { violin: -.35, flute: -.2, piccolo: -.25, harp: -.4, glass: -.15, horn: -.2, trumpet: .2, brass: .12, brassLow: .3, cello: .3, contra: .42, celesta: .3, musicbox: .25, harpsi: -.1, chip: 0 };
const SIG = {
  title: { choir: 1 }, win: { choir: 1 },
  s0: { mel: 'trumpet', counter: 'horn' },                       // trumpet heroics + snare corps
  s1: { mel: 'violin', choir: 1, glass: 1, drops: 1 },            // solo violin, glass harmonica, water drops
  s2: { mel: 'brassLow', braam: 1, choir: 1, chant: 1 },          // anvils, taiko, male chant, braams
  s3: { mel: 'flute', melC: 'organ', organ: 1, choir: 1 },        // cathedral organ fugue
  s4: { mel: 'piccolo', counter: 'horn', drumline: 1 },           // piccolo over a snare drumline
  s5: { mel: 'musicbox', choir: 1, chipArp: 1, soar: 1 },         // music box + chiptune arps + soaring strings
  s6: { mel: 'horn', braam: 1, pulse: 1, tick: 1 },               // synth-bass pulse, clock ticks, braams
  s7: { mel: 'horn', melC: 'choir', braam: 1, choir: 1, organ: 1, bells: 1 }, // full choir, organ, bells
};
for (const k in SIG) if (SONGS[k]) Object.assign(SONGS[k], SIG[k]);
const bossOf = s => ({ ...s, name: s.name + ' — Boss', mode: s.bossMode || 'hminor', bpm: s.bossBpm || Math.round(s.bpm * 1.15), prog: s.bossProg || s.prog, motif: s.bossMotif || s.motif, boss: 1, melA: 1 });

/* ------------------------------------------------------------------ arrangement styles (one per stage) */
const STYLES = {
  overture(S, X, t) {
    const { s, bar, full, lo, ch } = X;
    if (s === 0) { this.pad(S, X, t, 'strings', full ? 1 : .75); this.pad(S, X, t, 'choir', full ? .9 : .55, 1); this.inst('contra', lo, t, X.barLen, .9); if (bar % 8 === 7) this.drum('swell', t + X.barLen * .25, 1, X.barLen * .75); this.drum('timp', t, full ? .8 : .5, lo + 24); }
    if (s % 2 === 0 && !X.intro) this.inst('harp', ch[(s / 2) % 3] + 12 + Math.floor(s / 6) * 12, t, .1, .8, .5);
  },
  fanfare(S, X, t) {   // stage 1: bright adventure fanfare
    const { s, sub, beat, bar, full, lo, ch } = X;
    if (s === 0) { this.pad(S, X, t, 'strings', full ? 1 : .7); this.pad(S, X, t, 'strings', .45, 1); if (bar % 8 === 0 && bar) this.drum('cym', t, 1); if (bar % 8 === 7) this.drum('swell', t + X.barLen * .25, 1, X.barLen * .75); }
    if (sub === 0) this.inst('contra', beat % 2 ? lo + 12 : lo, t, this.sp * 3.6, .9);
    if (full && s % 2 === 0) this.inst('spicc', ch[[0, 1, 2, 1][(s / 2) % 4]] + 12, t, .05, s % 8 === 0 ? 1.2 : .8, s % 4 ? .3 : -.3);
    if (!full && s % 2 === 0 && !X.intro) this.inst('harp', ch[(s / 2) % 3] + 12 + Math.floor(s / 6) * 12, t, .1, .8, .5);
    if (full && (s === 0 || s === 6 || s === 10) && bar % 2) ch.forEach(m => this.inst('brass', m, t, this.sp * 1.5, .7));
    if (sub === 0) this.drum(beat % 2 ? 'snare' : 'gran', t, full ? 1 : .6); if (full && (s === 14 || s === 15)) this.drum('snare', t, .5);
    if (S.boss && [0, 3, 8, 11].includes(s)) this.drum('taiko', t, 1);
  },
  waltz(S, X, t) {   // stage 2: 3/4 aquatic waltz
    const { s, bar, full, lo, ch } = X;
    if (s === 0) { this.pad(S, X, t, 'stringsSoft', full ? .9 : .6); if (full) this.pad(S, X, t, 'choir', .7, 1); this.inst('contra', lo, t, this.sp * 1.9, 1); this.inst('cello', lo + 12, t, this.sp * 1.9, .6); if (bar % 4 === 0) this.drum('timp', t, .5, lo + 24); this.drum('tri', t, .35); }
    if (s === 2 || s === 4) ch.forEach((m, i) => this.inst(S.boss ? 'brassLow' : 'pizz', m + 12, t, .2, S.boss ? .7 : 1, (i - 1) * .5));
    if (!X.intro) this.inst('harp', ch[s % 3] + 12 * (1 + Math.floor(s / 3)), t, .1, .75, -.5 + s * .2);
    if (full && s === 0 && bar % 2) this.drum('swell', t + X.barLen * .3, .6, X.barLen * .7);
    if (S.boss) { if (s === 0) this.drum('taiko', t, 1.1); if (s === 3) this.drum('snare', t, .7); }
  },
  forge(S, X, t) {   // stage 3: 7/8 industrial forge, accents 2+2+3
    const { s, bar, full, lo, ch } = X, acc = s === 0 || s === 4 || s === 8;
    if (s === 0) { this.pad(S, X, t, 'strings', full ? .8 : .55, -1); if (full) this.pad(S, X, t, 'choir', .8, 0); }
    this.inst('spicc', (s % 2 ? ch[1] : ch[0]) - 12, t, .05, acc ? 1.3 : .75, s % 2 ? .3 : -.3);
    if (acc) { this.inst('contra', lo, t, this.sp * 3.5, 1); this.drum('taiko', t, s === 0 ? 1.2 : .85); if (full) ch.forEach(m => this.inst('brassLow', m - 12, t, this.sp * 2.5, .8)); }
    if (s === 6 || s === 12) this.drum('anvil', t, full ? 1 : .7);
    if (s === 0 && bar % 4 === 0) this.drum('timp', t, 1, lo + 24);
    if (S.boss && (s === 10 || s === 12)) this.drum('snare', t, 1); if (S.boss && s === 0 && bar % 2) this.drum('cym', t, .8);
  },
  baroque(S, X, t) {   // stage 4: harpsichord counterpoint
    const { s, sub, beat, full, ch, lo } = X;
    this.inst('harpsi', ch[[0, 2, 1, 2][s % 4]] + (s >= 8 ? 12 : 0), t, .1, s % 4 === 0 ? 1 : .75, s % 2 ? .35 : -.35);
    if (sub === 0) this.inst('pizz', this.deg(X.root, X.cd + [0, 2, 4, 2][beat], -1), t, .1, 1.1, -.2);
    if (s % 2 === 0) this.drum('wood', t, s % 4 === 0 ? .7 : .35);
    if (s === 0) { this.pad(S, X, t, full ? 'strings' : 'stringsSoft', full ? .7 : .5); this.drum('timp', t, .45, lo + 24); }
    if (S.boss) { if (s === 0) { this.pad(S, X, t, 'brassLow', .7, -1); this.pad(S, X, t, 'choir', .8, 1); } if (sub === 0) this.drum('timp', t, .8, lo + 24); }
  },
  march(S, X, t) {   // stage 5: 2/4 military march
    const { s, bar, full, lo, ch } = X;
    if (s === 0) { this.pad(S, X, t, 'strings', full ? .8 : .55); this.inst('contra', lo, t, this.sp * 3.5, 1); this.drum('gran', t, 1); if (bar % 2 === 0) this.drum('cym', t, full ? .8 : .4); }
    if (s === 4) { this.inst('contra', this.deg(X.root, X.cd + 4, -2), t, this.sp * 3.5, .9); this.drum('gran', t, .7); }
    if (s === 2 || s === 6) { ch.forEach(m => this.inst('brassLow', m, t, this.sp * .9, .55)); this.drum('snare', t, 1); }
    if (s % 2 === 1) this.drum('snare', t, .3);
    if (bar % 4 === 3 && s === 4) this.drum('roll', t, .9);
    if (S.boss) { if (s === 0 || s === 4) this.drum('taiko', t, 1.1); if (s === 0) this.drum('timp', t, 1, lo + 24); }
  },
  lullaby(S, X, t) {   // stage 6: 6/8 music-box lullaby
    const { s, bar, full, ch, lo } = X, shift = S.boss ? -.35 : 0;
    this.inst('celesta', ch[[0, 1, 2, 1, 2, 1][s]] + 24 + (s === 2 ? 12 : 0) + shift, t, .1, .85, Math.sin(s * 1.3) * .6);
    if (s === 0) { this.pad(S, X, t, 'stringsSoft', .55); this.pad(S, X, t, 'choir', full ? .75 : .45, 1); this.inst('cello', lo + 12, t, X.barLen, .45); if (bar % 2 === 0) this.drum('tri', t, .5); this.inst('harp', ch[0] + 12, t, .1, .7, -.4); this.inst('harp', ch[2] + 12, t + this.sp * .5, .1, .6, .4); }
    if (S.boss) { if (s === 0 || s === 3) this.drum('taiko', t, s ? .7 : 1.1); if (s === 0) this.inst('brassLow', lo + 12, t, X.barLen, .7); if (s === 0 && bar % 4 === 3) this.drum('timpRoll', t, .8, lo + 24); }
  },
  minimal(S, X, t) {   // stage 7: 5/4 minimalist mallet layers
    const { s, bar, full, lo, ch } = X, layer = S.boss ? 4 : 1 + Math.floor((bar % 16) / 4);
    this.inst('mallet', ch[[0, 1, 2, 1, 2][s % 5]] + 12, t, .1, s % 5 === 0 ? 1 : .7, -.4);
    if (layer >= 2 && s % 2 === 0) this.inst('mallet', ch[[2, 0, 1][(s / 2) % 3]] + 24, t, .1, .6, .45);
    if (layer >= 3 && s % 4 === 2) this.inst('spicc', ch[1] + 12, t, .05, .9, 0);
    if (s === 0 || s === 12) { this.inst('contra', lo, t, this.sp * 7, 1); this.drum('taiko', t, s ? .8 : 1.1); }
    if (s === 0) { this.pad(S, X, t, 'stringsSoft', .5 + layer * .1); if (bar % 8 === 0 && layer >= 3) this.pad(S, X, t, 'brass', .6); }
    if (layer >= 4 && (s === 4 || s === 16)) this.drum('snare', t, .8);
    if (S.boss && s === 8) this.drum('timp', t, 1, lo + 24);
  },
  epic(S, X, t) {   // stage 8: choral finale, half-time
    const { s, bar, full, lo, ch } = X;
    if (s === 0) { this.pad(S, X, t, 'choir', full ? 1 : .8, 1); this.pad(S, X, t, 'choir', .6, 0); this.inst('contra', lo, t, X.barLen, 1); this.drum('timp', t, 1, lo + 24); if (bar % 4 === 0) this.drum('cym', t, 1); if (bar % 8 === 7) this.drum('swell', t + X.barLen * .3, 1.2, X.barLen * .7); }
    if (s === 0 || s === 8) { ch.forEach(m => this.inst('brassLow', m - 12, t, this.sp * 7, .85)); if (full) ch.forEach(m => this.inst('brass', m, t, this.sp * 7, .55)); }
    this.inst('spicc', ch[(s * 7) % 3] + 12, t, .05, .55, (s % 2 ? .4 : -.4));
    if ([0, 3, 6, 10, 12].includes(s)) this.drum('taiko', t, s === 0 ? 1.2 : .8);
    if (S.boss) { if (s === 4 || s === 12) this.drum('snare', t, 1); if (s === 12 && bar % 2) this.drum('timpRoll', t, 1, lo + 24); }
  },
};

export class Sound {
  constructor() { this.ctx = null; this.on = { music: true, sfx: true }; this.last = {}; this.timer = null; this.pan = 0; this.want = null; this.song = null; }

  /* ------------------------------------------------------------ setup */
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC({ latencyHint: 'interactive' });
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -10; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = .003; lim.release.value = .2;
    this.master = c.createGain(); this.master.gain.value = .9 * (this.vol ?? 1); this.master.connect(lim); lim.connect(c.destination);
    this.hall = c.createConvolver(); this.hall.buffer = this.impulse(4.6, 2.4); const wet = c.createGain(); wet.gain.value = .95; this.hall.connect(wet); wet.connect(this.master);
    this.room = c.createConvolver(); this.room.buffer = this.impulse(1.1, 3.5); const rw = c.createGain(); rw.gain.value = .6; this.room.connect(rw); rw.connect(this.master);
    // Music bus mastering: mud cut, low-end weight, air, then gentle glue compression into the hall.
    this.mus = c.createGain(); this.mus.gain.value = .6;
    const mud = c.createBiquadFilter(); mud.type = 'peaking'; mud.frequency.value = 320; mud.Q.value = .9; mud.gain.value = -2.5;
    const low = c.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 90; low.gain.value = 4.5;
    const air = c.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 7500; air.gain.value = 2.5;
    const glue = c.createDynamicsCompressor(); glue.threshold.value = -20; glue.knee.value = 10; glue.ratio.value = 2.6; glue.attack.value = .025; glue.release.value = .3;
    const mk = c.createGain(); mk.gain.value = 1.35;
    this.mus.connect(mud); mud.connect(low); low.connect(air); air.connect(glue); glue.connect(mk); mk.connect(this.master);
    const pre = c.createDelay(.2); pre.delayTime.value = .028;
    this.musSend = c.createGain(); this.musSend.gain.value = .5; air.connect(this.musSend); this.musSend.connect(pre); pre.connect(this.hall);
    this.intensity = 0;
    this.sfx = c.createGain(); this.sfx.gain.value = .75; this.sfx.connect(this.master);
    const ss = c.createGain(); ss.gain.value = .22; this.sfx.connect(ss); ss.connect(this.room);
    const n = c.sampleRate * 2, wb = c.createBuffer(1, n, c.sampleRate), d = wb.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; this.nb = wb;
    const pb = c.createBuffer(1, n, c.sampleRate), pd = pb.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b0 = .99765 * b0 + w * .099046; b1 = .963 * b1 + w * .2965164; b2 = .57 * b2 + w * 1.0526913; pd[i] = (b0 + b1 + b2 + w * .1848) * .18; } this.pb = pb;
    this.crunch = c.createWaveShaper(); const cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(x * 3.2); } this.crunch.curve = cv; this.crunch.connect(this.sfx);
    this.vib = c.createOscillator(); this.vib.frequency.value = 5.3; this.vib.start();
    if (this.want) { const [k, b] = this.want; this.want = null; this.startMusic(k, b); }
  }
  impulse(sec, decay) {
    const c = this.ctx, len = Math.floor(c.sampleRate * sec), buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch); let lp = 0;
      for (let i = 0; i < len; i++) { const t = i / len; const w = Math.random() * 2 - 1; lp += (w - lp) * (.55 - t * .4); d[i] = lp * Math.pow(1 - t, decay); }
      for (let k = 0; k < 9; k++) { const at = Math.floor(c.sampleRate * (.011 + k * .013 + Math.random() * .01)); if (at < len) d[at] += (Math.random() < .5 ? -1 : 1) * (.5 - k * .04); }
    }
    return buf;
  }
  thr(k, ms) { const n = performance.now(); if (this.last[k] && n - this.last[k] < ms) return true; this.last[k] = n; return false; }
  out(dest, pan) { if (!pan) return dest; const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(dest); return p; }

  /* ------------------------------------------------------------ generic voice
   * o: { f, t, dur, types, det, peak, a, r, filt:{type,f,q,env:[from,to,time]}, vib:cents, pan, dest, decay }  */
  voice(o) {
    // Voice budget: when too many music voices are sounding, drop quiet background layers (never the melody or SFX).
    const isMus = o.dest !== this.sfx && o.dest !== this.crunch;
    if (isMus && this.live > 220 && !this.lead && o.peak < .09) return;
    if (!this.ends) { this.ends = []; this.live = 0; }
    const c = this.ctx, t = o.t, g = c.createGain(), end = t + o.dur;
    if (isMus) { this.ends.push(o.decay ? t + (o.a ?? .01) + o.decay * 3 : end + (o.r ?? .2)); this.live++; }
    let node = g;
    const dest = this.out(o.dest, o.pan);
    if (o.filt) {
      const fl = c.createBiquadFilter(); fl.type = o.filt.type || 'lowpass'; fl.Q.value = o.filt.q ?? .7; fl.frequency.setValueAtTime(o.filt.f, t);
      if (o.filt.env) { fl.frequency.setValueAtTime(o.filt.env[0], t); fl.frequency.exponentialRampToValueAtTime(o.filt.env[1], t + o.filt.env[2]); fl.frequency.setTargetAtTime(o.filt.f, t + o.filt.env[2], .25); }
      g.connect(fl); fl.connect(dest);
    } else g.connect(dest);
    const peak = o.peak, a = o.a ?? .01, r = o.r ?? .2;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a);
    if (o.decay) g.gain.setTargetAtTime(0, t + a, o.decay); else g.gain.setTargetAtTime(0, end, r / 3);
    const stop = (o.decay ? t + a + o.decay * 6 : end + r * 2) + .05;
    o.types.forEach((ty, i) => {
      const s = c.createOscillator(); s.type = ty; s.frequency.setValueAtTime(o.f * (o.mult?.[i] || 1), t);
      if (o.glide) s.frequency.exponentialRampToValueAtTime(o.f * (o.mult?.[i] || 1) * o.glide, t + (o.glideT || .1));
      s.detune.value = o.det?.[i] || 0;
      const sg = o.mix ? c.createGain() : null; if (sg) { sg.gain.value = o.mix[i]; s.connect(sg); sg.connect(node); } else s.connect(node);
      if (o.vib) { const vg = c.createGain(); vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(o.vib, t + .45); this.vib.connect(vg); vg.connect(s.detune); s.onended = () => { try { this.vib.disconnect(vg); } catch (e) { } }; }
      s.start(t); s.stop(stop);
    });
  }
  noise(t, dur, peak, { type = 'lowpass', f = 1200, f2 = 0, q = .8, a = .004, dest = null, pan = 0, pink = false, decay = 0, rev = false } = {}) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = pink ? this.pb : this.nb; s.loop = true; fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0, t);
    if (rev) { g.gain.linearRampToValueAtTime(peak, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + .05); }
    else { g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setTargetAtTime(0, t + a, decay || dur / 4); }
    s.connect(fl); fl.connect(g); g.connect(this.out(dest || this.sfx, pan)); s.start(t, Math.random()); s.stop(t + dur * (rev ? 1 : 1.6) + .1);
  }
  sweep(type, f, f2, t, dur, peak, { dest = null, pan = 0, a = .003, decay = 0, filt = 0 } = {}) {
    this.voice({ f, t, dur, types: [type], peak, a, decay: decay || dur / 3, glide: f2 / f, glideT: dur, dest: dest || this.sfx, pan, filt: filt ? { f: filt } : null });
  }

  /* ------------------------------------------------------------ orchestra */
  inst(name, m, t, dur, v = 1, pan = 0) {
    const f = mtof(m), d = this.songBus || this.mus;
    pan = Math.max(-1, Math.min(1, pan * .8 + (SEAT[name] || 0)));
    switch (name) {
      case 'strings': // two desks of a section, spread across the stage
        this.voice({ f, t, dur, types: ['sawtooth', 'sawtooth'], det: [-11, 3], peak: .032 * v, a: .34, r: 1, filt: { f: 1800 + v * 600, q: .4 }, vib: 7, pan: pan - .3, dest: d });
        return this.voice({ f, t, dur, types: ['sawtooth', 'sawtooth'], det: [-2, 12], peak: .032 * v, a: .3, r: .9, filt: { f: 2000 + v * 600, q: .4 }, vib: 6, pan: pan + .3, dest: d });
      case 'trumpet': return this.voice({ f, t, dur, types: ['sawtooth', 'sawtooth', 'square'], det: [-5, 5, 0], mix: [1, 1, .3], peak: .05 * v, a: .045, r: .3, filt: { f: 2600 + v * 700, q: 1.1, env: [420, 4600, .07] }, vib: 6, pan, dest: d });
      case 'violin': return this.voice({ f, t, dur, types: ['sawtooth', 'sawtooth'], det: [-4, 5], peak: .05 * v, a: .14, r: .45, filt: { f: 3100, q: 1.2 }, vib: 18, pan, dest: d });
      case 'glass': return this.voice({ f, t, dur, types: ['sine', 'sine', 'sine'], mult: [1, 2, 3.01], mix: [1, .3, .12], peak: .045 * v, a: .35, r: 1.2, vib: 9, pan, dest: d });
      case 'organ': return this.voice({ f, t, dur, types: ['sine', 'sine', 'sine', 'sine', 'sine', 'sine'], mult: [.5, 1, 2, 3, 4, 8], mix: [.6, 1, .75, .35, .4, .15], peak: .03 * v, a: .03, r: .18, pan, dest: d });
      case 'piccolo': { this.noise(t, .08, .01 * v, { type: 'bandpass', f: f * 2, q: 4, dest: d, pan }); return this.voice({ f: f * 2, t, dur, types: ['sine', 'triangle'], mult: [1, 2], mix: [1, .12], peak: .04 * v, a: .04, r: .15, vib: 12, pan, dest: d }); }
      case 'chip': return this.voice({ f, t, dur: Math.min(dur, .12), types: ['square', 'square'], det: [0, 9], mix: [1, .5], peak: .014 * v, a: .002, decay: .09, filt: { f: 5200 }, pan, dest: d });
      case 'musicbox': return this.voice({ f, t, dur: .01, types: ['sine', 'sine', 'sine'], mult: [1, 3, 6.1], mix: [1, .3, .08], peak: .06 * v, a: .001, decay: .8, pan, dest: d });
      case 'synthBass': return this.voice({ f, t, dur: .01, types: ['sawtooth', 'square'], det: [-6, 6], mix: [1, .5], peak: .09 * v, a: .004, decay: .14, filt: { f: 380, q: 6, env: [1700, 380, .12] }, pan, dest: d });
      case 'bells': return this.voice({ f, t, dur: .01, types: ['sine', 'sine', 'sine', 'sine'], mult: [1, 2.76, 5.4, 8.93], mix: [1, .45, .2, .08], peak: .05 * v, a: .002, decay: 1.6, pan, dest: d });
      case 'choirStacc': return this.inst('choir', m, t, .22, v * 1.3, pan);
      case 'stringsSoft': return this.voice({ f, t, dur, types: ['sawtooth', 'triangle'], det: [-6, 6], peak: .045 * v, a: .5, r: 1.1, filt: { f: 1300, q: .4 }, vib: 6, pan, dest: d });
      case 'cello': return this.voice({ f, t, dur, types: ['sawtooth', 'sawtooth'], det: [-6, 5], peak: .07 * v, a: .08, r: .5, filt: { f: 900, q: .5 }, vib: 5, pan, dest: d });
      case 'contra': return this.voice({ f, t, dur, types: ['sawtooth', 'triangle'], det: [-4, 4], peak: .085 * v, a: .05, r: .35, filt: { f: 520, q: .6 }, pan, dest: d });
      case 'brass': return this.voice({ f, t, dur, types: ['sawtooth', 'sawtooth', 'square'], det: [-6, 6, 0], mix: [1, 1, .25], peak: .045 * v, a: .07, r: .35, filt: { f: 1500 + v * 500, q: .9, env: [260, 3200 * Math.min(1.2, v), .09] }, vib: 4, pan, dest: d, glide: 1.0001, glideT: .05 });
      case 'brassLow': return this.voice({ f, t, dur, types: ['sawtooth', 'sawtooth'], det: [-7, 7], peak: .06 * v, a: .06, r: .3, filt: { f: 900, q: 1, env: [180, 2000, .08] }, pan, dest: d });
      case 'horn': return this.voice({ f, t, dur, types: ['sawtooth', 'triangle', 'triangle'], det: [-4, 3, 0], mult: [1, 1, 2], mix: [.8, 1, .25], peak: .055 * v, a: .14, r: .6, filt: { f: 1150, q: .6 }, vib: 5, pan, dest: d });
      case 'flute': { this.noise(t, .12, .012 * v, { type: 'bandpass', f: f * 2, q: 3, dest: d, pan }); return this.voice({ f, t, dur, types: ['sine', 'triangle'], mult: [1, 2], mix: [1, .18], peak: .06 * v, a: .07, r: .25, vib: 14, pan, dest: d }); }
      case 'choir': {
        const c = this.ctx, bus = c.createGain(); bus.gain.value = 1; const o = this.out(d, pan);
        for (const [ff, q, gg] of [[730, 7, 1], [1150, 9, .6], [2450, 10, .25]]) { const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = ff; bp.Q.value = q; const gn = c.createGain(); gn.gain.value = gg; bus.connect(bp); bp.connect(gn); gn.connect(o); }
        return this.voice({ f, t, dur, types: ['sawtooth', 'sawtooth', 'sawtooth'], det: [-14, 0, 13], peak: .16 * v, a: .45, r: 1.2, vib: 10, dest: bus });
      }
      case 'spicc': return this.voice({ f, t, dur: .02, types: ['sawtooth', 'sawtooth'], det: [-8, 8], peak: .045 * v, a: .006, decay: .075, filt: { f: 2600, q: .5 }, pan, dest: d });
      case 'pizz': return this.voice({ f, t, dur: .01, types: ['triangle', 'sawtooth'], mix: [1, .35], peak: .075 * v, a: .002, decay: .13, filt: { f: 1700, q: .8 }, pan, dest: d });
      case 'harp': return this.voice({ f, t, dur: .01, types: ['triangle', 'sine'], mult: [1, 2], mix: [1, .3], peak: .06 * v, a: .002, decay: .55, filt: { f: 3800 }, pan, dest: d });
      case 'harpsi': return this.voice({ f, t, dur: .01, types: ['sawtooth', 'square'], mult: [1, 2], mix: [1, .25], peak: .04 * v, a: .001, decay: .16, filt: { f: 4200, q: .7 }, pan, dest: d });
      case 'mallet': return this.voice({ f, t, dur: .01, types: ['sine', 'sine', 'triangle'], mult: [1, 4, 1], mix: [1, .18, .25], peak: .07 * v, a: .001, decay: .2, pan, dest: d });
      case 'celesta': return this.voice({ f, t, dur: .01, types: ['sine', 'sine'], mult: [1, 4], mix: [1, .22], peak: .05 * v, a: .002, decay: .45, pan, dest: d });
    }
  }
  // Hybrid-score devices: the distorted low brass "braam", a tension riser and a downbeat impact.
  braam(m, t, dur, v = 1) {
    const c = this.ctx, d = this.songBus || this.mus, sh = c.createWaveShaper(), g = c.createGain();
    if (!this.braamCurve) { const cv = new Float32Array(512); for (let i = 0; i < 512; i++) { const x = i / 256 - 1; cv[i] = Math.tanh(x * 2.4); } this.braamCurve = cv; }
    sh.curve = this.braamCurve; g.gain.value = .55; sh.connect(g); g.connect(d);
    for (const [mm, det, p] of [[m, -9, -.35], [m, 9, .35], [m - 12, 0, 0]]) this.voice({ f: mtof(mm), t, dur, types: ['sawtooth', 'sawtooth'], det: [det, -det * .6], peak: .07 * v, a: .09, r: .9, filt: { f: 700, q: 2.2, env: [120, 2400, .45] }, pan: p, dest: sh });
    this.voice({ f: mtof(m - 24), t, dur, types: ['sine'], peak: .16 * v, a: .05, r: .8, dest: d });
  }
  riser(t, len, v = 1) {
    const d = this.songBus || this.mus;
    this.noise(t, len, .05 * v, { type: 'bandpass', f: 400, f2: 6000, q: 1.4, dest: d, rev: true, pink: true });
    this.voice({ f: 220, t, dur: len, types: ['sawtooth', 'sawtooth'], det: [-15, 15], peak: .018 * v, a: len * .9, r: .05, glide: 4, glideT: len, filt: { f: 2400 }, dest: d });
  }
  impact(t, v = 1, m = 38) {
    const d = this.songBus || this.mus;
    this.voice({ f: 55, t, dur: .01, types: ['sine'], peak: .55 * v, a: .003, decay: .55, glide: .55, glideT: .5, dest: d });
    this.drum('timp', t, v, m + 12); this.drum('gran', t, v); this.drum('cym', t, .9 * v);
  }
  drum(name, t, v = 1, m = 38) {
    const d = this.songBus || this.mus;
    switch (name) {
      case 'timp': this.voice({ f: mtof(m) * 1.25, t, dur: .01, types: ['sine', 'sine'], mult: [1, 1.5], mix: [1, .35], peak: .32 * v, a: .004, decay: .45, glide: .8, glideT: .06, dest: d }); this.noise(t, .25, .06 * v, { f: 420, dest: d, decay: .06 }); break;
      case 'timpRoll': for (let i = 0; i < 12; i++) this.drum('timp', t + i * .055, v * (.25 + i * .06), m); break;
      case 'taiko': this.voice({ f: 95, t, dur: .01, types: ['sine'], peak: .5 * v, a: .003, decay: .2, glide: .5, glideT: .12, dest: d }); this.noise(t, .2, .12 * v, { f: 700, f2: 120, dest: d, decay: .05 }); break;
      case 'gran': this.voice({ f: 58, t, dur: .01, types: ['sine'], peak: .5 * v, a: .004, decay: .35, glide: .65, glideT: .3, dest: d }); this.noise(t, .4, .05 * v, { f: 200, dest: d, pink: true, decay: .15 }); break;
      case 'snare': this.noise(t, .2, .11 * v, { type: 'bandpass', f: 2600, q: .6, dest: d, decay: .05 }); this.voice({ f: 190, t, dur: .01, types: ['triangle'], peak: .08 * v, a: .002, decay: .035, dest: d }); break;
      case 'roll': for (let i = 0; i < 10; i++) this.drum('snare', t + i * .045, v * (.25 + i * .07)); break;
      case 'cym': this.noise(t, 2.4, .05 * v, { type: 'highpass', f: 5200, dest: d, decay: .8 }); break;
      case 'swell': this.noise(t, m, .06 * v, { type: 'highpass', f: 4000, f2: 7000, dest: d, rev: true }); break;
      case 'wood': this.voice({ f: 1150, t, dur: .01, types: ['sine'], peak: .07 * v, a: .001, decay: .03, dest: d }); this.noise(t, .04, .03 * v, { type: 'bandpass', f: 2800, q: 4, dest: d, decay: .01 }); break;
      case 'anvil': this.voice({ f: 1850, t, dur: .01, types: ['sine', 'sine', 'sine'], mult: [1, 1.48, 2.2], mix: [1, .6, .35], peak: .06 * v, a: .001, decay: .3, dest: d }); this.noise(t, .08, .05 * v, { type: 'highpass', f: 4000, dest: d, decay: .02 }); break;
      case 'tri': this.voice({ f: 2400, t, dur: .01, types: ['sine', 'sine'], mult: [1, 2.76], mix: [1, .5], peak: .02 * v, a: .001, decay: .5, dest: d }); break;
    }
  }

  /* ------------------------------------------------------------ sequencer */
  startMusic(key, boss = false) {
    if (!this.ctx) { this.want = [key, boss]; return; }
    this.stopMusic();
    const base = SONGS[typeof key === 'number' ? 's' + key : key] || SONGS.title;
    const S = boss ? bossOf(base) : base;
    const c = this.ctx, bus = c.createGain(); bus.gain.setValueAtTime(0, c.currentTime); bus.gain.linearRampToValueAtTime(1, c.currentTime + 1.2); bus.connect(this.mus);
    this.songBus = bus; this.song = S; this.scale = MODES[S.mode];
    if (typeof key !== 'number') this.intensity = .8;
    this.sp = 60 / S.bpm / S.spb; this.step = 0; this.next = c.currentTime + .12;
    this.timer = setInterval(() => this.tick(), 25);
    if (boss) this.drum('swell', c.currentTime + .05, 1.4, 1.2);
  }
  stopMusic() {
    if (this.timer) clearInterval(this.timer); this.timer = null;
    if (this.songBus && this.ctx) { const b = this.songBus, t = this.ctx.currentTime; b.gain.cancelScheduledValues(t); b.gain.setValueAtTime(b.gain.value, t); b.gain.linearRampToValueAtTime(0, t + .9); setTimeout(() => { try { b.disconnect(); } catch (e) { } }, 1400); }
    this.songBus = null;
  }
  prune() { if (this.ends && this.ends.length) { const now = this.ctx.currentTime; this.ends = this.ends.filter(e => e > now); this.live = this.ends.length; } }
  tick() { const c = this.ctx; this.prune(); if (this.next < c.currentTime - .25) { const miss = Math.ceil((c.currentTime - this.next) / this.sp); this.next += miss * this.sp; this.step += miss; } while (this.next < c.currentTime + .18) { if (this.on.music) this.note(this.step, this.next); this.next += this.sp; this.step++; } }
  deg(root, d, oct = 0) { const sc = this.scale, n = sc.length, o = Math.floor(d / n), i = ((d % n) + n) % n; return root + sc[i] + 12 * (o + oct); }
  chord(root, d, oct) { return [this.deg(root, d, oct), this.deg(root, d + 2, oct), this.deg(root, d + 4, oct)]; }
  ctxAt(S, step) {
    const spBar = S.spb * S.beats, bar = Math.floor(step / spBar), s = step % spBar, cd = S.prog[((bar % S.prog.length) + S.prog.length) % S.prog.length];
    // 32-bar arc: A intro/verse, B theme, C build, D climax (lifted a whole tone). Stage progress raises the energy.
    const sect = S.boss ? 3 : Math.floor((((bar % 32) + 32) % 32) / 8), I = S.boss ? 1 : this.intensity;
    const e = S.boss ? 1 : [.35, .62, .8, 1][sect] * (.6 + .4 * I);
    const root = S.root + (!S.boss && sect === 3 && I > .2 ? 2 : 0);
    return { spBar, bar, s, sub: s % S.spb, beat: Math.floor(s / S.spb), cd, root, sect, e, epic: !!S.boss || (sect === 3 && I > .25), barLen: this.sp * spBar, full: !!S.boss || sect >= 1, intro: bar < 2 && !S.boss, ch: this.chord(root, cd, 0), lo: this.deg(root, cd, -2) };
  }
  pad(S, X, t, inst, v, oct = 0) { this.chord(X.root, X.cd, oct).forEach((m, i) => this.inst(inst, m, t, X.barLen * .98, v, (i - 1) * .5)); }
  note(step, t) {
    const S = this.song, X = this.ctxAt(S, step);
    STYLES[S.style].call(this, S, X, t);
    this.arc(S, X, t); this.signature(S, X, t);
    this.melody(S, X, t, X.sect === 3 && S.melC ? S.melC : S.mel, 1, 0);
    if (S.counter && X.sect >= 2 && !X.intro) this.melody(S, X, t, S.counter, .55, -1, 2);
    if (S.canon && X.bar > 0 && (X.full || S.melA)) this.melody(S, this.ctxAt(S, step - X.spBar), t, S.canon, .75, -2);
  }
  // Cinematic layer shared by every soundtrack: war drums, a driving low-brass ostinato, a full choir at the climax
  // and timpani rolls into each phrase. It builds in during the 'build' section and is full strength at the climax and in boss fights.
  epicLayer(S, X, t) {
    if (X.intro || !(X.sect >= 2 || S.boss)) return;
    const { s, sub, beat, spBar, lo } = X, spb = S.spb, w = X.epic ? 1 : .55, soft = S.style === 'lullaby' && !S.boss;
    if (s === spBar - spb && (X.bar % 4 === 3 || S.boss && X.bar % 2 === 1)) this.drum('timpRoll', t, .55 + .35 * w, lo + 12);
    if (X.epic && s === 0 && !S.choir) this.pad(S, X, t, 'choir', soft ? .4 : .5, 1);
    if (X.epic && s === 0) this.inst('contra', lo - 12, t, X.barLen * .95, .55, .3);
    if (soft) { if (X.epic && sub === 0 && beat === 0) this.drum('timp', t, .5, lo + 12); return; }
    if (sub === 0) { if (beat === 0) { this.drum('gran', t, .5 * w); this.drum('taiko', t, .85 * w); } else this.drum('taiko', t, (beat % 2 ? .4 : .65) * w); }
    if (spb === 4 && beat === S.beats - 1 && sub === 3) this.drum('taiko', t, .45 * w);
    const half = Math.max(1, Math.round(spb / 2));
    if (sub % half === 0) { const acc = sub === 0 && beat % 2 === 0, last = s >= spBar - half; this.inst('brassLow', lo + 12 + (last ? 7 : 0), t, this.sp * half * .7, (acc ? .5 : .28) * w, .25); }
    if (X.epic && sub === 0 && beat === 0 && X.bar % 2 === 0) this.drum('cym', t, .35);
  }
  arc(S, X, t) {
    this.epicLayer(S, X, t);
    const { s, bar } = X, b = ((bar % 32) + 32) % 32;
    if (s !== 0 || X.intro || S.style === 'overture' && !S.boss) return;
    if (b % 8 === 7 && !S.boss) this.riser(t, X.barLen, .5 + .5 * X.e);
    if (S.boss && bar % 8 === 7) this.riser(t, X.barLen, 1.1);
    if (!S.boss && (b === 8 || b === 16 || b === 24) || S.boss && bar % 8 === 0 && bar) this.impact(t, b === 24 || S.boss ? 1.15 : .8, X.lo + 12);
    if (S.braam && X.epic && bar % (S.boss ? 2 : 4) === 0) this.braam(X.lo + 12, t, X.barLen * (S.boss ? 1.5 : 2.5), S.boss ? 1 : .8);
    if (S.boss && !S.braam && bar % 4 === 0) this.braam(X.lo + 12, t, X.barLen * 1.5, .7);
    if (S.choir && X.sect >= 2 && X.e > .55) this.pad(S, X, t, 'choir', .35 + .45 * X.e, 1);
    if (X.epic && S.style !== 'lullaby') this.pad(S, X, t, 'strings', .55, 1);
  }
  signature(S, X, t) {
    const { s, sub, beat, bar, ch, lo, full, sect } = X, spBar = X.spBar;
    if (S.glass && s === 0) this.pad(S, X, t, 'glass', .5 + .3 * X.e, 1);
    if (S.drops && full && Math.random() < .22 + .2 * X.e) this.inst(Math.random() < .5 ? 'celesta' : 'pizz', ch[(Math.random() * 3) | 0] + 24 + (Math.random() < .3 ? 12 : 0), t, .1, .55, Math.random() * 1.6 - .8);
    if (S.glass && s === 0 && (bar % 8 === 0)) for (let i = 0; i < 10; i++) this.inst('harp', this.deg(X.root, X.cd + i, 1), t + i * this.sp * .18, .1, .45 + i * .03, -.6 + i * .12);
    if (S.chant && (X.epic || sect >= 2) && (s === 0 || s === 4 || s === 8)) this.inst('choirStacc', lo + 24, t, .2, s ? .7 : 1, 0);
    if (S.organ && sect >= 2 && s === 0) this.pad(S, X, t, 'organ', .6 + .5 * X.e, 0);
    if (S.organ && X.epic && s === 0) this.inst('organ', lo, t, X.barLen, .9);
    if (S.drumline && full) { if (s % 2 === 1) this.drum('snare', t, .25 + .2 * X.e); if (sect >= 2 && s === spBar - 2) this.drum('roll', t, .7); if (X.epic && sub === 0) this.drum('taiko', t, .7); }
    if (S.chipArp && sect >= 1) this.inst('chip', ch[s % 3] + 24 + (sect === 3 && s % 2 ? 12 : 0), t, this.sp * .9, .7 + .3 * X.e, s % 2 ? .4 : -.4);
    if (S.soar && sect === 3 && s === 0) this.pad(S, X, t, 'strings', .7, 1);
    if (S.pulse && sect >= 1 && s % 2 === 0) this.inst('synthBass', lo + 12 + (s % 8 === 6 ? 7 : 0), t, .1, .6 + .4 * X.e, 0);
    if (S.tick && sub === 0) this.drum('wood', t, beat === 0 ? .5 : .25);
    if (S.bells && (sect === 3 || S.boss) && s === 0) this.inst('bells', ch[0] + 12, t, .1, .9, -.3);
    if (S.boss && S.chant === undefined && S.choir && s === 0) this.inst('choirStacc', ch[0] + 12, t, .2, .7, 0);
  }
  melody(S, X, t, inst, v, oct, shift = 0) {
    if (X.intro || !(X.full || S.melA)) return;
    const mot = S.motif[((X.bar % S.motif.length) + S.motif.length) % S.motif.length]; let at = 0;
    for (const [off, len] of mot) {
      if (at === X.s) {
        const m = this.deg(X.root, X.cd + off + shift, 1 + oct), d = this.sp * len * .95, vv = (X.full ? 1 : .75) * v * (.8 + .25 * X.e);
        this.lead = true; this.inst(inst, m, t, d, vv, -.1); this.lead = false;
        if (oct === 0 && X.full && (S.style !== 'lullaby' || X.sect === 3)) this.inst(inst === 'flute' || inst === 'violin' || inst === 'musicbox' ? 'stringsSoft' : 'horn', m - 12, t, d, .5, .25);
        if (oct === 0 && S.boss) this.inst('brass', m + 12, t, d * .9, .35, -.3);
      }
      at += len;
    }
  }

  /* ------------------------------------------------------------ sound effects */
  play(name, a = 1) {
    if (!this.ctx || !this.on.sfx) return;
    const c = this.ctx, t = c.currentTime + .005, d = this.sfx, pan = this.pan * .6;
    switch (name) {
      case 'pulse': if (this.thr(name, 60)) return;
        this.sweep('sine', 2400 + Math.random() * 300, 420, t, .09, .05, { pan, decay: .035 });
        this.sweep('triangle', 1200, 260, t, .08, .03, { pan, decay: .03, filt: 3000 });
        this.noise(t, .05, .025, { type: 'highpass', f: 5000, pan, decay: .012 }); break;
      case 'scatter': if (this.thr(name, 90)) return;
        this.noise(t, .25, .14, { type: 'bandpass', f: 1800, f2: 500, q: .8, pan, decay: .05 });
        this.sweep('sine', 160, 50, t, .2, .2, { pan, decay: .06 });
        this.noise(t, .4, .04, { type: 'highpass', f: 3000, pan, decay: .1 }); break;
      case 'lance': if (this.thr(name, 120)) return;
        this.sweep('sawtooth', 900, 120, t, .35, .06, { pan, decay: .1, filt: 2500 });
        this.sweep('sine', 3200, 600, t, .2, .04, { pan, decay: .06 });
        this.sweep('sine', 90, 40, t, .35, .25, { pan, decay: .1 });
        this.noise(t, .3, .06, { type: 'bandpass', f: 4000, f2: 800, q: 1.4, pan, decay: .08 }); break;
      case 'missile': if (this.thr(name, 90)) return;
        this.noise(t, .55, .07, { type: 'bandpass', f: 600, f2: 3500, q: 1.2, pan, decay: .2 });
        this.sweep('sawtooth', 120, 260, t, .3, .025, { pan, decay: .12, filt: 900 }); break;
      case 'zap': if (this.thr(name, 90)) return;
        for (let i = 0; i < 6; i++) this.noise(t + i * .022 + Math.random() * .01, .03, .07 * (1 - i * .12), { type: 'highpass', f: 2500 + Math.random() * 3000, pan, decay: .008 });
        this.sweep('square', 2200, 300, t, .16, .02, { pan, decay: .05, filt: 5000 }); break;
      case 'boom': { if (this.thr('boom' + (a > 1.5 ? 'b' : ''), 50)) return; const s = Math.min(3, a), bp = Math.max(-1, Math.min(1, this.pan + (Math.random() - .5) * .6));
        this.sweep('sine', 80, 28, t, .5 + s * .3, Math.min(.55, .2 + s * .12), { decay: .14 + s * .1, pan: bp * .4 });
        this.noise(t, .7 + s * .4, Math.min(.4, .12 + s * .09), { f: 3200, f2: 120, q: .5, pan: bp * .6, pink: true, decay: .12 + s * .08 });
        this.noise(t, .12, .12 * Math.min(1.6, s), { type: 'highpass', f: 2500, pan: bp, decay: .025 });
        if (s > 1.2) for (let i = 0; i < 5; i++) this.noise(t + .08 + Math.random() * .35, .05, .04, { type: 'bandpass', f: 1500 + Math.random() * 3000, q: 2, pan: bp + (Math.random() - .5), decay: .015 });
        if (s > 1.2) { this.crunchHit(t, .12 * s); } break; }
      case 'hit': if (this.thr(name, 40)) return;
        this.noise(t, .04, .045, { type: 'highpass', f: 4500, pan, decay: .01 });
        this.sweep('sine', 1800 + Math.random() * 600, 1200, t, .05, .025, { pan, decay: .02 }); break;
      case 'pickup': { if (this.thr(name, 28)) return; const pent = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]; this.pk = ((this.pk || 0) + 1) % pent.length; const f = mtof(84 + pent[this.pk]);
        this.voice({ f, t, dur: .01, types: ['sine', 'sine'], mult: [1, 2.01], mix: [1, .25], peak: .035, a: .002, decay: .09, dest: d, pan }); break; }
      case 'level': [0, 4, 7, 11, 14, 16, 19, 23].forEach((n, i) => this.voice({ f: mtof(67 + n), t: t + i * .04, dur: .01, types: ['triangle', 'sine'], mult: [1, 2], mix: [1, .3], peak: .05, a: .002, decay: .5, dest: d, pan: -.6 + i * .17 }));
        [55, 59, 62, 67].forEach(m => this.voice({ f: mtof(m), t: t + .05, dur: .9, types: ['sawtooth', 'sawtooth'], det: [-8, 8], peak: .025, a: .08, r: .8, filt: { f: 2200 }, dest: d })); this.noise(t, 1.1, .02, { type: 'highpass', f: 7000, decay: .4 }); break;
      case 'hurt': this.sweep('sine', 140, 40, t, .45, .4, { decay: .14 });
        this.crunchHit(t, .3); this.noise(t, .4, .12, { f: 1400, f2: 200, pink: true, decay: .1 });
        this.voice({ f: 330, t, dur: .25, types: ['sawtooth', 'sawtooth'], det: [0, 40], peak: .03, a: .01, r: .2, filt: { f: 1200 }, dest: d }); break;
      case 'roll': this.noise(t, .45, .1, { type: 'bandpass', f: 400, f2: 2800, q: 1.6, pan: -.8, decay: .15 }); this.noise(t + .1, .4, .08, { type: 'bandpass', f: 2800, f2: 600, q: 1.6, pan: .8, decay: .15 }); break;
      case 'warn': for (let i = 0; i < 3; i++) { const tt = t + i * .9; [0, 1, 6].forEach(n => this.voice({ f: mtof(50 + n), t: tt, dur: .55, types: ['sawtooth', 'sawtooth'], det: [-10, 10], peak: .045, a: .03, r: .3, filt: { f: 900, env: [200, 2400, .06] }, dest: d })); this.drum2('taiko', tt, 1.2); this.sweep('sine', 500, 900, tt, .5, .04, { decay: .2 }); } this.noise(t, 2.7, .05, { type: 'highpass', f: 3000, f2: 8000, rev: true }); break;
      case 'ring': [0, 7, 12, 16].forEach((n, i) => this.voice({ f: mtof(79 + n), t: t + i * .03, dur: .01, types: ['sine', 'sine'], mult: [1, 3.01], mix: [1, .15], peak: .045, a: .002, decay: .35, dest: d, pan: -.3 + i * .2 })); break;
      case 'rail': this.sweep('sine', 300, 2600, t, .12, .04, { decay: .06 }); this.noise(t + .08, .3, .18, { type: 'highpass', f: 1500, f2: 6000, pan, decay: .05 }); this.sweep('sine', 70, 30, t + .08, .6, .35, { decay: .18 }); this.crunchHit(t + .08, .15); break;
      case 'shock': this.sweep('sine', 160, 28, t, 1, .45, { decay: .28 }); this.noise(t, 1, .14, { f: 4000, f2: 90, pink: true, decay: .25 }); this.sweep('sine', 1800, 200, t, .4, .03, { decay: .12 }); break;
      case 'select': this.voice({ f: 1320, t, dur: .01, types: ['sine', 'triangle'], mult: [1, 2], mix: [1, .2], peak: .035, a: .001, decay: .04, dest: d }); this.noise(t, .02, .01, { type: 'highpass', f: 6000, decay: .005 }); break;
      case 'eshot': if (this.thr(name, 70)) return; this.sweep('sine', 520, 300, t, .12, .025, { pan: pan * .5, decay: .05 }); this.noise(t, .08, .012, { type: 'bandpass', f: 900, q: 3, decay: .03 }); break;
      case 'bossdie': for (let i = 0; i < 3; i++) { this.last.boomb = 0; this.play('boom', 2.4 + i * .3); }
        this.orchHit(t, 1.3); this.orchHit(t + 1.8, 1.6); break;
      case 'bomb': this.noise(t, .9, .12, { type: 'highpass', f: 2000, f2: 9000, rev: true });
        this.orchHit(t + .9, 1.4); this.sweep('sine', 110, 25, t + .9, 1.6, .55, { decay: .5 }); this.noise(t + .9, 1.5, .25, { f: 5000, f2: 80, pink: true, decay: .4 }); this.crunchHit(t + .9, .4); break;
      case 'combo': { const base = 72 + Math.min(12, a); [0, 4, 7, 12].forEach((n, i) => this.voice({ f: mtof(base + n), t: t + i * .05, dur: .01, types: ['triangle', 'sine'], mult: [1, 2], mix: [1, .4], peak: .05, a: .002, decay: .35, dest: d, pan: -.4 + i * .27 })); this.drum2('cymS', t + .15, .7); break; }
      case 'boost': this.noise(t, 1, .14, { f: 300, f2: 2600, q: .9, pink: true, decay: .35 }); this.sweep('sawtooth', 60, 140, t, .8, .03, { decay: .3, filt: 600 }); this.noise(t, .15, .06, { type: 'highpass', f: 3000, decay: .04 }); break;
      case 'restore': [48, 55, 60, 64, 67, 72].forEach((m, i) => this.voice({ f: mtof(m), t: t + i * .05, dur: 1.4, types: ['sawtooth', 'sawtooth'], det: [-10, 10], peak: .03, a: .25, r: 1, filt: { f: 1800 }, vib: 8, dest: d })); this.play('level'); break;
      case 'goblin': if (this.thr(name, 250)) return; [0, 7, 12, 19].forEach((n, i) => this.voice({ f: mtof(88 + n), t: t + i * .05, dur: .01, types: ['sine'], peak: .022, a: .002, decay: .12, dest: d, pan: Math.sin(i) * .7 })); break;
      case 'graze': if (this.thr(name, 45)) return; this.voice({ f: 2600 + Math.random() * 600, t, dur: .01, types: ['sine'], peak: .02, a: .001, decay: .04, dest: d, pan }); this.noise(t, .05, .02, { type: 'highpass', f: 7000, pan, decay: .015 }); break;
      case 'beat': this.sweep('sine', 72, 42, t, .25, .32, { decay: .07 }); this.sweep('sine', 64, 40, t + .22, .2, .22, { decay: .06 }); break;
    }
  }
  crunchHit(t, v) { const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = this.nb; g.gain.setValueAtTime(v, t); g.gain.setTargetAtTime(0, t, .05); const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; s.connect(f); f.connect(g); g.connect(this.crunch); s.start(t, Math.random()); s.stop(t + .4); }
  orchHit(t, v) {
    const prev = this.songBus; this.songBus = this.sfx;
    [38, 45, 50, 57, 62, 66, 69].forEach((m, i) => this.inst(i < 3 ? 'brassLow' : 'brass', m, t, .35, v * .9, (i - 3) * .2));
    this.drum('timp', t, v, 38); this.drum('cym', t, v * .8); this.drum('gran', t, v);
    this.songBus = prev;
  }
  drum2(name, t, v) { const prev = this.songBus; this.songBus = this.sfx; if (name === 'cymS') this.noise(t, .8, .04 * v, { type: 'highpass', f: 6000, decay: .25 }); else this.drum(name, t, v); this.songBus = prev; }
}
