// Frame metadata for the octopusinkus "Cat Pack" sheet:
//   assets/cats/cat.png  (384x288 = 12 cols x 9 rows of 32x32)
// Frame counts per row were measured from the sheet. Side-view rows face right in
// the source art; loop.js mirrors them when the cat faces left.
// Clip KEYS (idle/walk/run/sit/lick/paw/yarn/sleep) are referenced by other modules.
const SPRITE_DIMENSIONS = { width: 384, height: 288 };
const COATS = {
  black: {},
  ginger: {
    palette: { 0x322b28: [194, 107, 57], 0x222034: [130, 62, 40], 0x221c1a: [73, 38, 32] },
  },
  silver: {
    palette: { 0x322b28: [151, 166, 180], 0x222034: [89, 104, 128], 0x221c1a: [49, 57, 76] },
  },
};

const SPRITES = {
  sheets: {
    main: { src: '../../assets/cats/cat.png', frameW: 32, frameH: 32 },
  },
  clips: {
    idle:  { sheet: 'main', row: 0, frames: 9,  fps: 6,  loop: true }, // sit upright (front)
    sit:   { sheet: 'main', row: 0, frames: 9,  fps: 4,  loop: true }, // reuse sitting, slower
    lick:  { sheet: 'main', row: 2, frames: 11, fps: 8,  loop: true }, // groom / lick (used for EAT)
    paw:   { sheet: 'main', row: 3, frames: 6,  fps: 8,  loop: true }, // low crouch (used for BEG)
    typing: { sheet: 'main', row: 3, col: 3, frames: 3, fps: 12, loop: true }, // paw reaches forward
    walk:  { sheet: 'main', row: 5, frames: 10, fps: 10, loop: true }, // side walk cycle
    run:   { sheet: 'main', row: 6, frames: 10, fps: 14, loop: true }, // low fast run
    yarn:  { sheet: 'main', row: 7, frames: 11, fps: 10, loop: true }, // play with pink yarn ball
    yawn:  { sheet: 'main', row: 8, frames: 6,  fps: 6,  loop: false }, // stretch and settle
    // sleep: row 4 settles into lying flat; start at col 8 so we loop only the
    // two calm "lying still" frames (col 0-7 are the sit-down lead-in), slow fps
    // = gentle breathing, not the row-8 roll/stretch that looked like movement.
    sleep: { sheet: 'main', row: 4, col: 8, frames: 2, fps: 2, loop: true },
  },
};

// AnimationPlayer only needs {frames, fps, loop} per clip:
const CLIPS = Object.fromEntries(
  Object.entries(SPRITES.clips).map(([k, v]) => [k, { frames: v.frames, fps: v.fps, loop: v.loop }])
);

module.exports = { SPRITES, CLIPS, SPRITE_DIMENSIONS, COATS };
