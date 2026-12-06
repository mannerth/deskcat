jest.mock('electron', () => {
  const { EventEmitter } = require('node:events');
  return {
    powerMonitor: Object.assign(new EventEmitter(), {
      getSystemIdleState: () => 'active',
      getSystemIdleTime: jest.fn(() => 0),
    }),
  };
});
jest.mock('../src/main/platform/macos', () => ({ createMacAdapter: jest.fn() }));
jest.mock('../src/main/platform/windows', () => ({ createWindowsAdapter: jest.fn() }));

const { EventEmitter } = require('node:events');
const { powerMonitor } = require('electron');
const { createReminders } = require('../src/main/reminders');
const { createDesktopFeatures } = require('../src/main/desktop-features');
const { createMacAdapter } = require('../src/main/platform/macos');
const { createWindowsAdapter } = require('../src/main/platform/windows');
const { DURATIONS } = require('../src/main/reminder-timers');
const platformProperty = Object.getOwnPropertyDescriptor(process, 'platform');

let win;

beforeEach(() => {
  jest.useFakeTimers({ now: 0 });
  powerMonitor.getSystemIdleTime.mockReturnValue(0);
  win = Object.assign(new EventEmitter(), { isDestroyed: () => false, webContents: { send: jest.fn() } });
});

afterEach(() => {
  win.emit('closed');
  jest.useRealTimers();
  Object.defineProperty(process, 'platform', platformProperty);
});

test.each([
  ['resume', 'unlock-screen'],
  ['unlock-screen', 'resume'],
])('a due Pomodoro waits through %s until %s', (first, second) => {
  const reminders = createReminders(win, { get: () => ({}) }, jest.fn());
  reminders.startPomodoro();
  win.webContents.send.mockClear();

  powerMonitor.emit('lock-screen');
  powerMonitor.emit('suspend');
  jest.setSystemTime(DURATIONS.focus);
  powerMonitor.emit(first);
  jest.advanceTimersByTime(1000);
  expect(win.webContents.send).not.toHaveBeenCalled();

  powerMonitor.emit(second);
  expect(win.webContents.send).toHaveBeenLastCalledWith('cat:reminder', ['focus-done']);
  expect(reminders.getState().pomodoro.deadline).toBe(Date.now() + DURATIONS.break);
});

test('a lock between reminder ticks resets continuous standing activity', () => {
  createReminders(win, { get: () => ({ stand: true }) }, jest.fn());
  jest.advanceTimersByTime(1000);

  jest.setSystemTime(DURATIONS.stand);
  powerMonitor.emit('lock-screen');
  powerMonitor.emit('unlock-screen');
  jest.advanceTimersByTime(1000);
  expect(win.webContents.send).not.toHaveBeenCalled();

  jest.setSystemTime(DURATIONS.stand * 2 - 1000);
  jest.advanceTimersByTime(1000);
  expect(win.webContents.send).toHaveBeenCalledWith('cat:reminder', ['stand']);
});

test('Windows perches on focused settings, clears its desktop target, and stays asleep on unlock', () => {
  Object.defineProperty(process, 'platform', { value: 'win32' });
  win.getContentBounds = () => ({ x: 0, y: 0, width: 1200, height: 800 });
  const frontWindow = jest.fn(() => ({ id: 'app', x: 10, y: 30, width: 900, height: 650 }));
  createWindowsAdapter.mockReturnValue({ frontWindow });
  const store = { get: (key, fallback) => key === 'desktopFeatures' ? { perch: true } : fallback };
  const getSettingsPerch = jest.fn(() => null);
  const desktop = createDesktopFeatures(win, store, jest.fn(), getSettingsPerch);
  desktop.start();
  expect(desktop.getSnapshot().surface.id).toBe('app');
  jest.advanceTimersByTime(10000);
  expect(desktop.getSnapshot().sleepMode).toBe('idle');

  getSettingsPerch.mockReturnValue({ id: 'settings-19', x: 500, y: 90, width: 590, height: 690 });
  jest.advanceTimersByTime(200);
  expect(desktop.getSnapshot()).toMatchObject({
    surface: { id: 'settings-19', left: 500, right: 1090, top: 90 }, sleepMode: null,
  });

  powerMonitor.emit('lock-screen');
  expect(desktop.getSnapshot()).toMatchObject({ surface: null, sleepMode: 'locked' });
  powerMonitor.emit('unlock-screen');
  expect(desktop.getSnapshot()).toMatchObject({ surface: { id: 'settings-19' }, sleepMode: 'idle' });

  frontWindow.mockReturnValue(null);
  getSettingsPerch.mockReturnValue(null);
  jest.advanceTimersByTime(200);
  expect(desktop.getSnapshot().surface).toBeNull();
});

