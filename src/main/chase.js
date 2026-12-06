const { screen } = require('electron');

function createChase(win, onChange) {
  let mode = 'off';
  let timer = null;
  let lastTarget = null;

  function getState() {
    let target = null;
    if (mode !== 'off') {
      const cursor = screen.getCursorScreenPoint();
      const bounds = win.getContentBounds();
      const x = cursor.x - bounds.x;
      const y = cursor.y - bounds.y;
      if (x >= 0 && y >= 0 && x < bounds.width && y < bounds.height) target = { x, y };
    }
    return { mode, target };
  }

  function publish(force = false) {
    const state = getState();
    const { target } = state;
    if (!force && target?.x === lastTarget?.x && target?.y === lastTarget?.y) return;
    lastTarget = target;
    win.webContents.send('cat:chase', state);
  }

  function setMode(nextMode) {
    if (mode === nextMode) return;
    clearInterval(timer);
    mode = nextMode;
    publish(true);
    timer = mode === 'off' ? null : setInterval(publish, 33);
    onChange();
  }

  win.once('closed', () => clearInterval(timer));

  return { getState, setMode };
}

module.exports = { createChase };
