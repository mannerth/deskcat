const { BrowserWindow, screen } = require('electron');
const path = require('path');

function createOverlay(locale, getDisplayId, onDisplayChange) {
  const isMac = process.platform === 'darwin';
  function currentDisplay() {
    const preferredId = getDisplayId();
    return screen.getAllDisplays().find(({ id }) => id === preferredId) ?? screen.getPrimaryDisplay();
  }
  const { workArea } = currentDisplay();
  const win = new BrowserWindow({
    x: workArea.x, y: workArea.y, width: workArea.width, height: workArea.height,
    show: !isMac,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: false,
    hasShadow: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      autoplayPolicy: 'no-user-gesture-required', // let mood/ambient sounds play without a click
    },
  });
  if (isMac) {
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
    win.once('ready-to-show', () => win.showInactive());
  } else {
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setVisibleOnAllWorkspaces(true);
  }

  function fitWorkArea() {
    const { workArea: area } = currentDisplay();
    const previous = win.getBounds();
    if (area.x !== previous.x || area.y !== previous.y || area.width !== previous.width || area.height !== previous.height) {
      win.setBounds(area);
    }
  }

  function displaysChanged() {
    fitWorkArea();
    onDisplayChange();
  }

  const displayEvents = ['display-metrics-changed', 'display-added', 'display-removed'];
  for (const event of displayEvents) screen.on(event, displaysChanged);
  win.once('closed', () => {
    for (const event of displayEvents) screen.removeListener(event, displaysChanged);
  });
  win.loadFile(path.join(__dirname, '../renderer/index.html'), { query: { locale } });
  return { win, fitWorkArea };
}

module.exports = { createOverlay };
