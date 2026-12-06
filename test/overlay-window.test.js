jest.mock('electron', () => {
  const { EventEmitter } = require('node:events');
  return {
    screen: Object.assign(new EventEmitter(), { getAllDisplays: jest.fn(), getPrimaryDisplay: jest.fn() }),
    BrowserWindow: class extends EventEmitter {
      constructor({ x, y, width, height }) {
        super();
        this.bounds = { x, y, width, height };
      }
      getBounds() { return this.bounds; }
      setBounds(bounds) { this.bounds = bounds; }
      setAlwaysOnTop() {}
      setVisibleOnAllWorkspaces() {}
      loadFile() {}
    },
  };
});

const { screen } = require('electron');
const { createOverlay } = require('../src/main/overlay-window');

test('the overlay follows the selected display and falls back while it is disconnected', () => {
  const primary = { id: 42, workArea: { x: 0, y: 24, width: 1440, height: 860 } };
  const external = { id: 43, workArea: { x: -1920, y: 0, width: 1920, height: 1080 } };
  screen.getPrimaryDisplay.mockReturnValue(primary);
  screen.getAllDisplays.mockReturnValue([primary, external]);
  let selected = external.id;
  const changed = jest.fn();
  const { win, fitWorkArea } = createOverlay('en', () => selected, changed);
  try {
    expect(win.getBounds()).toEqual(external.workArea);

    screen.getAllDisplays.mockReturnValue([primary]);
    screen.emit('display-removed', {}, external);
    expect(win.getBounds()).toEqual(primary.workArea);
    expect(selected).toBe(external.id);

    screen.getAllDisplays.mockReturnValue([primary, external]);
    screen.emit('display-added', {}, external);
    expect(win.getBounds()).toEqual(external.workArea);

    selected = null;
    fitWorkArea();
    expect(win.getBounds()).toEqual(primary.workArea);
    expect(changed).toHaveBeenCalledTimes(2);
  } finally {
    win.emit('closed');
  }
  expect(screen.listenerCount('display-removed')).toBe(0);
});
