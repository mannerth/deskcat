const { Tray, Menu, app } = require('electron');
const path = require('path');
const { CAT_SIZES } = require('./appearance');
const { DURATIONS } = require('./reminder-timers');

const CHASE_MODES = [
  ['off', 'Off'],
  ['cursor', 'Follow cursor'],
  ['laser', 'Laser pointer'],
];

function createCatMenus(win, { getState, setState, chase, appearance, openNameDialog, reminders, desktop }) {
  const tray = new Tray(path.join(__dirname, '../../assets/tray-icon.png'));

  const action = (type) => () => win.webContents.send('cat:action', type);

  function appearanceMenu() {
    const { skin, size } = appearance.getState();
    return {
      label: 'Appearance',
      submenu: [
        {
          label: 'Coat',
          submenu: [
            ...appearance.getSkins().map(({ id, label }) => ({
              label: label.replaceAll('&', '&&'),
              type: 'radio',
              checked: id === skin,
              click: () => appearance.setSkin(id),
            })),
            { type: 'separator' },
            { label: 'Import sprite sheet…', click: appearance.importSheet },
          ],
        },
        {
          label: 'Size',
          submenu: CAT_SIZES.map((value) => ({
            label: value + ' px',
            type: 'radio',
            checked: value === size,
            click: () => appearance.setSize(value),
          })),
        },
        { label: 'Set name…', click: openNameDialog },
      ],
    };
  }

  function remindersMenu() {
    const { stand, water, pomodoro } = reminders.getState();
    const pomodoroItems = pomodoro ? [
      { label: 'View timer', click: action('status') },
      { label: pomodoro.deadline === null ? 'Resume' : 'Pause', click: reminders.togglePause },
      { label: 'Cancel timer', click: reminders.cancelPomodoro },
    ] : [
      { label: 'Start ' + DURATIONS.focus / 60_000 + '-minute focus', click: () => {
        reminders.startPomodoro();
        action('status')();
      } },
    ];
    return {
      label: 'Reminders',
      submenu: [
        { label: 'Pomodoro', submenu: pomodoroItems },
        { type: 'separator' },
        {
          label: 'Stand up after ' + DURATIONS.stand / 60_000 + ' minutes',
          type: 'checkbox',
          checked: stand,
          click: (item) => reminders.setEnabled('stand', item.checked),
        },
        {
          label: 'Drink water every ' + DURATIONS.water / 60_000 + ' minutes',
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
      label: 'Desktop features',
      submenu: [
        ['perch', 'Perch on active window'],
        ['rhythm', 'Input rhythm'],
        ['system', 'System status and nudges'],
      ].map(([feature, label]) => ({
        label,
        type: 'checkbox',
        checked: enabled[feature],
        click: (item) => desktop.setEnabled(feature, item.checked),
      })),
    };
  }

  function catItems() {
    const mode = chase.getState().mode;
    return [
      { label: '🍗 Feed', click: action('feed') },
      { label: '😴 Sleep', click: action('sleep') },
      { label: '🧶 Play', click: action('play') },
      { label: 'View status', click: action('status') },
      {
        label: 'Chase mode',
        submenu: CHASE_MODES.map(([value, label]) => ({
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
    tray.setToolTip(name ? name + ' · Desktop Cat' : 'Desktop Cat');
    tray.setContextMenu(Menu.buildFromTemplate([
      ...catItems(),
      { type: 'separator' },
      {
        label: muted ? '🔈 Unmute' : '🔇 Mute',
        click: () => {
          const next = !getState().muted;
          setState({ muted: next });
          win.webContents.send('cat:mute', next);
          rebuildTray();
        },
      },
      { label: 'Start at login', type: 'checkbox', checked: autostart, click: (item) => setState({ autostart: item.checked }) },
      { type: 'separator' },
      { label: 'Quit', click: () => app.quit() },
    ]));
  }

  rebuildTray();

  return {
    tray,
    refresh: rebuildTray,
    openContextMenu: () => Menu.buildFromTemplate(catItems()).popup({ window: win }),
  };
}

module.exports = { createCatMenus };
