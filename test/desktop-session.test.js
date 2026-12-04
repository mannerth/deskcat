jest.mock('electron', () => {
  const { EventEmitter } = require('node:events');
  return {
    powerMonitor: Object.assign(new EventEmitter(), {
      getSystemIdleState: () => 'active',
      getSystemIdleTime: () => 0,
    }),
  };
});

const { EventEmitter } = require('node:events');
const { powerMonitor } = require('electron');
const { createReminders } = require('../src/main/reminders');
const { DURATIONS } = require('../src/main/reminder-timers');

let win;

beforeEach(() => {
  jest.useFakeTimers({ now: 0 });
  win = Object.assign(new EventEmitter(), { webContents: { send: jest.fn() } });
});

afterEach(() => {
  win.emit('closed');
  jest.useRealTimers();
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
