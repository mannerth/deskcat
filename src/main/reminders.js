const { powerMonitor } = require('electron');
const { ReminderTimers } = require('./reminder-timers');
const { watchDesktopSession } = require('./desktop-session');

function createReminders(win, store, onChange) {
  const timers = new ReminderTimers(store.get('reminders', {}) ?? {});

  function publishPomodoro() {
    win.webContents.send('cat:pomodoro', timers.pomodoro);
    onChange();
  }

  function checkReminders() {
    const previous = timers.pomodoro;
    if (!previous && !timers.enabled.stand && !timers.enabled.water) return;
    const available = isAvailable();
    const idleSeconds = available ? powerMonitor.getSystemIdleTime() : 0;
    const due = timers.tick(Date.now(), { idleSeconds, available });
    if (timers.pomodoro !== previous) publishPomodoro();
    if (due.length) win.webContents.send('cat:reminder', due);
  }

  const isAvailable = watchDesktopSession(win, {
    pause: () => timers.resetActivity(),
    resume: checkReminders,
  });
  const interval = setInterval(checkReminders, 1000);
  win.once('closed', () => clearInterval(interval));

  return {
    getState: () => ({ ...timers.enabled, pomodoro: timers.pomodoro }),
    startPomodoro() {
      if (timers.pomodoro) return;
      timers.startPomodoro();
      publishPomodoro();
    },
    setPomodoroPaused(paused) {
      if (!timers.pomodoro || (timers.pomodoro.deadline === null) === paused) return;
      timers.togglePause();
      publishPomodoro();
    },
    cancelPomodoro() {
      if (!timers.pomodoro) return;
      timers.cancelPomodoro();
      publishPomodoro();
    },
    setEnabled(kind, enabled) {
      if (!Object.hasOwn(timers.enabled, kind) || timers.enabled[kind] === enabled) return;
      store.set('reminders', { ...timers.enabled, [kind]: enabled });
      timers.setEnabled(kind, enabled);
      onChange();
    },
  };
}

module.exports = { createReminders };
