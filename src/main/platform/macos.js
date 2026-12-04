const FRAMEWORKS = '/System/Library/Frameworks/';
const COMBINED_SESSION = 0;
const DOWN_EVENTS = [10, 1, 3, 25]; // key, left, right, and other mouse button
const ON_SCREEN_WINDOWS = 0x01 | 0x10;
const UTF8 = 0x08000100;
const SINT32 = 3;

function createMacAdapter() {
  const ffi = require('koffi');
  const framework = (name) => ffi.load(FRAMEWORKS + name + '.framework/' + name);
  const graphics = framework('CoreGraphics');
  const foundation = framework('CoreFoundation');
  const ioKit = framework('IOKit');

  const windowList = graphics.func('void * CGWindowListCopyWindowInfo(uint32_t options, uint32_t referenceWindow)');
  const readRect = graphics.func('bool CGRectMakeWithDictionaryRepresentation(void * dictionary, void * rect)');
  const copyPowerInfo = ioKit.func('void * IOPSCopyPowerSourcesInfo()');
  const copyPowerSources = ioKit.func('void * IOPSCopyPowerSourcesList(void * info)');
  const powerDescription = ioKit.func('void * IOPSGetPowerSourceDescription(void * info, void * source)');

  const makeKey = foundation.func('void * CFStringCreateWithCString(void * allocator, str value, uint32_t encoding)');
  const release = foundation.func('void CFRelease(void * value)');
  const arraySize = foundation.func('int64_t CFArrayGetCount(void * array)');
  const arrayGet = foundation.func('void * CFArrayGetValueAtIndex(void * array, int64_t index)');
  const get = foundation.func('void * CFDictionaryGetValue(void * dictionary, void * key)');
  const equal = foundation.func('bool CFEqual(void * left, void * right)');
  const getNumber = foundation.func('bool CFNumberGetValue(void * number, int32_t type, void * value)');
  const keys = Object.fromEntries([
    'kCGWindowOwnerPID', 'kCGWindowLayer', 'kCGWindowNumber', 'kCGWindowBounds',
    'Current Capacity', 'Max Capacity', 'Power Source State', 'AC Power', 'Type', 'InternalBattery',
  ].map((name) => [name, makeKey(null, name, UTF8)]));

  const number = Buffer.alloc(4);
  const rectangle = Buffer.alloc(32); // CGRect stores four CGFloat values on 64-bit macOS.

  function valueOf(dictionary, name) { return get(dictionary, keys[name]); }

  function readNumber(dictionary, name) {
    const value = valueOf(dictionary, name);
    return value && getNumber(value, SINT32, number) ? number.readInt32LE() : null;
  }

  function frontWindow() {
    // The on-screen list is front-to-back. Only normal windows are suitable perches.
    const list = windowList(ON_SCREEN_WINDOWS, 0);
    if (!list) return null;
    try {
      const count = Number(arraySize(list));
      for (let i = 0; i < count; i += 1) {
        const entry = arrayGet(list, i);
        if (readNumber(entry, 'kCGWindowLayer') !== 0
          || readNumber(entry, 'kCGWindowOwnerPID') === process.pid) continue;

        const id = readNumber(entry, 'kCGWindowNumber');
        const bounds = valueOf(entry, 'kCGWindowBounds');
        if (id === null || !bounds || !readRect(bounds, rectangle)) continue;
        const x = rectangle.readDoubleLE(0);
        const y = rectangle.readDoubleLE(8);
        const width = rectangle.readDoubleLE(16);
        const height = rectangle.readDoubleLE(24);
        if (width > 0 && height > 0) return { id: String(id), x, y, width, height };
      }
      return null;
    } finally {
      release(list);
    }
  }

  function battery() {
    const info = copyPowerInfo();
    if (!info) return null;
    let sources = null;
    try {
      sources = copyPowerSources(info);
      if (!sources) return null;
      const count = Number(arraySize(sources));
      for (let i = 0; i < count; i += 1) {
        const description = powerDescription(info, arrayGet(sources, i));
        if (!description) continue;
        const type = valueOf(description, 'Type');
        if (type && !equal(type, keys.InternalBattery)) continue;
        const current = readNumber(description, 'Current Capacity');
        const maximum = readNumber(description, 'Max Capacity');
        if (current === null || current < 0 || !(maximum > 0)) continue;
        const state = valueOf(description, 'Power Source State');
        return { percent: Math.min(100, Math.round(current / maximum * 100)), onBattery: !!state && !equal(state, keys['AC Power']) };
      }
      return null;
    } finally {
      if (sources) release(sources);
      release(info);
    }
  }

  function startInput(onBeat, requestPermission) {
    const preflight = graphics.func('bool CGPreflightListenEventAccess()');
    const request = graphics.func('bool CGRequestListenEventAccess()');
    if (!preflight() && !(requestPermission && request())) {
      throw new Error('Allow DeskCat in macOS Input Monitoring to enable input rhythm.');
    }
    const counter = graphics.func('uint32_t CGEventSourceCounterForEventType(int32_t source, uint32_t type)');
    const counts = () => DOWN_EVENTS.map((type) => counter(COMBINED_SESSION, type));
    let previous = counts();
    const timer = setInterval(() => {
      const next = counts();
      const delta = next.reduce((total, count, i) => total + ((count - previous[i]) >>> 0), 0);
      previous = next;
      if (delta > 0 && delta <= 50) onBeat(delta);
    }, 40);
    return () => clearInterval(timer);
  }

  function dispose() {
    for (const key of Object.values(keys)) if (key) release(key);
  }
  return { frontWindow, battery, startInput, dispose };
}

module.exports = { createMacAdapter };
