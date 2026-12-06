function formatPomodoro(timer, now, labels) {
  if (!timer) return '';
  const { phase, deadline, remainingMs } = timer;
  const seconds = Math.max(0, Math.ceil((deadline === null ? remainingMs : deadline - now) / 1000));
  const minutes = Math.floor(seconds / 60);
  const remainder = String(seconds % 60).padStart(2, '0');
  const name = labels.timerPhases[phase];
  return name + (deadline === null ? labels.timerPaused : '') + ' · ' + minutes + ':' + remainder;
}

if (typeof module !== 'undefined') module.exports = { formatPomodoro };
