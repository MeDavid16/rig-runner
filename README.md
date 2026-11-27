# Rig Runner

A Star Fox–style 3D browser shooter set inside a gaming PC. Kai shrinks down and flies his jet through eight stages of his own rig (keyboard, AIO cooler, GPU, Northbridge & RAM, rear I/O, monitor, CPU, and the whole case) to take down rogue components and each stage's boss.

## Play

**Online:** https://medavid16.github.io/rig-runner/ (once GitHub Pages is enabled)

**Locally:** no build step. Serve the folder with any static web server and open `index.html`, for example:

```
npx serve .
# or
python3 -m http.server 8000
```

(Opening the file directly from disk won't work because the game uses ES modules.)

## Features

- 8 stages, each with its own themed environment, sky, obstacles, enemies, boss, and orchestral soundtrack
- 3 primary weapons (12 levels), 30 secondary weapons (6 levels plus an evolution), 30 passives (4 levels)
- Procedurally built 3D models and synthesized music and sound effects (no external assets besides three.js from a CDN)

## Code layout

| File | What it holds |
|---|---|
| `index.html` | Page, HUD and menus |
| `js/game.js` | Game loop, weapons, enemies, effects, UI |
| `js/weapons.js` | Weapon and passive data |
| `js/stages.js` | Stage list and environment builders |
| `js/obstacles.js` | Themed environmental obstacles |
| `js/models.js`, `js/pieces.js`, `js/enemies2.js` | Procedural 3D models |
| `js/sky.js` | Per-stage skies |
| `js/audio.js` | Music and sound synthesis |
