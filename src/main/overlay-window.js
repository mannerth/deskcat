const { BrowserWindow, screen } = require('electron');
const path = require('path');

function createOverlay(locale) {
  const isMac = process.platform === 'darwin';
  const { workArea } = screen.getPrimaryDisplay();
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

    const fitWorkArea = () => win.setBounds(screen.getPrimaryDisplay().workArea);
    const displayEvents = ['display-metrics-changed', 'display-added', 'display-removed'];
    for (const event of displayEvents) screen.on(event, fitWorkArea);
    win.once('closed', () => {
      for (const event of displayEvents) screen.removeListener(event, fitWorkArea);
    });
  } else {
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setVisibleOnAllWorkspaces(true);
  }
  win.loadFile(path.join(__dirname, '../renderer/index.html'), { query: { locale } });
  return win;
}

module.exports = { createOverlay };
