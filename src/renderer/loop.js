const { AnimationPlayer } = require('./animation-player.js');
const { MoodModel } = require('./mood-model.js');
const { BehaviorController, STATES } = require('./behavior-controller.js');
const { Mover } = require('./mover.js');
const { WindowPerch, windowLanding } = require('./window-perch.js');
const { AudioManager } = require('./audio-manager.js');
const { createInputHandler } = require('./input-handler.js');
const { createStatusBubble } = require('./status-bubble.js');
const { createSpriteSheets } = require('./sprite-sheets.js');
const { SPRITES, CLIPS } = require('./sprite-config.js');
const { makeBrowserAudio } = require('./browser-audio.js');
const { getStrings } = require('../i18n.js');
const { ipcRenderer } = require('electron');

const DECISION_SECONDS = 2.5;
const FULL_ENERGY_NAP_SECONDS = 5;
const MOOD_REPORT_MS = 1000;
const WELCOME_BACK_MS = 15 * 60_000;
const REMINDER_RUN_SPEED = 360;
const TYPING_IDLE_MS = 350;
const TYPING_HIGHLIGHT_MS = 220;
const YAWN_DURATION_MS = 1100;
const SWEAT_INTERVAL_MS = 2200;
const INTERACTION_ACTIONS = new Set(['drag-start', 'pet', 'feed', 'play', 'sleep']);
const FALLBACK_COATS = {
  black: ['#423951', '#24202f'],
  ginger: ['#c87a4d', '#78462e'],
  silver: ['#9aa9bc', '#53657d'],
};
const strings = getStrings(new URLSearchParams(location.search).get('locale'));
document.documentElement.lang = strings.locale;

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const debug = document.getElementById('debug');
const bounds = { w: window.innerWidth, h: window.innerHeight };
const footprint = { w: 64, h: 64 };
const mood = new MoodModel();
const behavior = new BehaviorController();
const player = new AnimationPlayer(CLIPS);
const mover = new Mover({ x: bounds.w / 2, y: bounds.h - 80, speed: 70, bounds, footprint });
const audioPlayer = makeBrowserAudio();
const audio = new AudioManager({ player: audioPlayer, cooldownMs: 5000 });
const perch = new WindowPerch();
const status = createStatusBubble(document.getElementById('status-bubble'), bounds, strings.status);

let pixelRatio;
function resize() {
  bounds.w = window.innerWidth;
  bounds.h = window.innerHeight;
  pixelRatio = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(bounds.w * pixelRatio));
  canvas.height = Math.max(1, Math.round(bounds.h * pixelRatio));
  ctx.setTransform(canvas.width / Math.max(1, bounds.w), 0, 0, canvas.height / Math.max(1, bounds.h), 0, 0);
  ctx.imageSmoothingEnabled = false;
  mover.moveTo(mover.x, mover.y);
}
resize();
window.addEventListener('resize', resize);

const sprites = createSpriteSheets();
const pendingReminders = new Set();
const particles = [];
let appearance = { name: '', size: 64, skin: 'black' };
let pomodoro = null;
let reminderVisibleUntil = 0;
let surface = null;
let landingWindow = null;
let systemStatus = null;
let typingAt = -Infinity;
let typingSpeed = 1;
let yawnPending = false;
let yawnUntil = 0;
let nextSweat = 0;
let lastState = STATES.SIT;
let chase = { mode: 'off', target: null };
let grabOffset = null;
let reactionRemaining = 0;
let manualSleep = null;
let sleepMode;
let decisionRemaining = 0;
let zzzTimer = 0;
let nextMoodReport = 0;
let previousFrame = 0;
player.play(lastState.anim);

