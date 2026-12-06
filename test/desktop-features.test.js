jest.mock('electron', () => ({}));
jest.mock('koffi', () => ({
  load: jest.fn(),
  struct: jest.fn(),
  pointer: jest.fn(),
  sizeof: (type) => type === 'void *' ? 8 : 24,
}));

const ffi = require('koffi');
const { createWindowsAdapter, isKeyPress } = require('../src/main/platform/windows');
const { windowSurface } = require('../src/main/desktop-features');
const { cpuTotals, cpuUsage, memoryUsage, SystemReactions } = require('../src/main/system-stats');
const { Mover } = require('../src/renderer/mover');
const { WindowPerch, windowLanding } = require('../src/renderer/window-perch');
const { BehaviorController, STATES } = require('../src/renderer/behavior-controller');

test('Windows rhythm accepts key-down events and ignores mouse clicks', () => {
  const header = 24;
  const packet = Buffer.alloc(48);
  packet.writeUInt32LE(1);
  expect(isKeyPress(packet, header, packet.length)).toBe(true);
  packet.writeUInt16LE(1, header + 2);
  expect(isKeyPress(packet, header, packet.length)).toBe(false);
  packet.writeUInt32LE(0);
  expect(isKeyPress(packet, header, packet.length)).toBe(false);
  packet.writeUInt16LE(0x0040, header + 4);
  expect(isKeyPress(packet, header, packet.length)).toBe(false);
  packet.writeUInt16LE(0x0080, header + 4);
  expect(isKeyPress(packet, header, packet.length)).toBe(false);
  expect(isKeyPress(packet, header, header - 1)).toBe(false);
});

test('Windows typing and sleep can share the same raw keyboard registration', () => {
  jest.useFakeTimers();
  const register = jest.fn(() => 1);
  const readInput = (_handle, _rawData, packet) => {
    packet.writeUInt32LE(1);
    return 28;
  };
  ffi.load.mockReturnValue({
    func(signature, name) {
      if (name === 'RegisterRawInputDevices') return register;
      if (signature.includes('GetRawInputData')) return readInput;
      return jest.fn();
    },
  });
  const win = {
    hookWindowMessage: jest.fn(),
    unhookWindowMessage: jest.fn(),
    getNativeWindowHandle: () => Buffer.alloc(8),
    isDestroyed: () => false,
  };
  try {
    const adapter = createWindowsAdapter(win);
    const rhythm = jest.fn();
    const stopRhythm = adapter.startInput(rhythm);
    const idle = adapter.startKeyboardIdle();
    const receive = win.hookWindowMessage.mock.calls[0][1];
    expect(register).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(5000);
    receive(null, Buffer.alloc(8));
    expect(rhythm).toHaveBeenCalledWith(1);
    expect(idle.secondsSinceKey()).toBe(0);

    stopRhythm();
    jest.advanceTimersByTime(3000);
    receive(null, Buffer.alloc(8));
    expect(rhythm).toHaveBeenCalledTimes(1);
    expect(idle.secondsSinceKey()).toBe(0);
    expect(win.unhookWindowMessage).not.toHaveBeenCalled();

    idle.stop();
    expect(win.unhookWindowMessage).toHaveBeenCalledTimes(1);
    expect(register).toHaveBeenCalledTimes(2);
  } finally {
    jest.useRealTimers();
  }
});

test('projects foreground geometry into the overlay and excludes other displays', () => {
  const area = { x: -1280, y: 30, width: 1280, height: 800 };
  const target = windowSurface({ id: 'a', x: -1400, y: 140, width: 560, height: 500 }, area);
  expect(target).toEqual({ id: 'a', left: 0, right: 440, top: 110 });
  expect(windowSurface({ id: 'b', x: 50, y: 10, width: 800, height: 600 }, area)).toBeNull();
});

test('perches on a window, follows its movement, and bounds roaming to the edge', () => {
  const mover = new Mover({ x: 0, y: 400, bounds: { w: 1000, h: 800 } });
  const perch = new WindowPerch();
  const window = { id: 'a', left: 200, right: 600, top: 300 };
  expect(perch.update(window, mover, 0.05)).toBe(true);
  expect(perch.update(window, mover, 2)).toBe(false);
  expect(perch.attached).toBe(true);
  expect(perch.wanderPoint(() => 1)).toEqual({ x: 536, y: 242 });
  mover.moveTo(280, 242);
  perch.update({ ...window, left: 250, right: 640, top: 340 }, mover, 0.02);
  expect([mover.x, mover.y]).toEqual([330, 282]);
  expect(perch.update(null, mover, 0.02)).toBe(false);
  expect(perch.attached).toBe(false);
});

test('a drop above a window lands on the edge, while an outside drop uses the desktop', () => {
  const mover = new Mover({ x: 240, y: 70, bounds: { w: 1000, h: 800 } });
  const target = { id: 'a', left: 200, right: 600, top: 300 };
  const edge = windowLanding(target, mover);
  expect(edge).toBe(242);
  mover.startFall(edge);
  for (let i = 0; i < 120 && mover.falling; i += 1) mover.updateFall(0.02, edge);
  expect(mover.y).toBe(edge);
  mover.moveTo(100, 70);
  expect(windowLanding(target, mover)).toBeNull();
  expect(new BehaviorController().update('hungry', { type: 'sleep' }, 0)).toBe(STATES.SLEEP);
});

test('CPU uses interval deltas and memory uses total versus free bytes', () => {
  const totals = (user, idle) => cpuTotals([{ times: { user, nice: 0, sys: 0, idle, irq: 0 } }]);
  expect(cpuUsage(totals(100, 900), totals(190, 910))).toBe(90);
  expect(cpuUsage(null, totals(190, 910))).toBeNull();
  expect(cpuUsage(totals(100, 900), totals(100, 900))).toBeNull();
  expect(memoryUsage(1024, 256)).toBe(75);
});

test('sustained load triggers sweat and a low battery yawns once until power recovers', () => {
  const reactions = new SystemReactions();
  const clock = new Date(2026, 11, 4, 12);
  const load = { cpu: 86, memory: 50, battery: { percent: 19, onBattery: true } };
  expect(reactions.sample(load, clock, true)).toEqual({ sweat: false, yawn: true, night: null });
  expect(reactions.sample(load, clock, true).yawn).toBe(false);
  expect(reactions.sample(load, clock, true).sweat).toBe(true);
  expect(reactions.sample({ cpu: 10, memory: 10 }, clock, true).sweat).toBe(false);
  expect(reactions.sample(load, clock, true).yawn).toBe(true);
  expect(reactions.sample(load, clock, false).sweat).toBe(false);
});

test('late computer activity nudges once per night, including across midnight and restart', () => {
  const reactions = new SystemReactions();
  const stats = { cpu: 10, memory: 20 };
  expect(reactions.sample(stats, new Date(2026, 11, 4, 23, 55), true).night).toBeNull();
  const night = reactions.sample(stats, new Date(2026, 11, 5, 0, 10), true).night;
  expect(night).toBe('2026-12-4');
  expect(reactions.sample(stats, new Date(2026, 11, 5, 0, 30), true).night).toBeNull();
  const restarted = new SystemReactions(night);
  restarted.sample(stats, new Date(2026, 11, 5, 0, 55), true);
  expect(restarted.sample(stats, new Date(2026, 11, 5, 1, 11), true).night).toBeNull();
});
