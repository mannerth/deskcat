const { powerMonitor } = require('electron');
const { ReminderTimers, DESK_IDLE_SECONDS } = require('./reminder-timers');

function createReminders(win, store, onChange) {
  const timers = new ReminderTimers(store.get('reminders', {}) ?? {});
  let suspended = false;

  function publishPomodoro() {
    win.webContents.send('cat:pomodoro', timers.pomodoro);
    onChange();
  }

  function checkReminders() {
    const previous = timers.pomodoro;
    if (!previous && !timers.enabled.stand && !timers.enabled.water) return;
    const available = !suspended && powerMonitor.getSystemIdleState(DESK_IDLE_SECONDS) !== 'locked';
    const due = timers.tick(Date.now(), { idleSeconds: powerMonitor.getSystemIdleTime(), available });
    if (timers.pomodoro !== previous) publishPomodoro();
    if (due.length) win.webContents.send('cat:reminder', due);
  }

  const interval = setInterval(checkReminders, 1000);
  function suspend() {
    suspended = true;
    timers.resetActivity();
  }
  function resume() {
    suspended = false;
    checkReminders();
  }

  powerMonitor.on('suspend', suspend);
  powerMonitor.on('resume', resume);
  win.once('closed', () => {
    clearInterval(interval);
    powerMonitor.removeListener('suspend', suspend);
    powerMonitor.removeListener('resume', resume);
  });

  return {
    getState: () => ({ ...timers.enabled, pomodoro: timers.pomodoro }),
    startPomodoro() {
      timers.startPomodoro();
      publishPomodoro();
    },
    togglePause() {
      timers.togglePause();
      publishPomodoro();
    },
    cancelPomodoro() {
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
