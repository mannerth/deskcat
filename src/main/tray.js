const { Tray, Menu, app } = require('electron');
const path = require('node:path');
const { DURATIONS } = require('./reminder-timers');
const { formatPomodoro } = require('../pomodoro-label');

function createCatMenus(win, { getState, setState, appearance, reminders, desktop, openSettings }, strings) {
  const { tray: labels, reminders: reminderLabels } = strings;
  const isMac = process.platform === 'darwin';
  const hasNativePopup = isMac || process.platform === 'win32';
  const icon = isMac ? 'tray-iconTemplate.png' : 'tray-icon.png';
  const tray = new Tray(path.join(__dirname, '../../assets', icon));
  let lastTrayMenu;

  const action = (type) => () => win.webContents.send('cat:action', type);

  function catItems() {
    return [
      { label: labels.feed, click: action('feed') },
      { label: labels.play, click: action('play') },
      { label: labels.sleep, click: action('sleep') },
      { label: labels.status, click: action('status') },
    ];
  }

  function pomodoroItem(timer) {
    if (!timer) {
      return {
        label: `${reminderLabels.pomodoro} · ${reminderLabels.startFocus(DURATIONS.focus / 60_000)}`,
        click: () => {
          reminders.startPomodoro();
          action('status')();
        },
      };
    }
    const paused = timer.deadline === null;
    return {
      label: `${reminderLabels.pomodoro} · ${formatPomodoro(timer, Date.now(), strings.status)}`,
      submenu: [
        { label: reminderLabels.viewTimer, click: action('status') },
        { label: paused ? reminderLabels.resume : reminderLabels.pause, click: () => reminders.setPomodoroPaused(!paused) },
        { label: reminderLabels.cancelTimer, click: reminders.cancelPomodoro },
      ],
    };
  }

  function desktopMenu() {
    const enabled = desktop.getState();
    return {
      label: labels.desktopFeatures,
      submenu: ['rhythm', 'perch', 'idleSleep'].map((key) => ({
        label: strings.desktop[key],
        type: 'checkbox',
        checked: enabled[key],
        click: ({ checked }) => {
          const error = desktop.setEnabled(key, checked);
          if (error) win.webContents.send('cat:desktop-notice', error);
        },
      })),
    };
  }

  function buildTrayMenu() {
    const { muted, statusPinned, autostart } = getState();
    const { pomodoro } = reminders.getState();
    const loginItem = !isMac || app.isPackaged ? [{
      label: labels.startAtLogin,
      type: 'checkbox',
      checked: autostart,
      click: ({ checked }) => setState({ autostart: checked }),
    }] : [];
    return Menu.buildFromTemplate([
      ...catItems(),
      { label: labels.pinStatus, type: 'checkbox', checked: statusPinned,
        click: ({ checked }) => setState({ statusPinned: checked }) },
      { type: 'separator' },
      pomodoroItem(pomodoro),
      desktopMenu(),
      { type: 'separator' },
      { label: muted ? labels.unmute : labels.mute, click: () => setState({ muted: !getState().muted }) },
      ...loginItem,
      { label: strings.settings.open, click: openSettings },
      { type: 'separator' },
      { label: labels.quit, click: () => app.quit() },
    ]);
  }

  function showTrayMenu() {
    // macOS opens the native menu asynchronously, so keep the menu alive.
    const menu = buildTrayMenu();
    lastTrayMenu = menu;
    menu.once('menu-will-close', () => {
      if (lastTrayMenu === menu) lastTrayMenu = null;
    });
    tray.popUpContextMenu(menu);
  }

  function refresh() {
    const { name } = appearance.getState();
    tray.setToolTip(name ? `${name} · ${labels.tooltip}` : labels.tooltip);
    if (!hasNativePopup) tray.setContextMenu(buildTrayMenu());
  }

  if (hasNativePopup) {
    tray.on('click', showTrayMenu);
    tray.on('right-click', showTrayMenu);
  }
  refresh();

  return {
    tray,
    refresh,
    openContextMenu: () => Menu.buildFromTemplate([
      ...catItems(),
      { type: 'separator' },
      { label: strings.settings.open, click: openSettings },
    ]).popup({ window: win }),
  };
}

module.exports = { createCatMenus };
