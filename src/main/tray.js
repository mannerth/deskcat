const { Tray, Menu, app } = require('electron');
const path = require('path');
const { CAT_SIZES } = require('./appearance');
const { DURATIONS } = require('./reminder-timers');

const DESKTOP_FEATURES = ['perch', 'rhythm', 'system'];

function createCatMenus(win, { getState, setState, chase, appearance, openNameDialog, reminders, desktop }, strings) {
  const { tray: labels, appearance: appearanceLabels, reminders: reminderLabels, desktop: desktopLabels } = strings;
  const isMac = process.platform === 'darwin';
  const icon = isMac ? 'tray-iconTemplate.png' : 'tray-icon.png';
  const tray = new Tray(path.join(__dirname, '../../assets', icon));

  const action = (type) => () => win.webContents.send('cat:action', type);

  function appearanceMenu() {
    const { skin, size } = appearance.getState();
    return {
      label: appearanceLabels.title,
      submenu: [
        {
          label: appearanceLabels.coat,
          submenu: [
            ...appearance.getSkins().map(({ id, label }) => ({
              label: label.replaceAll('&', '&&'),
              type: 'radio',
              checked: id === skin,
              click: () => appearance.setSkin(id),
            })),
            { type: 'separator' },
            { label: appearanceLabels.importSheet, click: appearance.importSheet },
          ],
        },
        {
          label: appearanceLabels.size,
          submenu: CAT_SIZES.map((value) => ({
            label: appearanceLabels.sizeLabel(value),
            type: 'radio',
            checked: value === size,
            click: () => appearance.setSize(value),
          })),
        },
        { label: appearanceLabels.setName, click: openNameDialog },
      ],
    };
  }

  function remindersMenu() {
    const { stand, water, pomodoro } = reminders.getState();
    const pomodoroItems = pomodoro ? [
      { label: reminderLabels.viewTimer, click: action('status') },
      { label: pomodoro.deadline === null ? reminderLabels.resume : reminderLabels.pause, click: reminders.togglePause },
      { label: reminderLabels.cancelTimer, click: reminders.cancelPomodoro },
    ] : [
      { label: reminderLabels.startFocus(DURATIONS.focus / 60_000), click: () => {
        reminders.startPomodoro();
        action('status')();
      } },
    ];
    return {
      label: reminderLabels.title,
      submenu: [
        { label: reminderLabels.pomodoro, submenu: pomodoroItems },
        { type: 'separator' },
        {
          label: reminderLabels.standAfter(DURATIONS.stand / 60_000),
          type: 'checkbox',
          checked: stand,
          click: (item) => reminders.setEnabled('stand', item.checked),
        },
        {
          label: reminderLabels.waterEvery(DURATIONS.water / 60_000),
          type: 'checkbox',
          checked: water,
          click: (item) => reminders.setEnabled('water', item.checked),
        },
      ],
    };
  }

  function desktopMenu() {
    const enabled = desktop.getState();
    return {
      label: desktopLabels.title,
      submenu: DESKTOP_FEATURES.map((feature) => ({
        label: desktopLabels[feature],
        type: 'checkbox',
        checked: enabled[feature],
        click: (item) => desktop.setEnabled(feature, item.checked),
      })),
    };
  }

  function catItems() {
    const mode = chase.getState().mode;
    return [
      { label: labels.feed, click: action('feed') },
      { label: labels.sleep, click: action('sleep') },
      { label: labels.play, click: action('play') },
      { label: labels.status, click: action('status') },
      {
        label: labels.chase,
        submenu: Object.entries(labels.chaseModes).map(([value, label]) => ({
          label,
          type: 'radio',
          checked: mode === value,
          click: () => {
            chase.setMode(value);
            rebuildTray();
          },
        })),
      },
      appearanceMenu(),
      remindersMenu(),
      desktopMenu(),
    ];
  }

  function rebuildTray() {
    const { muted, autostart } = getState();
    const { name } = appearance.getState();
    tray.setToolTip(name ? `${name} · ${labels.tooltip}` : labels.tooltip);
    const loginItem = isMac && !app.isPackaged ? [] : [{
      id: 'start-at-login',
      label: labels.startAtLogin,
      type: 'checkbox',
      checked: autostart,
      click: (item) => {
        setState({ autostart: item.checked });
        if (isMac) rebuildTray();
      },
    }];
    const menu = Menu.buildFromTemplate([
      ...catItems(),
      { type: 'separator' },
      {
        label: muted ? labels.unmute : labels.mute,
        click: () => {
          const next = !getState().muted;
          setState({ muted: next });
          win.webContents.send('cat:mute', next);
          rebuildTray();
        },
      },
      ...loginItem,
      { type: 'separator' },
      { label: labels.quit, click: () => app.quit() },
    ]);
    if (isMac && app.isPackaged) {
      menu.on('menu-will-show', () => { menu.getMenuItemById('start-at-login').checked = getState().autostart; });
    }
    tray.setContextMenu(menu);
  }

  rebuildTray();

  return {
    tray,
    refresh: rebuildTray,
    openContextMenu: () => Menu.buildFromTemplate(catItems()).popup({ window: win }),
  };
}

module.exports = { createCatMenus };
