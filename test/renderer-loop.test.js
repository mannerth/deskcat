jest.mock('electron', () => ({
  ipcRenderer: { on: jest.fn(), send: jest.fn(), invoke: jest.fn() },
}));
jest.mock('../src/renderer/status-bubble', () => ({ createStatusBubble: jest.fn() }));

async function startRenderer(energy, chaseMode = 'cursor', { muted = true, sleepMode = null, volume, hasArt = true } = {}) {
  jest.resetModules();
  jest.useFakeTimers({ now: new Date(2026, 0, 1, 12) });
  const { ipcRenderer } = require('electron');
  const { createStatusBubble } = require('../src/renderer/status-bubble');
  const events = new Map();
  const canvasEvents = new Map();
  const windowEvents = new Map();
  const debug = {};
  let spriteColumn;
  const fills = new Set();
  const particles = [];
  const sounds = [];
  const playedVolumes = [];
  const notices = [];
  const ctx = {
    clearRect() { fills.clear(); particles.length = 0; },
    fillRect() { fills.add(this.fillStyle); },
    fillText(text) { particles.push(text); },
    save() {}, restore() {}, scale() {}, translate() {}, setTransform: jest.fn(),
    drawImage(_image, sourceX) { spriteColumn = sourceX / 32; },
  };
  const canvas = {
    getContext: () => ctx,
    addEventListener: (name, listener) => canvasEvents.set(name, listener),
  };
  let frame;
  let energyNow;
  let catPosition;
  Object.assign(globalThis, {
    location: new URL('https://deskcat.test/'),
    document: { documentElement: {}, getElementById: (id) => id === 'stage' ? canvas : debug },
    window: {
      innerWidth: 1000,
      innerHeight: 800,
      addEventListener: (name, listener) => windowEvents.set(name, listener),
    },
    Image: class { complete = true; naturalWidth = hasArt ? 384 : 0; },
    Audio: class {
      constructor(url) { this.file = url.split('/').at(-1); }
      play() { sounds.push(this.file); playedVolumes.push(this.volume); return Promise.resolve(); }
      pause() {}
    },
    requestAnimationFrame: (callback) => { frame = callback; },
  });
  createStatusBubble.mockReturnValue({
    setPinned() {},
    show(note) { notices.push(note); return performance.now() + 8000; },
    update(_now, cat, mood) {
      energyNow = mood.energy;
      catPosition = cat;
    },
  });
  ipcRenderer.on.mockImplementation((name, listener) => events.set(name, listener));
  ipcRenderer.invoke.mockResolvedValue({
    mood: { energy, hunger: 20, happiness: 50, savedAt: Date.now() },
    muted,
    volume,
    appearance: { name: '', skin: 'black', size: 64 },
    chase: { mode: chaseMode, target: { x: 900, y: 750 } },
    desktop: { surface: null, system: null, sleepMode },
  });
  require('../src/renderer/loop');
  await Promise.resolve();

  return {
    action: (type) => events.get('cat:action')(null, type),
    inputBeat: (keys) => events.get('cat:input-beat')(null, { keys }),
    setSurface: (surface) => events.get('cat:perch')(null, surface),
    idleSleep: (mode) => events.get('cat:idle-sleep')(null, mode),
    reminder: (kind) => events.get('cat:reminder')(null, [kind]),
    setMuted: (muted) => events.get('cat:mute')(null, muted),
    setVolume: (percent) => events.get('cat:volume')(null, percent),
    click(clientX, clientY) {
      const event = { clientX, clientY, button: 0 };
      canvasEvents.get('mousedown')(event);
      windowEvents.get('mouseup')(event);
    },
    advance(ms) {
      for (let elapsed = 0; elapsed < ms; elapsed += 50) {
        jest.advanceTimersByTime(50);
        frame(performance.now());
      }
    },
    drag() {
      const start = { clientX: catPosition.x + 10, clientY: catPosition.y + 10, button: 0 };
      const end = { ...start, clientX: start.clientX - 10 };
      canvasEvents.get('mousedown')(start);
      canvasEvents.get('mousemove')({ ...end, buttons: 1 });
      windowEvents.get('mouseup')(end);
    },
    get state() { return debug.textContent.split(' | ')[0]; },
    get energy() { return energyNow; },
    get x() { return catPosition.x; },
    get y() { return catPosition.y; },
    get spriteColumn() { return spriteColumn; },
    get showsKeyboard() { return fills.has('#867494'); },
    get highlightsKey() { return fills.has('#ffd19a'); },
    get showsFallbackCat() { return fills.has('#423951'); },
    canvas, ctx, particles, sounds, notices, playedVolumes,
  };
}

