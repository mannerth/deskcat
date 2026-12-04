const MINUTE = 60_000;
const DESK_IDLE_SECONDS = 5 * 60;
const DURATIONS = Object.freeze({ focus: 25 * MINUTE, break: 5 * MINUTE, stand: 50 * MINUTE, water: 60 * MINUTE });

class ReminderTimers {
  constructor(settings = {}, now = Date.now(), durations = DURATIONS) {
    this.durations = durations;
    this.enabled = { stand: settings.stand === true, water: settings.water === true };
    this.activeSince = null;
    this.waterDue = now + durations.water;
    this.pomodoro = null;
  }

  startPomodoro(now = Date.now()) {
    this.pomodoro = { phase: 'focus', deadline: now + this.durations.focus };
  }

  togglePause(now = Date.now()) {
    if (!this.pomodoro) return;
    const { phase, deadline, remainingMs } = this.pomodoro;
    this.pomodoro = deadline === null
      ? { phase, deadline: now + remainingMs }
      : { phase, deadline: null, remainingMs: Math.max(0, deadline - now) };
  }

  cancelPomodoro() { this.pomodoro = null; }

  setEnabled(kind, enabled, now = Date.now()) {
    this.enabled[kind] = enabled;
    if (kind === 'stand') this.resetActivity();
    if (kind === 'water') this.waterDue = now + this.durations.water;
  }

  resetActivity() { this.activeSince = null; }

  tick(now, { idleSeconds, available }) {
    const atDesk = available && idleSeconds < DESK_IDLE_SECONDS;
    if (!atDesk) this.resetActivity();
    if (!available) return [];

    const due = [];
    const timer = this.pomodoro;
    if (timer && timer.deadline !== null && now >= timer.deadline) {
      if (timer.phase === 'focus') {
        this.pomodoro = { phase: 'break', deadline: now + this.durations.break };
        due.push('focus-done');
      } else {
        this.cancelPomodoro();
        due.push('break-done');
      }
    }

    if (atDesk && this.enabled.stand) {
      this.activeSince ??= now;
      if (now - this.activeSince >= this.durations.stand) {
        this.activeSince = now;
        due.push('stand');
      }
    }
    if (atDesk && this.enabled.water && now >= this.waterDue) {
      this.waterDue = now + this.durations.water;
      due.push('water');
    }
    return due;
  }
}

module.exports = { ReminderTimers, DURATIONS, DESK_IDLE_SECONDS };