const getCatRect = () => ({ x: mover.x, y: mover.y, w: footprint.w, h: footprint.h });
const refreshHover = createInputHandler(
  canvas,
  getCatRect,
  handleInput,
  (over) => ipcRenderer.send('cat:hover', over)
);
ipcRenderer.on('cat:action', (_event, type) => handleInput({ type }));
ipcRenderer.on('cat:status-pinned', (_event, pinned) => status.setPinned(pinned));
ipcRenderer.on('cat:mute', (_event, muted) => audio.setMuted(muted));
ipcRenderer.on('cat:volume', (_event, percent) => audioPlayer.setVolume(percent / 100));
ipcRenderer.on('cat:idle-sleep', (_event, mode) => {
  if (mode !== 'idle' || !grabOffset) setSleepMode(mode);
});
ipcRenderer.on('cat:chase', (_event, state) => { chase = state; });
ipcRenderer.on('cat:appearance', (_event, state) => applyAppearance(state));
ipcRenderer.on('cat:pomodoro', (_event, state) => { pomodoro = state; });
ipcRenderer.on('cat:reminder', (_event, kinds) => {
  for (const kind of kinds) pendingReminders.add(strings.reminders.messages[kind]);
});

ipcRenderer.on('cat:perch', (_event, target) => { surface = target; });
ipcRenderer.on('cat:input-beat', (_event, { keys }) => {
  if (keys === 0) {
    typingAt = -Infinity;
    return;
  }
  const now = performance.now();
  const interval = now - typingAt;
  const speed = Math.max(0.75, Math.min(2, keys * 120 / Math.max(40, interval)));
  typingSpeed = interval < TYPING_IDLE_MS ? (typingSpeed + speed) / 2 : 1;
  typingAt = now;
});
ipcRenderer.on('cat:system-status', (_event, data) => {
  systemStatus = data;
  if (!data) {
    yawnPending = false;
    yawnUntil = 0;
  }
});
ipcRenderer.on('cat:system-reaction', (_event, reaction) => {
  if (reaction === 'yawn') yawnPending = true;
  if (reaction === 'night') status.show(strings.status.bedtime);
});
ipcRenderer.on('cat:desktop-notice', (_event, key) => {
  const message = strings.desktop[key];
  if (message) status.show(message);
});

function setSleepMode(mode) {
  if (sleepMode === mode) return;
  sleepMode = mode;
  audio.setQuiet(Boolean(mode));
  decisionRemaining = 0;
  if (!mode) return;

  reactionRemaining = 0;
  grabOffset = null;
  typingAt = -Infinity;
  yawnUntil = 0;
  zzzTimer = 0;
  particles.length = 0;
}

function applyAppearance(next) {
  appearance = next;
  sprites.select(next);
  if (next.size === footprint.w) return;

  const { x, y } = mover;
  const center = x + footprint.w / 2;
  const feet = y + footprint.h;
  footprint.w = next.size;
  footprint.h = next.size;
  mover.moveTo(center - footprint.w / 2, feet - footprint.h);
  if (grabOffset) {
    grabOffset.x += x - mover.x;
    grabOffset.y += y - mover.y;
  }
  decisionRemaining = 0;
}

function saveMood() {
  ipcRenderer.send('cat:save-mood', mood.snapshot());
  nextMoodReport = performance.now() + MOOD_REPORT_MS;
}

function useState(state, restart = false) {
  if (state === lastState && !restart) return;
  lastState = state;
  player.play(state.anim);
  audio.cue(state.sound);
}

function decide(clock, input = null) {
  const state = behavior.update(mood.dominantMood(clock), input, 0);
  useState(state, true);
  decisionRemaining = DECISION_SECONDS;
  if (state === STATES.WANDER) {
    const point = perch.wanderPoint() ?? mover.randomWanderPoint();
    mover.setTarget(point.x, point.y);
  }
  if (!input && (state === STATES.WANDER || state === STATES.SIT) && Math.random() < 0.04) {
    audio.cue('meow');
  }
}

function dragTo(point) {
  mover.moveTo(point.x - grabOffset.x, point.y - grabOffset.y);
}

