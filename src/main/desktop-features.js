const os = require('node:os');
const { screen, powerMonitor } = require('electron');
const { watchDesktopSession } = require('./desktop-session');
const { DESK_IDLE_SECONDS } = require('./reminder-timers');
const { cpuTotals, cpuUsage, memoryUsage, SystemReactions } = require('./system-stats');

const PERCH_SAMPLE_MS = 200;
const SYSTEM_SAMPLE_MS = 4000;
const CAT_IDLE_SECONDS = 10;
const IDLE_SLEEP_SAMPLE_MS = 250;
const INPUT_BATCH_MS = 40;
const MAX_PRESSES_PER_BATCH = 12;

function windowSurface(rect, area) {
  if (!rect || ![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite)) return null;
  const left = Math.max(0, rect.x - area.x);
  const right = Math.min(area.width, rect.x + rect.width - area.x);
  const top = rect.y - area.y;
  if (right <= left || top >= area.height || top + rect.height <= 0) return null;
  return { id: rect.id, left, right, top };
}

function createDesktopFeatures(win, store, onChange, getSettingsPerch = () => null) {
  const saved = store.get('desktopFeatures', {}) ?? {};
  let settings = {
    perch: saved.perch === true,
    rhythm: saved.rhythm === true,
    idleSleep: saved.idleSleep !== false,
    system: saved.system === true,
  };
  const reactions = new SystemReactions(store.get('lastNightNudge', ''));
  let platform;
  let surface = null;
  let focusedSettingsSurfaceId = null;
  let system = null;
  let sleepMode = null;
  let perchTimer = null;
  let systemTimer = null;
  let idleSleepTimer = null;
  let keyboardIdle = null;
  let idleSleepPausedAt = null;
  let lastInteractionAt = -Infinity;
  let inputTimer = null;
  let stopInput = null;
  let pendingKeys = 0;
  let previousCpu = null;

  function send(channel, data) {
    if (!win.isDestroyed()) win.webContents.send(channel, data);
  }

  function adapter() {
    if (platform !== undefined) return platform;
    try {
      if (process.platform === 'win32') platform = require('./platform/windows').createWindowsAdapter(win, screen);
      else if (process.platform === 'darwin') platform = require('./platform/macos').createMacAdapter();
      else platform = null;
    } catch (error) {
      console.error('Could not load the DeskCat desktop adapter', error);
      platform = null;
    }
    return platform;
  }

  function publishSurface(next) {
    if (next?.id === surface?.id && next?.left === surface?.left
      && next?.right === surface?.right && next?.top === surface?.top) return;
    surface = next;
    send('cat:perch', surface);
  }

  function pollWindow() {
    if (!isAvailable()) {
      publishSurface(null);
      return;
    }
    const settingsTarget = getSettingsPerch();
    const front = settingsTarget ?? adapter()?.frontWindow();
    const next = windowSurface(front, win.getContentBounds());
    const settingsSurfaceId = settingsTarget && next ? next.id : null;
    if (settingsSurfaceId !== null && settingsSurfaceId !== focusedSettingsSurfaceId) noteInteraction();
    focusedSettingsSurfaceId = settingsSurfaceId;
    publishSurface(next);
  }

  function startPerch() {
    if (perchTimer !== null) return;
    if (!adapter()) return 'perchUnavailable';
    pollWindow();
    perchTimer = setInterval(pollWindow, PERCH_SAMPLE_MS);
  }

  function stopPerch() {
    clearInterval(perchTimer);
    perchTimer = null;
    focusedSettingsSurfaceId = null;
    publishSurface(null);
  }

  function queueKeyPresses(keys) {
    if (!isAvailable()) return;
    pendingKeys = Math.min(MAX_PRESSES_PER_BATCH, pendingKeys + keys);
    if (inputTimer !== null) return;
    inputTimer = setTimeout(() => {
      inputTimer = null;
      if (isAvailable()) send('cat:input-beat', { keys: pendingKeys });
      pendingKeys = 0;
    }, INPUT_BATCH_MS);
  }

  function startRhythm(requestPermission) {
    if (stopInput !== null) return;
    const native = adapter();
    if (!native) return 'rhythmUnavailable';
    try {
      stopInput = native.startInput(queueKeyPresses, requestPermission);
    } catch (error) {
      if (error.code === 'INPUT_MONITORING_REQUIRED') return 'inputMonitoring';
      console.error('Could not enable DeskCat input rhythm', error);
      return 'rhythmFailed';
    }
    startKeyboardIdle();
  }

  function clearBeats() {
    clearTimeout(inputTimer);
    inputTimer = null;
    pendingKeys = 0;
    send('cat:input-beat', { keys: 0 });
  }

  function stopRhythm() {
    stopKeyboardIdle();
    stopInput?.();
    stopInput = null;
    clearBeats();
  }

  function publishSleepMode(mode) {
    if (mode === sleepMode) return;
    sleepMode = mode;
    send('cat:idle-sleep', mode);
  }

  function pauseIdleSleep() {
    idleSleepPausedAt ??= performance.now();
    lastInteractionAt = -Infinity;
    publishSleepMode('locked');
  }

  function sampleIdleSleep() {
    if (!isAvailable()) {
      pauseIdleSleep();
      return;
    }

    const now = performance.now();
    const secondsSinceKey = keyboardIdle?.secondsSinceKey() ?? Infinity;
    const secondsSinceActivity = Math.min(secondsSinceKey, (now - lastInteractionAt) / 1000);
    // Unlocking alone does not wake the cat. Wait for a key or a direct interaction.
    if (idleSleepPausedAt !== null && secondsSinceActivity < (now - idleSleepPausedAt) / 1000) {
      idleSleepPausedAt = null;
    }
    publishSleepMode(idleSleepPausedAt !== null || secondsSinceActivity >= CAT_IDLE_SECONDS ? 'idle' : null);
  }

  function noteInteraction() {
    if (idleSleepTimer === null || !isAvailable()) return;
    lastInteractionAt = performance.now();
    idleSleepPausedAt = null;
    publishSleepMode(null);
  }

  function startKeyboardIdle() {
    if (idleSleepTimer === null || stopInput === null || keyboardIdle) return;
    try {
      keyboardIdle = adapter()?.startKeyboardIdle() ?? null;
    } catch (error) {
      console.error('Could not start the DeskCat keyboard idle timer', error);
    }
  }

  function stopKeyboardIdle() {
    keyboardIdle?.stop?.();
    keyboardIdle = null;
  }

  function startIdleSleep() {
    if (idleSleepTimer !== null) return;
    idleSleepTimer = setInterval(sampleIdleSleep, IDLE_SLEEP_SAMPLE_MS);
    startKeyboardIdle();
    if (!keyboardIdle) lastInteractionAt = performance.now();
    sampleIdleSleep();
  }

  function stopIdleSleep() {
    clearInterval(idleSleepTimer);
    idleSleepTimer = null;
    stopKeyboardIdle();
    idleSleepPausedAt = null;
    lastInteractionAt = -Infinity;
    publishSleepMode(null);
  }

  function sampleSystem() {
    if (!isAvailable()) {
      previousCpu = null;
      reactions.resetActivity();
      return;
    }
    const sample = cpuTotals(os.cpus());
    const cpu = cpuUsage(previousCpu, sample);
    previousCpu = sample;
    const native = adapter();
    const memory = memoryUsage(os.totalmem(), native?.availableMemory?.() ?? os.freemem());
    const battery = native?.battery() ?? null;
    const present = powerMonitor.getSystemIdleTime() < DESK_IDLE_SECONDS;
    const { sweat, yawn, night } = reactions.sample({ cpu, memory, battery }, new Date(), present);
    system = { cpu, memory, battery, sweat };
    send('cat:system-status', system);
    if (yawn) send('cat:system-reaction', 'yawn');
    if (night) {
      store.set('lastNightNudge', night);
      send('cat:system-reaction', 'night');
    }
  }

  function startSystem() {
    if (systemTimer !== null) return;
    previousCpu = null;
    sampleSystem();
    systemTimer = setInterval(sampleSystem, SYSTEM_SAMPLE_MS);
  }

  function stopSystem() {
    clearInterval(systemTimer);
    systemTimer = null;
    previousCpu = null;
    reactions.resetActivity();
    system = null;
    send('cat:system-status', null);
  }

  const controls = {
    perch: { start: startPerch, stop: stopPerch },
    rhythm: { start: startRhythm, stop: stopRhythm },
    idleSleep: { start: startIdleSleep, stop: stopIdleSleep },
    system: { start: startSystem, stop: stopSystem },
  };

  function save(next) {
    store.set('desktopFeatures', next);
    settings = next;
    onChange();
  }

  function start() {
    const available = { ...settings };
    for (const [name, enabled] of Object.entries(settings)) {
      const error = enabled && controls[name].start(false);
      if (error) {
        available[name] = false;
        send('cat:desktop-notice', error);
      }
    }
    if (Object.keys(settings).some((name) => available[name] !== settings[name])) save(available);
  }

  function setEnabled(name, enabled) {
    if (!Object.hasOwn(controls, name) || settings[name] === enabled) return;
    const error = enabled && controls[name].start(true);
    if (error) return error;
    if (!enabled) controls[name].stop();
    save({ ...settings, [name]: enabled });
    if (enabled && name === 'system') send('cat:action', 'status');
  }

  const isAvailable = watchDesktopSession(win, {
    pause() {
      previousCpu = null;
      reactions.resetActivity();
      publishSurface(null);
      if (settings.rhythm) clearBeats();
      if (idleSleepTimer !== null) pauseIdleSleep();
    },
    resume() {
      if (idleSleepTimer !== null) sampleIdleSleep();
      if (settings.perch) pollWindow();
      if (settings.system) sampleSystem();
    },
  });

  win.once('closed', () => {
    for (const control of Object.values(controls)) control.stop();
    platform?.dispose?.();
  });

  return { start, setEnabled, noteInteraction, getState: () => settings, getSnapshot: () => ({ surface, system, sleepMode }) };
}

module.exports = { createDesktopFeatures, windowSurface };
