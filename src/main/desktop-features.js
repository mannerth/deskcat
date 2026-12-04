const os = require('node:os');
const { screen, powerMonitor } = require('electron');
const { watchDesktopSession } = require('./desktop-session');
const { DESK_IDLE_SECONDS } = require('./reminder-timers');
const { cpuTotals, cpuUsage, memoryUsage, SystemReactions } = require('./system-stats');

const PERCH_SAMPLE_MS = 200;
const SYSTEM_SAMPLE_MS = 4000;
const INPUT_BATCH_MS = 40;

function windowSurface(rect, area) {
  if (!rect || ![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite)) return null;
  const left = Math.max(0, rect.x - area.x);
  const right = Math.min(area.width, rect.x + rect.width - area.x);
  const top = rect.y - area.y;
  if (right <= left || top >= area.height || top + rect.height <= 0) return null;
  return { id: rect.id, left, right, top };
}

function createDesktopFeatures(win, store, onChange) {
  const saved = store.get('desktopFeatures', {}) ?? {};
  let settings = { perch: saved.perch === true, rhythm: saved.rhythm === true, system: saved.system === true };
  const reactions = new SystemReactions(store.get('lastNightNudge', ''));
  let platform;
  let surface = null;
  let system = null;
  let perchTimer = null;
  let systemTimer = null;
  let inputTimer = null;
  let stopInput = null;
  let pendingBeats = 0;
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
    const front = isAvailable() ? adapter()?.frontWindow() : null;
    publishSurface(windowSurface(front, win.getContentBounds()));
  }

  function startPerch() {
    if (perchTimer !== null) return true;
    if (!adapter()) {
      send('cat:desktop-notice', 'perchUnavailable');
      return false;
    }
    pollWindow();
    perchTimer = setInterval(pollWindow, PERCH_SAMPLE_MS);
    return true;
  }

  function stopPerch() {
    clearInterval(perchTimer);
    perchTimer = null;
    publishSurface(null);
  }

  function queueBeat(count) {
    pendingBeats = Math.min(12, pendingBeats + count);
    if (inputTimer !== null) return;
    inputTimer = setTimeout(() => {
      inputTimer = null;
      if (isAvailable()) send('cat:input-beat', pendingBeats);
      pendingBeats = 0;
    }, INPUT_BATCH_MS);
  }

  function startRhythm(requestPermission) {
    if (stopInput !== null) return true;
    const native = adapter();
    if (!native) {
      send('cat:desktop-notice', 'rhythmUnavailable');
      return false;
    }
    try {
      stopInput = native.startInput(queueBeat, requestPermission);
      return true;
    } catch (error) {
      if (error.code === 'INPUT_MONITORING_REQUIRED') {
        send('cat:desktop-notice', 'inputMonitoring');
      } else {
        console.error('Could not enable DeskCat input rhythm', error);
        send('cat:desktop-notice', 'rhythmFailed');
      }
      return false;
    }
  }

  function clearBeats() {
    clearTimeout(inputTimer);
    inputTimer = null;
    pendingBeats = 0;
    send('cat:input-beat', 0);
  }

  function stopRhythm() {
    stopInput?.();
    stopInput = null;
    clearBeats();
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
    if (systemTimer !== null) return true;
    previousCpu = null;
    sampleSystem();
    systemTimer = setInterval(sampleSystem, SYSTEM_SAMPLE_MS);
    return true;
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
      if (enabled && !controls[name].start(false)) available[name] = false;
    }
    if (Object.keys(settings).some((name) => available[name] !== settings[name])) save(available);
  }

  function setEnabled(name, enabled) {
    if (!Object.hasOwn(controls, name) || settings[name] === enabled) return;
    if (enabled && !controls[name].start(true)) {
      onChange();
      return;
    }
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
    },
    resume() {
      if (settings.perch) pollWindow();
      if (settings.system) sampleSystem();
    },
  });

  win.once('closed', () => {
    for (const control of Object.values(controls)) control.stop();
    platform?.dispose?.();
  });

  return { start, setEnabled, getState: () => settings, getSnapshot: () => ({ surface, system }) };
}

module.exports = { createDesktopFeatures, windowSurface };