function handleInput(input) {
  if (sleepMode === 'locked' && input.type !== 'context-menu' && input.type !== 'status') return;
  if (INTERACTION_ACTIONS.has(input.type) || (input.type === 'drag-end' && grabOffset)) {
    if (sleepMode === 'idle') setSleepMode(null);
    ipcRenderer.send('cat:interaction');
  }
  switch (input.type) {
    case 'drag-start':
      manualSleep = null;
      grabOffset = { x: input.x - mover.x, y: input.y - mover.y };
      perch.reset();
      reactionRemaining = 0;
      useState(STATES.DRAGGED);
      return;
    case 'drag-move':
      if (grabOffset) dragTo(input);
      return;
    case 'drag-end':
      if (grabOffset && input.moved) {
        dragTo(input);
        const edge = chase.mode === 'off' ? windowLanding(surface, mover) : null;
        landingWindow = edge === null ? null : surface.id;
        mover.startFall(edge ?? mover.floorY);
      }
      grabOffset = null;
      decisionRemaining = 0;
      return;
    case 'context-menu':
      ipcRenderer.send('cat:context-menu');
      return;
    case 'status':
      status.show();
      return;
    case 'pet':
      mood.pet();
      spawnHearts();
      break;
    case 'feed':
      mood.feed();
      spawnFood();
      break;
    case 'play':
      mood.play();
      break;
    case 'sleep':
      if (grabOffset || manualSleep) return;
      manualSleep = { minimumRemaining: mood.fullyRested ? FULL_ENERGY_NAP_SECONDS : 0 };
      reactionRemaining = 0;
      decide(new Date(), input);
      return;
    default:
      return;
  }
  manualSleep = null;
  decide(new Date(), input);
  reactionRemaining = DECISION_SECONDS;
  saveMood();
}

function showPendingReminders() {
  const visibleUntil = status.show([...pendingReminders]);
  pendingReminders.clear();
  return visibleUntil;
}

function updateReminder(dt, now) {
  if (now < reminderVisibleUntil) {
    useState(STATES.SIT);
    return true;
  }
  if (pendingReminders.size === 0) return false;

  mover.setTarget(mover.maxX / 2, mover.floorY / 2);
  mover.update(dt, REMINDER_RUN_SPEED);
  if (mover.arrived()) {
    useState(STATES.SIT);
    reminderVisibleUntil = showPendingReminders();
    audio.cue('meow', { priority: true });
  } else {
    useState(STATES.CHASE);
  }
  decisionRemaining = 0;
  return true;
}

function updateMovement(dt, clock, now) {
  if (grabOffset) return;
  if (sleepMode) {
    useState(STATES.SLEEP);
    if (sleepMode === 'idle' && pendingReminders.size) showPendingReminders();
    return;
  }

  const falling = mover.falling;
  if (falling) {
    const edge = landingWindow === surface?.id ? windowLanding(surface, mover) : null;
    mover.updateFall(dt, edge ?? mover.floorY);
    if (!mover.falling) landingWindow = null;
  }

  if (reactionRemaining > 0) {
    if (!falling && perch.attached) perch.update(surface, mover, 0);
    reactionRemaining -= dt;
    if (reactionRemaining <= 0) decisionRemaining = 0;
    return;
  }
  if (falling) {
    useState(STATES.FALLING);
    return;
  }
  if (updateReminder(dt, now)) {
    perch.reset();
    return;
  }

  if (manualSleep) {
    if (!mood.fullyRested || manualSleep.minimumRemaining > 0) {
      manualSleep.minimumRemaining = Math.max(0, manualSleep.minimumRemaining - dt);
      if (perch.attached) perch.update(surface, mover, 0);
      useState(STATES.SLEEP);
      return;
    }
    manualSleep = null;
    decisionRemaining = 0;
  }

  const chasing = chase.mode !== 'off';
  if (chasing) {
    perch.reset();
  } else {
    const wasAttached = perch.attached;
    if (perch.update(surface, mover, dt)) {
      useState(STATES.CHASE);
      decisionRemaining = 0;
      return;
    }
    if (mover.falling) {
      useState(STATES.FALLING);
      decisionRemaining = 0;
      return;
    }
    if (wasAttached !== perch.attached) decisionRemaining = 0;
  }

  if (yawnPending) {
    yawnPending = false;
    yawnUntil = now + YAWN_DURATION_MS;
    status.show(strings.status.lowBattery);
    useState(STATES.YAWN, true);
  }
  if (now < yawnUntil) {
    useState(STATES.YAWN);
    decisionRemaining = 0;
    return;
  }
  if (now - typingAt < TYPING_IDLE_MS) {
    useState(STATES.TYPING);
    decisionRemaining = 0;
    return;
  }
  if (chasing) {
    const moving = chase.target && mover.chase(chase.target, dt);
    useState(moving ? STATES.CHASE : STATES.SIT);
    decisionRemaining = 0;
    return;
  }

  decisionRemaining -= dt;
  if (decisionRemaining <= 0) decide(clock);
  if (lastState === STATES.WANDER) mover.update(dt);
}

