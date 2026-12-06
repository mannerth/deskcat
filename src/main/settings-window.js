const { app, BrowserWindow, ipcMain, screen } = require('electron');
const path = require('node:path');
const { CAT_SIZES, MAX_CAT_NAME_LENGTH } = require('./appearance');
const { DURATIONS } = require('./reminder-timers');

function createSettingsWindow(parent, { getState, setState, setVolume, appearance, chase, reminders, desktop }, strings) {
  const isMac = process.platform === 'darwin';
  const canAutostart = !isMac || app.isPackaged;
  const applyFailed = strings.settings.applyFailed;
  let panel = null;
  let ready = false;

  function snapshot() {
    const { volume, muted, statusPinned, autostart, displayId } = getState();
    const { name, size, skin } = appearance.getState();
    const { stand, water, pomodoro } = reminders.getState();
    const primaryId = screen.getPrimaryDisplay().id;
    const { unnamedDisplay, ...labels } = strings.settings;
    return {
      locale: strings.locale,
      labels: { ...labels, ...strings.desktop, reminders: strings.reminders.title,
        size: strings.appearance.size, skin: strings.appearance.coat, importSkin: strings.appearance.importSheet,
        chaseMode: strings.tray.chase, statusPinned: strings.tray.pinStatus, autostart: strings.tray.startAtLogin,
        pomodoro: strings.reminders.pomodoro, startFocus: strings.reminders.startFocus(DURATIONS.focus / 60_000),
        viewTimer: strings.reminders.viewTimer, pause: strings.reminders.pause, resume: strings.reminders.resume,
        cancelTimer: strings.reminders.cancelTimer, timerPhases: strings.status.timerPhases, timerPaused: strings.status.timerPaused,
        stand: strings.reminders.standAfter(DURATIONS.stand / 60_000), water: strings.reminders.waterEvery(DURATIONS.water / 60_000) },
      values: { volume, muted, statusPinned, autostart: canAutostart ? autostart : null, displayId,
        name, size, skin, chaseMode: chase.getState().mode, ...desktop.getState(), stand, water, pomodoro },
      options: {
        size: CAT_SIZES.map((value) => ({ value, label: strings.appearance.sizeLabel(value) })),
        skin: appearance.getSkins().map(({ id, label }) => ({ value: id, label })),
        chaseMode: Object.entries(strings.tray.chaseModes).map(([value, label]) => ({ value, label })),
        displayId: [{ value: '', label: labels.followPrimary }, ...screen.getAllDisplays().map((display, index) => {
          const label = display.label || unnamedDisplay(index + 1);
          const resolution = `${display.size.width} × ${display.size.height}`;
          const primary = display.id === primaryId ? ` · ${labels.primary}` : '';
          return { value: display.id, label: `${label} · ${resolution}${primary}` };
        })],
      },
      maxNameLength: MAX_CAT_NAME_LENGTH,
    };
  }

  function refresh() {
    if (ready && panel && !panel.isDestroyed()) panel.webContents.send('settings:state', snapshot());
  }

  function showError(key, message = applyFailed) {
    if (ready && panel && !panel.isDestroyed()) panel.webContents.send('settings:error', key, message);
  }

  const fromPanel = (event) => panel && !panel.isDestroyed() && !parent.isDestroyed() && event.sender === panel.webContents;

  function saveName(event, name) {
    if (!fromPanel(event) || !appearance.setName(name)) throw new Error(applyFailed);
    return appearance.getState().name;
  }

  function update(event, key, value) {
    if (!fromPanel(event)) return;
    try {
      if (key === 'volume' && Number.isInteger(value) && value >= 0 && value <= 100) {
        setVolume(value);
      } else if (['muted', 'statusPinned', 'autostart'].includes(key) && typeof value === 'boolean') {
        if (key !== 'autostart' || canAutostart) setState({ [key]: value });
      } else if (key === 'displayId' && (value === null || screen.getAllDisplays().some(({ id }) => id === value))) {
        setState({ displayId: value });
      } else if (key === 'size') {
        appearance.setSize(value);
      } else if (key === 'skin') {
        appearance.setSkin(value);
      } else if (key === 'chaseMode' && typeof value === 'string' && Object.hasOwn(strings.tray.chaseModes, value)) {
        chase.setMode(value);
      } else if (typeof value === 'boolean' && Object.hasOwn(desktop.getState(), key)) {
        const error = desktop.setEnabled(key, value);
        if (error) {
          refresh();
          showError(key, strings.desktop[error]);
        }
      } else if ((key === 'stand' || key === 'water') && typeof value === 'boolean') {
        reminders.setEnabled(key, value);
      } else if (key === 'pomodoro' && value === 'start') {
        reminders.startPomodoro();
      } else if (key === 'pomodoro' && (value === 'pause' || value === 'resume')) {
        reminders.setPomodoroPaused(value === 'pause');
      } else if (key === 'pomodoro' && value === 'cancel') {
        reminders.cancelPomodoro();
      } else if (key === 'pomodoro' && value === 'view') {
        parent.webContents.send('cat:action', 'status');
      } else {
        refresh();
      }
    } catch (error) {
      console.error('Could not apply a DeskCat setting', error);
      refresh();
      showError(key);
    }
  }

  function importSkin(event) {
    if (fromPanel(event)) appearance.importSheet(panel);
  }

  ipcMain.on('settings:update', update);
  ipcMain.on('settings:import-skin', importSkin);
  ipcMain.handle('settings:save-name', saveName);
  parent.once('closed', () => {
    ipcMain.removeListener('settings:update', update);
    ipcMain.removeListener('settings:import-skin', importSkin);
    ipcMain.removeHandler('settings:save-name');
    if (panel && !panel.isDestroyed()) panel.close();
  });

  function open() {
    if (panel && !panel.isDestroyed()) {
      if (panel.isMinimized()) panel.restore();
      if (panel.isVisible()) {
        if (isMac) app.focus({ steal: true });
        panel.focus();
      }
      return;
    }

    panel = new BrowserWindow({
      title: strings.settings.title,
      width: 590,
      height: 690,
      minWidth: 360,
      minHeight: 400,
      show: false,
      backgroundColor: '#211c29',
      autoHideMenuBar: true,
      webPreferences: { preload: path.join(__dirname, 'settings-preload.js') },
    });
    panel.removeMenu();
    panel.webContents.on('did-finish-load', () => { ready = true; refresh(); });
    panel.on('focus', refresh);
    panel.once('ready-to-show', () => {
      if (isMac) app.focus({ steal: true });
      panel.show();
    });
    panel.once('closed', () => { panel = null; ready = false; });
    panel.loadFile(path.join(__dirname, '../renderer/settings.html'));
  }

  function getPerchTarget() {
    if (!panel || panel.isDestroyed() || !panel.isVisible() || panel.isMinimized() || !panel.isFocused()) return null;
    return { id: `settings-${panel.id}`, ...panel.getBounds() };
  }

  return { open, refresh, showError, getPerchTarget };
}

module.exports = { createSettingsWindow };
