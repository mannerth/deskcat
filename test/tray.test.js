jest.mock('electron', () => {
  const { EventEmitter } = require('node:events');
  return {
    Tray: class extends EventEmitter {
      setToolTip() {}
      popUpContextMenu(menu) { this.menu = menu; }
    },
    Menu: { buildFromTemplate: (items) => Object.assign(new EventEmitter(), { items }) },
    app: { isPackaged: true, quit: jest.fn() },
  };
});

const { createCatMenus } = require('../src/main/tray');
const { app } = require('electron');
const { getStrings } = require('../src/i18n');
const { DURATIONS } = require('../src/main/reminder-timers');

const platform = Object.getOwnPropertyDescriptor(process, 'platform');

afterEach(() => {
  jest.useRealTimers();
  Object.defineProperty(process, 'platform', platform);
  app.isPackaged = true;
});

test.each([['darwin', 'click'], ['win32', 'right-click']])('the %s tray shows the latest countdown when opened', (os, event) => {
  Object.defineProperty(process, 'platform', { value: os });
  jest.useFakeTimers({ now: 0 });
  const send = jest.fn();
  let pomodoro = null;
  const reminders = {
    getState: () => ({ pomodoro }),
    startPomodoro: () => { pomodoro = { phase: 'focus', deadline: DURATIONS.focus }; },
    setPomodoroPaused: jest.fn(),
    cancelPomodoro: jest.fn(),
  };
  const { tray } = createCatMenus({ webContents: { send } }, {
    getState: () => ({ muted: false }),
    setState: jest.fn(),
    appearance: { getState: () => ({ name: '' }) },
    reminders,
    desktop: { getState: () => ({}) },
    openSettings: jest.fn(),
  }, getStrings('en'));

  tray.emit(event);
  tray.menu.items.find(({ label }) => label === 'Pomodoro · Start 25-minute focus').click();
  expect(send).toHaveBeenCalledWith('cat:action', 'status');
  tray.menu.emit('menu-will-close');

  jest.advanceTimersByTime(65000);
  tray.emit(event);
  const active = tray.menu.items.find(({ label }) => label === 'Pomodoro · Focus · 23:55');
  active.submenu.find(({ label }) => label === 'Pause').click();
  expect(reminders.setPomodoroPaused).toHaveBeenCalledWith(true);
});

test('macOS menu bar switches reflect saved settings and report a denied input permission', () => {
  Object.defineProperty(process, 'platform', { value: 'darwin' });
  const state = { muted: false, statusPinned: false, autostart: true };
  const desktopState = { rhythm: false, perch: true, idleSleep: true };
  const send = jest.fn();
  const setState = jest.fn((patch) => Object.assign(state, patch));
  const setEnabled = jest.fn((key, enabled) => {
    if (key === 'rhythm') return 'inputMonitoring';
    desktopState[key] = enabled;
  });
  const { tray } = createCatMenus({ webContents: { send } }, {
    getState: () => state,
    setState,
    appearance: { getState: () => ({ name: '' }) },
    reminders: { getState: () => ({ pomodoro: null }) },
    desktop: { getState: () => desktopState, setEnabled },
    openSettings: jest.fn(),
  }, getStrings('en'));

  const menuItem = (name) => tray.menu.items.find(({ label }) => label === name);
  tray.emit('click');
  const desktopItems = menuItem('Desktop features').submenu;
  expect(desktopItems.map(({ label, checked }) => [label, checked])).toEqual([
    ['Input rhythm', false], ['Perch on active window', true], ['Sleep quietly when inactive', true],
  ]);
  desktopItems[0].click({ checked: true });
  expect(send).toHaveBeenCalledWith('cat:desktop-notice', 'inputMonitoring');
  desktopItems[1].click({ checked: false });
  expect(setEnabled).toHaveBeenCalledWith('perch', false);
  menuItem('Keep status visible').click({ checked: true });
  menuItem('Start at login').click({ checked: false });

  tray.emit('click');
  expect(menuItem('Keep status visible').checked).toBe(true);
  expect(menuItem('Start at login').checked).toBe(false);
  expect(menuItem('Desktop features').submenu.map(({ checked }) => checked)).toEqual([false, false, true]);

  app.isPackaged = false;
  tray.emit('click');
  expect(menuItem('Start at login')).toBeUndefined();
});