test('with input monitoring enabled, quiet sleep follows key activity and survives a mouse unlock', () => {
  Object.defineProperty(process, 'platform', { value: 'darwin' });
  let lastKeyAt = 0;
  const stop = jest.fn();
  createMacAdapter.mockReturnValue({
    startInput: () => jest.fn(),
    startKeyboardIdle: () => ({ secondsSinceKey: () => (performance.now() - lastKeyAt) / 1000, stop }),
  });
  const store = { get: (key, fallback) => key === 'desktopFeatures' ? { rhythm: true } : fallback, set: jest.fn() };
  const desktop = createDesktopFeatures(win, store, jest.fn());
  expect(desktop.getState().idleSleep).toBe(true);
  desktop.start();
  jest.advanceTimersByTime(9750);
  expect(desktop.getSnapshot().sleepMode).toBeNull();

  // Generic system idle time stays at zero, as it would during mouse activity.
  jest.advanceTimersByTime(250);
  expect(win.webContents.send).toHaveBeenLastCalledWith('cat:idle-sleep', 'idle');
  lastKeyAt = performance.now();
  jest.advanceTimersByTime(250);
  expect(win.webContents.send).toHaveBeenLastCalledWith('cat:idle-sleep', null);

  powerMonitor.emit('lock-screen');
  expect(desktop.getSnapshot().sleepMode).toBe('locked');
  desktop.noteInteraction();
  expect(desktop.getSnapshot().sleepMode).toBe('locked');
  jest.advanceTimersByTime(500);
  powerMonitor.emit('unlock-screen');
  expect(desktop.getSnapshot().sleepMode).toBe('idle');
  lastKeyAt = performance.now();
  jest.advanceTimersByTime(250);
  expect(desktop.getSnapshot().sleepMode).toBeNull();

  jest.advanceTimersByTime(10000);
  expect(desktop.getSnapshot().sleepMode).toBe('idle');
  desktop.noteInteraction();
  jest.advanceTimersByTime(9750);
  expect(desktop.getSnapshot().sleepMode).toBeNull();
  jest.advanceTimersByTime(250);
  expect(desktop.getSnapshot().sleepMode).toBe('idle');

  powerMonitor.emit('lock-screen');
  desktop.setEnabled('idleSleep', false);
  expect(store.set).toHaveBeenCalledWith('desktopFeatures', expect.objectContaining({ idleSleep: false }));
  expect(stop).toHaveBeenCalledTimes(1);
  expect(win.webContents.send).toHaveBeenLastCalledWith('cat:idle-sleep', null);
  powerMonitor.emit('unlock-screen');
  jest.advanceTimersByTime(10000);
  expect(desktop.getSnapshot().sleepMode).toBeNull();
});

test('typing only affects quiet sleep while input monitoring is enabled and authorized', () => {
  Object.defineProperty(process, 'platform', { value: 'darwin' });
  let authorized = false;
  let lastKeyAt = 0;
  const stop = jest.fn();
  const startKeyboardIdle = jest.fn(() => ({
    secondsSinceKey: () => authorized ? (performance.now() - lastKeyAt) / 1000 : Infinity,
    stop,
  }));
  const startInput = jest.fn(() => {
    if (!authorized) throw Object.assign(new Error('Denied'), { code: 'INPUT_MONITORING_REQUIRED' });
    return jest.fn();
  });
  createMacAdapter.mockReturnValue({ startInput, startKeyboardIdle });
  const store = { get: (_key, fallback) => fallback, set: jest.fn() };
  const desktop = createDesktopFeatures(win, store, jest.fn());
  desktop.start();
  jest.advanceTimersByTime(10000);
  expect(startInput).not.toHaveBeenCalled();
  expect(startKeyboardIdle).not.toHaveBeenCalled();
  expect(desktop.getSnapshot().sleepMode).toBe('idle');

  expect(desktop.setEnabled('rhythm', true)).toBe('inputMonitoring');
  lastKeyAt = performance.now();
  jest.advanceTimersByTime(250);
  expect(startKeyboardIdle).not.toHaveBeenCalled();
  expect(desktop.getSnapshot().sleepMode).toBe('idle');

  authorized = true;
  desktop.setEnabled('rhythm', true);
  lastKeyAt = performance.now();
  jest.advanceTimersByTime(250);
  expect(startKeyboardIdle).toHaveBeenCalledTimes(1);
  expect(desktop.getSnapshot().sleepMode).toBeNull();

  authorized = false;
  lastKeyAt = performance.now();
  jest.advanceTimersByTime(250);
  expect(desktop.getSnapshot().sleepMode).toBe('idle');

  desktop.setEnabled('rhythm', false);
  authorized = true;
  lastKeyAt = performance.now();
  jest.advanceTimersByTime(250);
  expect(stop).toHaveBeenCalledTimes(1);
  expect(desktop.getSnapshot().sleepMode).toBe('idle');
  desktop.noteInteraction();
  expect(desktop.getSnapshot().sleepMode).toBeNull();
});