afterEach(() => {
  jest.useRealTimers();
  for (const name of ['location', 'document', 'window', 'Image', 'Audio', 'requestAnimationFrame']) {
    delete globalThis[name];
  }
});

test('the built-in cat remains visible and responds to feeding without a sprite sheet', async () => {
  const cat = await startRenderer(80, 'off', { hasArt: false });
  cat.advance(50);
  expect(cat.showsFallbackCat).toBe(true);
  cat.action('feed');
  cat.advance(50);
  expect(cat.state).toBe('EAT');
  expect(cat.particles).toContain('🍖');
  expect(cat.showsFallbackCat).toBe(true);
});

test.each([[500, 595], [2200, 242]])('the cat falls to the desktop if its window perch disappears after %i ms', async (elapsed, height) => {
  const cat = await startRenderer(30, 'off');
  cat.setSurface({ id: 'window', left: 200, right: 800, top: 300 });
  cat.advance(elapsed);
  const before = cat.y;
  expect(before).toBeCloseTo(height);

  cat.setSurface(null);
  cat.advance(50);
  expect(cat.state).toBe('FALLING');
  cat.advance(250);
  expect(cat.y).toBeGreaterThan(before);
  cat.advance(3000);
  expect(cat.y).toBe(736);
  expect(cat.state).toBe('REST');
});

test('manual sleep recovers from current energy and resumes following at full energy', async () => {
  const cat = await startRenderer(80);
  cat.action('sleep');
  cat.advance(10000);
  expect(cat.state).toBe('SLEEP');
  expect(cat.energy).toBeCloseTo(85);
  const sleepX = cat.x;

  cat.action('sleep');
  cat.advance(30000);
  expect(cat.energy).toBeCloseTo(100);
  expect(cat.x).toBe(sleepX);
  cat.advance(100);
  expect(cat.state).toBe('CHASE');
  expect(cat.x).toBeGreaterThan(sleepX);
});

test('a full-energy nap lasts five seconds and repeated clicks do not extend it', async () => {
  const cat = await startRenderer(100);
  cat.action('sleep');
  cat.advance(4000);
  cat.action('sleep');
  cat.advance(950);
  expect(cat.state).toBe('SLEEP');
  expect(cat.energy).toBe(100);
  cat.advance(150);
  expect(cat.state).toBe('CHASE');
});

test.each([['feed', 'EAT'], ['play', 'PLAY'], ['drag', 'FALLING']])('%s wakes the cat early', async (action, state) => {
  const cat = await startRenderer(80);
  cat.action('sleep');
  cat.advance(3000);
  if (action === 'drag') cat.drag();
  else cat.action(action);
  cat.advance(50);
  expect(cat.state).toBe(state);
  const wakeX = cat.x;
  cat.advance(3000);
  expect(cat.x).toBeGreaterThan(wakeX);
});

test('fast typing keeps the paw cycle advancing and pauses following until the keyboard retracts', async () => {
  const cat = await startRenderer(80);
  cat.inputBeat(1);
  cat.advance(50);
  expect(cat.state).toBe('TYPING');
  expect(cat.showsKeyboard).toBe(true);
  const typingX = cat.x;
  const columns = new Set();
  const highlights = new Set();
  for (let batch = 0; batch < 30; batch++) {
    cat.inputBeat(12);
    cat.advance(50);
    columns.add(cat.spriteColumn);
    highlights.add(cat.highlightsKey);
  }
  expect(columns).toEqual(new Set([3, 4, 5]));
  expect(highlights).toEqual(new Set([true, false]));
  cat.advance(250);
  expect(cat.showsKeyboard).toBe(true);
  expect(cat.x).toBe(typingX);
  cat.advance(50);
  expect(cat.showsKeyboard).toBe(false);
  expect(cat.state).toBe('CHASE');
  expect(cat.x).toBeGreaterThan(typingX);
});

test('clicking away from the cat leaves it alone, and clicking the cat pets it', async () => {
  const cat = await startRenderer(80, 'off');
  cat.advance(50);
  cat.click(10, 10);
  cat.advance(50);
  expect(['SIT', 'WANDER']).toContain(cat.state);
  expect(cat.particles).toEqual([]);
  cat.click(cat.x + 10, cat.y + 10);
  cat.advance(50);
  expect(cat.state).toBe('PET_REACT');
});

test('clearing key presses cancels the typing animation immediately', async () => {
  const cat = await startRenderer(80, 'off');
  cat.inputBeat(1);
  cat.advance(50);
  expect(cat.state).toBe('TYPING');
  cat.inputBeat(0);
  cat.advance(50);
  expect(cat.showsKeyboard).toBe(false);
  expect(['SIT', 'WANDER']).toContain(cat.state);
});

