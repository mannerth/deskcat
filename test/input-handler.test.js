const { createInputHandler } = require('../src/renderer/input-handler.js');

function makeTarget() {
  const handlers = {};
  return {
    addEventListener: (type, fn) => { handlers[type] = fn; },
    fire: (type, ev) => { if (handlers[type]) handlers[type](ev); },
  };
}
const at = (x, y, button = 0) => ({ clientX: x, clientY: y, button, preventDefault: jest.fn() });

describe('createInputHandler', () => {
  let canvas, emitted, hovers;
  const catRect = { x: 100, y: 100, w: 50, h: 50 };

  beforeEach(() => {
    canvas = makeTarget();
    global.window = makeTarget(); // input-handler binds mouseup on window
    emitted = [];
    hovers = [];
    createInputHandler(canvas, () => catRect, (e) => emitted.push(e), (o) => hovers.push(o));
  });
  afterEach(() => { delete global.window; });

  test('reports hover true over cat and false off cat', () => {
    canvas.fire('mousemove', at(120, 120));
    canvas.fire('mousemove', at(10, 10));
    expect(hovers).toEqual([true, false]);
  });

  test('click on cat without moving emits drag-start, drag-end, then pet', () => {
    canvas.fire('mousedown', at(120, 120));
    global.window.fire('mouseup', at(120, 120));
    expect(emitted.map((e) => e.type)).toEqual(['drag-start', 'drag-end', 'pet']);
  });

  test('mousedown off the cat emits nothing', () => {
    canvas.fire('mousedown', at(10, 10));
    global.window.fire('mouseup', at(10, 10));
    expect(emitted).toEqual([]);
  });

  test('moving between down and up counts as a drag, not a pet', () => {
    canvas.fire('mousedown', at(120, 120));
    canvas.fire('mousemove', at(140, 140));
    global.window.fire('mouseup', at(140, 140));
    const types = emitted.map((e) => e.type);
    expect(types).toContain('drag-start');
    expect(types).toContain('drag-move');
    expect(types).toContain('drag-end');
    expect(types).not.toContain('pet');
    expect(emitted.find(({ type }) => type === 'drag-end').moved).toBe(true);
  });

  test('keeps taking mouse input while dragging outside the cat', () => {
    canvas.fire('mousedown', at(120, 120));
    canvas.fire('mousemove', { ...at(50, 50), buttons: 1 });
    expect(hovers).toEqual([true]);

    global.window.fire('mouseup', at(50, 50));
    expect(hovers).toEqual([true, false]);
    expect(emitted.at(-1)).toEqual({ type: 'drag-end', x: 50, y: 50, moved: true });
  });

  test('right-click on the cat opens its menu without starting a drag or pet', () => {
    const rightClick = at(120, 120, 2);
    canvas.fire('mousedown', rightClick);
    global.window.fire('mouseup', rightClick);
    canvas.fire('contextmenu', rightClick);

    expect(rightClick.preventDefault).toHaveBeenCalledTimes(1);
    expect(emitted).toEqual([{ type: 'context-menu' }]);

    const outside = at(10, 10, 2);
    canvas.fire('contextmenu', outside);
    expect(outside.preventDefault).not.toHaveBeenCalled();
    expect(emitted).toHaveLength(1);
  });

  test('macOS Control-click opens the cat menu', () => {
    const platform = Object.getOwnPropertyDescriptor(process, 'platform');
    Object.defineProperty(process, 'platform', { value: 'darwin' });
    try {
      const controlClick = { ...at(120, 120), ctrlKey: true };
      canvas.fire('mousedown', controlClick);
      canvas.fire('contextmenu', controlClick);
      global.window.fire('mouseup', controlClick);
      expect(controlClick.preventDefault).toHaveBeenCalledTimes(1);
      expect(emitted).toEqual([{ type: 'context-menu' }]);
    } finally {
      Object.defineProperty(process, 'platform', platform);
    }
  });

  test('double-click on the cat emits play', () => {
    canvas.fire('dblclick', at(120, 120));
    expect(emitted.map((e) => e.type)).toEqual(['play']);
  });
});