function frame(now) {
  if (pixelRatio !== (window.devicePixelRatio || 1)) resize();
  const dt = Math.min(0.05, (now - previousFrame) / 1000);
  previousFrame = now;
  const clock = new Date();

  updateMovement(dt, clock, now);
  mood.tick(dt, clock, lastState.moodState);
  if (!sleepMode) player.update(lastState === STATES.TYPING ? dt * typingSpeed : dt);
  refreshHover();
  if (now >= nextMoodReport) saveMood();

  if (lastState === STATES.SLEEP && sleepMode !== 'locked') {
    zzzTimer -= dt;
    if (zzzTimer <= 0) { spawnZzz(); zzzTimer = 1.4; }
  } else {
    zzzTimer = 0;
  }

  if (sleepMode || !systemStatus?.sweat) {
    nextSweat = 0;
  } else if (now >= nextSweat) {
    spawnParticle('💦', { dx: footprint.w * 0.7, dy: footprint.h * 0.35, vy: 22, vx: 12, life: 1, size: 18 });
    nextSweat = now + SWEAT_INTERVAL_MS;
  }

  render(dt, now);
  status.update(now, getCatRect(), mood, clock, appearance.name, pomodoro, systemStatus, Boolean(sleepMode));
  debug.textContent = `${lastState.name} | H${mood.hunger | 0} E${mood.energy | 0} J${mood.happiness | 0}`;
  requestAnimationFrame(frame);
}

// Generic floating-emoji particle. Drifts up and fades out.
function spawnParticle(char, o = {}) {
  particles.push({
    x: mover.x + (o.dx ?? footprint.w / 2),
    y: mover.y + (o.dy ?? 0),
    char,
    vx: o.vx ?? 0,
    vy: o.vy ?? -30,
    size: o.size ?? 20,
    life: o.life ?? 1,
    maxLife: o.life ?? 1,
  });
}
function spawnHearts() {
  for (let i = 0; i < 2; i++) {
    spawnParticle('❤️', { dx: footprint.w / 2 + (Math.random() * 20 - 10), vy: -35, life: 1, size: 18 });
  }
}
function spawnFood() {
  spawnParticle('🍖', { dx: footprint.w / 2, dy: 6, vy: -24, life: 1.4, size: 24 });
}
function spawnZzz() {
  spawnParticle('💤', { dx: footprint.w * 0.62, dy: 6, vx: 10, vy: -18, life: 1.6, size: 18 });
}

