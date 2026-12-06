const { app, ipcMain } = require('electron');
const Store = require('electron-store');
const { createOverlay } = require('./overlay-window');
const { wirePassthrough } = require('./passthrough');
const { createCatMenus } = require('./tray');
const { createChase } = require('./chase');
const { createMoodStore } = require('./mood-store');
const { createAppearance } = require('./appearance');
const { createSettingsWindow } = require('./settings-window');
const { createReminders } = require('./reminders');
const { createDesktopFeatures } = require('./desktop-features');
const { applyAutostart, getAutostart } = require('./autostart');
const { selectLocale, getStrings } = require('../i18n');

const isMac = process.platform === 'darwin';

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  const store = new Store({ defaults: { muted: false, autostart: true, statusPinned: false, volume: 70, displayId: null } });
  const savedVolume = store.get('volume');
  let volume = Number.isInteger(savedVolume) && savedVolume >= 0 && savedVolume <= 100 ? savedVolume : 70;
  let volumeTimer = null;
  const getState = () => ({
    muted: store.get('muted'),
    autostart: getAutostart(store.get('autostart')),
    statusPinned: store.get('statusPinned') === true,
    volume,
    displayId: store.get('displayId'),
  });

  const moodStore = createMoodStore(store);
  let win = null;
  let chase = null;
  let appearance = null;
  let reminders = null;
  let desktop = null;
  let menus = null;
  let overlay = null;
  let settingsWindow = null;

  function refreshSettings() {
    menus?.refresh();
    settingsWindow?.refresh();
  }

  function saveVolume() {
    if (volumeTimer === null) return;
    clearTimeout(volumeTimer);
    volumeTimer = null;
    try {
      store.set('volume', volume);
    } catch (error) {
      console.error('Could not save the DeskCat volume', error);
      settingsWindow?.showError('volume');
    }
  }

  function setVolume(next) {
    if (next === volume) return;
    volume = next;
    clearTimeout(volumeTimer);
    volumeTimer = setTimeout(saveVolume, 200);
    win.webContents.send('cat:volume', volume);
  }

  function setState(patch) {
    for (const [key, value] of Object.entries(patch)) store.set(key, value);
    if ('muted' in patch) win.webContents.send('cat:mute', patch.muted);
    if ('statusPinned' in patch) win.webContents.send('cat:status-pinned', patch.statusPinned);
    if ('autostart' in patch) applyAutostart(patch.autostart);
    if ('displayId' in patch) overlay.fitWorkArea();
    refreshSettings();
  }

  const fromCat = (event) => win && !win.isDestroyed() && event.sender === win.webContents;
  ipcMain.handle('cat:load-state', (event) => {
    if (!fromCat(event)) return null;
    const { muted, statusPinned, volume } = getState();
    return {
      mood: moodStore.read(),
      muted,
      statusPinned,
      volume,
      chase: chase.getState(),
      appearance: appearance.getState(),
      pomodoro: reminders.getState().pomodoro,
      desktop: desktop.getSnapshot(),
    };
  });
  ipcMain.on('cat:save-mood', (event, mood) => {
    if (fromCat(event)) moodStore.update(mood);
  });
  ipcMain.on('cat:context-menu', (event) => {
    if (fromCat(event)) menus.openContextMenu();
  });
  ipcMain.on('cat:interaction', (event) => {
    if (fromCat(event)) desktop.noteInteraction();
  });

  app.whenReady().then(() => {
    const strings = getStrings(selectLocale(app.getPreferredSystemLanguages()));
    if (isMac) app.setActivationPolicy('accessory');
    else applyAutostart(store.get('autostart'));
    overlay = createOverlay(strings.locale, () => store.get('displayId'), () => settingsWindow?.refresh());
    win = overlay.win;
    wirePassthrough(win);
    chase = createChase(win, refreshSettings);
    appearance = createAppearance(win, store, refreshSettings, strings.appearance);
    reminders = createReminders(win, store, refreshSettings);
    desktop = createDesktopFeatures(win, store, refreshSettings, () => settingsWindow?.getPerchTarget());
    settingsWindow = createSettingsWindow(win, { getState, setState, setVolume, appearance, chase, reminders, desktop }, strings);
    menus = createCatMenus(win, {
      getState, setState, appearance, reminders, desktop, openSettings: settingsWindow.open,
    }, strings);
    win.webContents.once('did-finish-load', desktop.start);
  });
  app.on('before-quit', moodStore.flush);
  app.on('before-quit', saveVolume);
  app.on('second-instance', () => {
    if (!win || win.isDestroyed()) return;
    if (isMac) win.showInactive();
    else win.show();
  });
  app.on('window-all-closed', () => app.quit());
}
