const { ReminderTimers, DESK_IDLE_SECONDS } = require('../src/main/reminder-timers');

const durations = { focus: 1000, break: 250, stand: 1200, water: 1500 };
const active = { idleSeconds: 0, available: true };

test('runs one focus session and one break, delivering each reminder once', () => {
  const timers = new ReminderTimers({}, 0, durations);
  timers.startPomodoro(0);
  expect(timers.tick(999, active)).toEqual([]);
  expect(timers.tick(1000, active)).toEqual(['focus-done']);
  expect(timers.pomodoro).toEqual({ phase: 'break', deadline: 1250 });
  expect(timers.tick(1000, active)).toEqual([]);
  expect(timers.tick(1250, active)).toEqual(['break-done']);
  expect(timers.pomodoro).toBeNull();
  expect(timers.tick(1500, active)).toEqual([]);
});

test('pausing preserves the remaining time and canceling clears a timer', () => {
  const timers = new ReminderTimers({}, 0, durations);
  timers.startPomodoro(0);
  timers.togglePause(400);
  expect(timers.pomodoro).toEqual({ phase: 'focus', deadline: null, remainingMs: 600 });
  expect(timers.tick(2000, active)).toEqual([]);
  timers.togglePause(2000);
  expect(timers.pomodoro.deadline).toBe(2600);
  expect(timers.tick(2599, active)).toEqual([]);
  timers.cancelPomodoro();
  expect(timers.tick(2600, active)).toEqual([]);
});

test('a locked desktop defers a due reminder and the break starts when it appears', () => {
  const timers = new ReminderTimers({}, 0, durations);
  timers.startPomodoro(0);
  expect(timers.tick(5000, { idleSeconds: 0, available: false })).toEqual([]);
  expect(timers.tick(7000, active)).toEqual(['focus-done']);
  expect(timers.pomodoro.deadline).toBe(7250);
});

test('an idle break resets the standing interval and defers a single water reminder', () => {
  const timers = new ReminderTimers({ stand: true, water: true }, 0, durations);
  expect(timers.tick(0, active)).toEqual([]);
  expect(timers.tick(1000, active)).toEqual([]);

  const away = { idleSeconds: DESK_IDLE_SECONDS, available: true };
  expect(timers.tick(9000, away)).toEqual([]);
  expect(timers.tick(10_000, active)).toEqual(['water']);
  expect(timers.tick(10_001, active)).toEqual([]);
  expect(timers.tick(11_200, active)).toEqual(['stand']);
});

test('reports simultaneous health reminders together and tracks independent settings', () => {
  const timers = new ReminderTimers({}, 0, durations);
  timers.setEnabled('stand', true, 300);
  timers.setEnabled('water', true, 0);
  expect(timers.tick(300, active)).toEqual([]);
  expect(timers.tick(1500, active)).toEqual(['stand', 'water']);
  timers.setEnabled('water', false, 1501);
  expect(timers.tick(3000, active)).toEqual(['stand']);
});
