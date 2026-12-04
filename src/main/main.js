const { app, ipcMain } = require('electron');
const Store = require('electron-store');
const { createOverlay } = require('./overlay-window');
const { wirePassthrough } = require('./passthrough');
const { createCatMenus } = require('./tray');
const { createChase } = require('./chase');
const { createMoodStore } = require('./mood-store');
const { createAppearance } = require('./appearance');
const { createNameDialog } = require('./name-dialog');
const { createReminders } = require('./reminders');
const { createDesktopFeatures } = require('./desktop-features');
const { applyAutostart, getAutostart } = require('./autostart');
const { selectLocale, getStrings } = require('../i18n');

const isMac = process.platform === 'darwin';

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  const store = new Store({ defaults: { muted: false, autostart: true } });
  const getState = () => ({ muted: store.get('muted'), autostart: getAutostart(store.get('autostart')) });
  const setState = (patch) => {
    for (const [k, v] of Object.entries(patch)) store.set(k, v);
    if ('autostart' in patch) applyAutostart(patch.autostart);
  };

  const moodStore = createMoodStore(store);
  let win = null;
  let chase = null;
  let appearance = null;
  let reminders = null;
  let desktop = null;
  let menus = null;

  const fromCat = (event) => win && !win.isDestroyed() && event.sender === win.webContents;
  ipcMain.handle('cat:load-state', (event) => {
    if (!fromCat(event)) return null;
    return {
      mood: moodStore.read(),
      muted: getState().muted,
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

  app.whenReady().then(() => {
    const strings = getStrings(selectLocale(app.getPreferredSystemLanguages()));
    if (isMac) app.setActivationPolicy('accessory');
    else applyAutostart(store.get('autostart'));
    win = createOverlay(strings.locale);
    wirePassthrough(win);
    chase = createChase(win);
    const refreshMenus = () => menus?.refresh();
    appearance = createAppearance(win, store, refreshMenus, strings.appearance);
    reminders = createReminders(win, store, refreshMenus);
    desktop = createDesktopFeatures(win, store, refreshMenus);
    const openNameDialog = createNameDialog(win, appearance, strings);
    menus = createCatMenus(win, { getState, setState, chase, appearance, openNameDialog, reminders, desktop }, strings);
    win.webContents.once('did-finish-load', desktop.start);
  });
  app.on('before-quit', moodStore.flush);
  app.on('second-instance', () => {
    if (!win || win.isDestroyed()) return;
    if (isMac) win.showInactive();
    else win.show();
  });
  app.on('window-all-closed', () => app.quit());
}
