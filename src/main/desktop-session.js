const { powerMonitor } = require('electron');
const { DESK_IDLE_SECONDS } = require('./reminder-timers');

function watchDesktopSession(win, { pause, resume }) {
  let suspended = false;
  let locked = false;
  const isAvailable = () => !suspended && !locked
    && powerMonitor.getSystemIdleState(DESK_IDLE_SECONDS) !== 'locked';

  function resumeWhenAvailable() {
    if (isAvailable()) resume();
  }

  const listeners = {
    suspend: () => {
      suspended = true;
      pause();
    },
    resume: () => {
      suspended = false;
      resumeWhenAvailable();
    },
    'lock-screen': () => {
      locked = true;
      pause();
    },
    'unlock-screen': () => {
      locked = false;
      resumeWhenAvailable();
    },
  };

  for (const [event, listener] of Object.entries(listeners)) powerMonitor.on(event, listener);
  win.once('closed', () => {
    for (const [event, listener] of Object.entries(listeners)) powerMonitor.removeListener(event, listener);
  });
  return isAvailable;
}

module.exports = { watchDesktopSession };
