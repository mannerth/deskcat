jest.mock('electron', () => {
  const { EventEmitter } = require('node:events');
  return {
    app: { focus: jest.fn() },
    ipcMain: Object.assign(new EventEmitter(), { handle: jest.fn(), removeHandler: jest.fn() }),
    BrowserWindow: jest.fn(() => Object.assign(new EventEmitter(), {
      id: 19,
      webContents: new EventEmitter(),
      isDestroyed: () => false,
      isMinimized: jest.fn(() => false),
      isVisible: () => true,
      isFocused: jest.fn(() => false),
      getBounds: () => ({ x: 200, y: 130, width: 590, height: 690 }),
      removeMenu: jest.fn(),
      setAlwaysOnTop: jest.fn(),
      setVisibleOnAllWorkspaces: jest.fn(),
      loadFile: jest.fn(),
      show: jest.fn(),
      focus: jest.fn(),
      close: jest.fn(),
    })),
  };
});

const { EventEmitter } = require('node:events');
const { BrowserWindow } = require('electron');
const { createSettingsWindow } = require('../src/main/settings-window');
const { getStrings } = require('../src/i18n');

test('settings opens and refocuses as a regular window', () => {
  const parent = new EventEmitter();
  const settings = createSettingsWindow(parent, {}, getStrings('en'));
  try {
    settings.open();
    const [options] = BrowserWindow.mock.calls[0];
    const panel = BrowserWindow.mock.results[0].value;
    expect(options.alwaysOnTop).not.toBe(true);
    expect(panel.setAlwaysOnTop).not.toHaveBeenCalled();
    expect(panel.setVisibleOnAllWorkspaces).not.toHaveBeenCalled();
    panel.emit('ready-to-show');
    expect(panel.show).toHaveBeenCalledTimes(1);
    settings.open();
    expect(panel.focus).toHaveBeenCalledTimes(1);
    expect(settings.getPerchTarget()).toBeNull();
    panel.isFocused.mockReturnValue(true);
    expect(settings.getPerchTarget()).toEqual({ id: 'settings-19', x: 200, y: 130, width: 590, height: 690 });
    panel.isMinimized.mockReturnValue(true);
    expect(settings.getPerchTarget()).toBeNull();
    panel.emit('closed');
    expect(settings.getPerchTarget()).toBeNull();
  } finally {
    parent.emit('closed');
  }
});