test('an unlocked quiet cat shows Zzz and Pomodoro reminders without moving or making a sound', async () => {
  const cat = await startRenderer(80, 'cursor', { muted: false });
  cat.inputBeat(1);
  cat.advance(50);
  expect(cat.state).toBe('TYPING');

  cat.idleSleep('idle');
  cat.advance(50);
  const { x, y, energy, spriteColumn } = cat;
  expect(cat.particles).toEqual(['💤']);
  cat.reminder('focus-done');
  cat.advance(50);
  expect(cat.notices).toEqual([['Time for a break.']]);
  cat.reminder('break-done');
  cat.inputBeat(4);
  cat.advance(2000);
  expect(cat.state).toBe('SLEEP');
  expect(cat.x).toBe(x);
  expect(cat.y).toBe(y);
  expect(cat.spriteColumn).toBe(spriteColumn);
  expect(cat.showsKeyboard).toBe(false);
  expect(cat.particles).toEqual(['💤']);
  expect(cat.sounds).toEqual([]);
  expect(cat.notices).toEqual([['Time for a break.'], ['Break over. Ready to focus?']]);
  expect(cat.energy).toBeGreaterThan(energy);

  cat.idleSleep(null);
  cat.advance(2000);
  expect(cat.notices).toHaveLength(2);
  expect(cat.particles).not.toContain('💤');
});

test('a locked cat holds pending reminders and ignores interactions until unlocked', async () => {
  const cat = await startRenderer(80, 'cursor', { muted: false, sleepMode: 'locked' });
  cat.advance(50);
  const x = cat.x;
  cat.reminder('water');
  cat.click(cat.x + 10, cat.y + 10);
  cat.drag();
  cat.action('feed');
  cat.advance(250);
  expect(cat.state).toBe('SLEEP');
  expect(cat.x).toBe(x);
  expect(cat.notices).toEqual([]);
  expect(cat.particles).toEqual([]);

  cat.idleSleep('idle');
  cat.advance(50);
  expect(cat.notices).toHaveLength(1);
  expect(cat.sounds).toEqual([]);
});

test.each([['click', 'PET_REACT'], ['drag', 'FALLING'], ['feed', 'EAT'], ['play', 'PLAY']])(
  'a direct %s wakes a quiet cat on an unlocked desktop', async (action, state) => {
    const cat = await startRenderer(80, 'off', { sleepMode: 'idle' });
    cat.advance(50);
    if (action === 'click') cat.click(cat.x + 10, cat.y + 10);
    else if (action === 'drag') cat.drag();
    else cat.action(action);
    cat.advance(50);
    expect(cat.state).toBe(state);
  }
);

test('a cat launched during inactivity sleeps before it can start following', async () => {
  const cat = await startRenderer(100, 'cursor', { muted: false, sleepMode: 'idle' });
  cat.advance(50);
  const x = cat.x;
  expect(cat.state).toBe('SLEEP');
  expect(cat.sounds).toEqual([]);
  cat.idleSleep(null);
  cat.advance(50);
  expect(cat.state).toBe('CHASE');
  expect(cat.x).toBeGreaterThan(x);
});

test('changing scale reallocates the canvas while preserving logical hit coordinates', async () => {
  const cat = await startRenderer(80);
  expect(cat.canvas.width).toBe(1000);
  expect(cat.ctx.setTransform).toHaveBeenLastCalledWith(1, 0, 0, 1, 0, 0);
  window.devicePixelRatio = 2;
  cat.advance(50);
  expect(cat.canvas.width).toBe(2000);
  expect(cat.canvas.height).toBe(1600);
  expect(cat.ctx.setTransform).toHaveBeenLastCalledWith(2, 0, 0, 2, 0, 0);
  expect(cat.ctx.imageSmoothingEnabled).toBe(false);
  cat.click(cat.x + 10, cat.y + 10);
  cat.advance(50);
  expect(cat.state).toBe('PET_REACT');
});

test('saved and live volume reach each cue independently from mute', async () => {
  const cat = await startRenderer(80, 'cursor', { muted: false, volume: 35 });
  cat.action('feed');
  expect(cat.playedVolumes).toEqual([0.35]);
  cat.setMuted(true);
  cat.setVolume(22);
  cat.action('pet');
  expect(cat.playedVolumes).toEqual([0.35]);
  cat.setMuted(false);
  cat.action('pet');
  expect(cat.playedVolumes).toEqual([0.35, 0.22]);
});
