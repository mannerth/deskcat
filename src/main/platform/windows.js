const WM_INPUT = 0x00ff;
const RAW_DATA = 0x10000003;
const INPUT_SINK = 0x100;
const REMOVE_DEVICE = 1;
const FRAME_BOUNDS = 9;
const CLOAKED = 14;
const KEY_UP = 1;

function readHandle(buffer) {
  return buffer.length === 8 ? buffer.readBigUInt64LE() : BigInt(buffer.readUInt32LE());
}

function isKeyPress(buffer, headerSize, bytesRead) {
  return bytesRead >= headerSize + 4 && bytesRead <= buffer.length
    && buffer.readUInt32LE(0) === 1
    && (buffer.readUInt16LE(headerSize + 2) & KEY_UP) === 0;
}

function createWindowsAdapter(win, screen) {
  const ffi = require('koffi');
  const user = ffi.load('user32.dll');
  const dwm = ffi.load('dwmapi.dll');
  const kernel = ffi.load('kernel32.dll');

  const foreground = user.func('void * __stdcall GetForegroundWindow()');
  const isVisible = user.func('int __stdcall IsWindowVisible(void * hwnd)');
  const isMinimized = user.func('int __stdcall IsIconic(void * hwnd)');
  const windowProcess = user.func('uint32_t __stdcall GetWindowThreadProcessId(void * hwnd, void * pid)');
  const windowClass = user.func('int __stdcall GetClassNameW(void * hwnd, void * name, int size)');
  const windowRect = user.func('int __stdcall GetWindowRect(void * hwnd, void * rect)');
  const setDpiAwareness = user.func('intptr_t __stdcall SetThreadDpiAwarenessContext(intptr_t context)');
  const windowAttribute = dwm.func('int32_t __stdcall DwmGetWindowAttribute(void * hwnd, uint32_t attribute, void * value, uint32_t size)');
  const powerStatus = kernel.func('int __stdcall GetSystemPowerStatus(void * status)');

  const rect = Buffer.alloc(16);
  const pid = Buffer.alloc(4);
  const isCloaked = Buffer.alloc(4);
  const className = Buffer.alloc(256);
  const power = Buffer.alloc(12);
  const shellClasses = new Set(['Progman', 'WorkerW', 'Shell_TrayWnd', 'Shell_SecondaryTrayWnd']);

  function frontWindow() {
    const hwnd = foreground();
    if (!hwnd || !isVisible(hwnd) || isMinimized(hwnd)) return null;
    if (!windowProcess(hwnd, pid) || pid.readUInt32LE() === process.pid) return null;
    if (windowAttribute(hwnd, CLOAKED, isCloaked, isCloaked.length) === 0 && isCloaked.readUInt32LE()) return null;

    const nameLength = windowClass(hwnd, className, className.length / 2);
    if (shellClasses.has(className.toString('utf16le', 0, nameLength * 2))) return null;

    if (windowAttribute(hwnd, FRAME_BOUNDS, rect, rect.length) !== 0) {
      // DWM reports physical pixels. Keep the fallback in that coordinate system.
      const previous = setDpiAwareness(-4);
      try {
        if (!windowRect(hwnd, rect)) return null;
      } finally {
        if (previous) setDpiAwareness(previous);
      }
    }
    const x = rect.readInt32LE(0);
    const y = rect.readInt32LE(4);
    const width = rect.readInt32LE(8) - x;
    const height = rect.readInt32LE(12) - y;
    if (width <= 0 || height <= 0) return null;
    return { id: hwnd.toString(), ...screen.screenToDipRect(null, { x, y, width, height }) };
  }

  function battery() {
    if (!powerStatus(power)) return null;
    const flags = power[1];
    const percent = power[2];
    if (percent > 100 || (flags !== 255 && (flags & 128) !== 0)) return null;
    return { percent, onBattery: power[0] === 0 };
  }

  const keyListeners = new Set();
  let stopKeyboard = null;

  function registerKeyboard() {
    const Device = ffi.struct({
      usagePage: 'uint16_t',
      usage: 'uint16_t',
      flags: 'uint32_t',
      target: 'void *',
    });
    const register = user.func('__stdcall', 'RegisterRawInputDevices', 'int', [
      ffi.pointer(Device), 'uint32_t', 'uint32_t',
    ]);
    const readInput = user.func('uint32_t __stdcall GetRawInputData(void * input, uint32_t command, void * data, void * size, uint32_t headerSize)');
    const keyboard = (flags, target) => [{ usagePage: 1, usage: 6, flags, target }];
    const deviceSize = ffi.sizeof(Device);
    const headerSize = 8 + 2 * ffi.sizeof('void *');
    const packet = Buffer.alloc(128);
    const length = Buffer.alloc(4);
    win.hookWindowMessage(WM_INPUT, (_wParam, lParam) => {
      length.writeUInt32LE(packet.length);
      const count = readInput(readHandle(lParam), RAW_DATA, packet, length, headerSize);
      // Inspect only the device type and press flags. Discard the packet immediately.
      const pressed = isKeyPress(packet, headerSize, count);
      packet.fill(0);
      if (pressed) {
        for (const listener of keyListeners) listener(1);
      }
    });
    if (!register(keyboard(INPUT_SINK, readHandle(win.getNativeWindowHandle())), 1, deviceSize)) {
      win.unhookWindowMessage(WM_INPUT);
      throw new Error('Windows could not enable input rhythm.');
    }
    return () => {
      if (!win.isDestroyed()) win.unhookWindowMessage(WM_INPUT);
      register(keyboard(REMOVE_DEVICE, null), 1, deviceSize);
    };
  }

  function startInput(onPress) {
    if (stopKeyboard === null) stopKeyboard = registerKeyboard();
    keyListeners.add(onPress);
    return () => {
      if (!keyListeners.delete(onPress) || keyListeners.size > 0) return;
      stopKeyboard();
      stopKeyboard = null;
    };
  }

  function startKeyboardIdle() {
    let lastKeyAt = performance.now();
    const stop = startInput(() => { lastKeyAt = performance.now(); });
    return { secondsSinceKey: () => (performance.now() - lastKeyAt) / 1000, stop };
  }

  return { frontWindow, battery, startInput, startKeyboardIdle };
}

module.exports = { createWindowsAdapter, isKeyPress };