function drawLaser({ x, y }) {
  ctx.save();
  ctx.shadowColor = '#ff4040';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#ff5252';
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff1dd';
  ctx.beginPath();
  ctx.arc(x, y, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTypingKeyboard(pressedKey) {
  ctx.save();
  ctx.scale(footprint.w / 32, footprint.h / 32);
  ctx.fillStyle = '#282038';
  ctx.fillRect(17, 25, 14, 7);
  ctx.fillRect(16, 26, 16, 5);
  ctx.fillStyle = '#867494';
  ctx.fillRect(17, 26, 14, 4);
  ctx.fillStyle = '#5a4a6c';
  ctx.fillRect(17, 30, 14, 1);
  ctx.fillStyle = '#beadd2';
  ctx.fillRect(21, 30, 6, 1);
  for (let key = 0; key < 6; key++) {
    ctx.fillStyle = '#ddcde9';
    ctx.fillRect(18 + key * 2, 26, 1, 1);
    ctx.fillStyle = key === pressedKey ? '#ffd19a' : '#f1e1f2';
    ctx.fillRect(19 + key * 2, 28, 1, 1);
  }
  ctx.restore();
}

function drawFallbackCat() {
  const asleep = lastState === STATES.SLEEP;
  const flip = mover.facing === -1;
  const [coat, outline] = FALLBACK_COATS[appearance.skin] ?? FALLBACK_COATS.black;
  ctx.save();
  ctx.translate(mover.x + (flip ? footprint.w : 0), mover.y);
  ctx.scale((flip ? -1 : 1) * footprint.w / 32, footprint.h / 32);
  if (asleep) ctx.translate(0, 4);
  ctx.fillStyle = outline;
  ctx.fillRect(2, 18, 3, 6);
  ctx.fillRect(4, 23, 9, 3);
  ctx.fillRect(9, 19, 15, 9);
  ctx.fillRect(16, 10, 14, 14);
  ctx.fillRect(16, 6, 4, 7);
  ctx.fillRect(26, 6, 4, 7);
  ctx.fillStyle = coat;
  ctx.fillRect(11, 20, 11, asleep ? 5 : 8);
  ctx.fillRect(17, 12, 12, 10);
  ctx.fillRect(17, 8, 3, 4);
  ctx.fillRect(26, 8, 3, 4);
  ctx.fillStyle = '#f4c78a';
  ctx.fillRect(19, 15, asleep ? 3 : 2, asleep ? 1 : 3);
  ctx.fillRect(25, 15, asleep ? 3 : 2, asleep ? 1 : 3);
  ctx.fillStyle = '#eea4ae';
  ctx.fillRect(23, 18, 2, 1);
  ctx.restore();
}

function render(dt, now) {
  ctx.clearRect(0, 0, bounds.w, bounds.h);
  const typing = lastState === STATES.TYPING;
  if (!sleepMode && !manualSleep && !typing && chase.mode === 'laser' && chase.target) drawLaser(chase.target);
  const clip = SPRITES.clips[lastState.anim] || SPRITES.clips.idle;
  const sheet = SPRITES.sheets[clip.sheet];
  const img = sprites.get(clip.sheet);
  const f = player.currentFrame();
  if (img) {
    const sx = ((clip.col || 0) + f) * sheet.frameW;
    const sy = clip.row * sheet.frameH;
    ctx.save();
    // Source art faces right, so mirror it when the cat faces left.
    const flip = mover.facing === -1;
    ctx.translate(mover.x + (flip ? footprint.w : 0), mover.y);
    if (flip) ctx.scale(-1, 1);
    if (typing) {
      const pressedKey = f > 0 && now - typingAt < TYPING_HIGHLIGHT_MS ? 3 + f : -1;
      drawTypingKeyboard(pressedKey);
    }
    // Make room for the keyboard just beneath the typing pose's front paws.
    const offsetX = typing ? -footprint.w / sheet.frameW : 0;
    const offsetY = typing ? -2 * footprint.h / sheet.frameH : 0;
    ctx.drawImage(img, sx, sy, sheet.frameW, sheet.frameH, offsetX, offsetY, footprint.w, footprint.h);
    ctx.restore();
  } else {
    drawFallbackCat();
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.font = `${p.size}px serif`;
    ctx.fillText(p.char, p.x, p.y);
    ctx.globalAlpha = 1;
  }
}

async function start() {
  try {
    const state = await ipcRenderer.invoke('cat:load-state');
    if (state) {
      const awayMs = mood.restore(state.mood);
      audio.setMuted(state.muted);
      if (state.volume !== undefined) audioPlayer.setVolume(state.volume / 100);
      status.setPinned(state.statusPinned);
      chase = state.chase;
      applyAppearance(state.appearance);
      pomodoro = state.pomodoro;
      surface = state.desktop.surface;
      systemStatus = state.desktop.system;
      if (sleepMode === undefined) setSleepMode(state.desktop.sleepMode);
      if (awayMs >= WELCOME_BACK_MS) {
        status.show(mood.hunger >= 80 ? strings.status.welcomeHungry : strings.status.welcomeBack);
      }
    }
  } catch (error) {
    console.error('Could not load DeskCat settings', error);
  }
  saveMood();
  previousFrame = performance.now();
  requestAnimationFrame(frame);
}

start();
