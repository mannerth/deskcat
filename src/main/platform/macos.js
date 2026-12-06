const FRAMEWORKS = '/System/Library/Frameworks/';
const COMBINED_SESSION = 0;
const HID_SYSTEM = 1;
const KEY_DOWN = 10;
const MODIFIER_CHANGED = 12;
const ON_SCREEN_WINDOWS = 0x01 | 0x10;
const UTF8 = 0x08000100;
const SINT32 = 3;
const FLOAT64 = 6;
const HOST_VM_INFO64 = 4;
const HOST_VM_INFO64_REV1_COUNT = 38;

function frontmostPidReader(ffi) {
  const objc = ffi.load('/usr/lib/libobjc.A.dylib');
  const getClass = objc.func('void * objc_getClass(str name)');
  const selector = objc.func('void * sel_registerName(str name)');
  const send = objc.func('void * objc_msgSend(void * receiver, void * selector)');
  const sendPid = objc.func('int32_t objc_msgSend(void * receiver, void * selector)');
  const drain = objc.func('void objc_msgSend(void * receiver, void * selector)');
  const workspaceClass = getClass('NSWorkspace');
  const poolClass = getClass('NSAutoreleasePool');
  const sharedWorkspace = selector('sharedWorkspace');
  const frontmostApplication = selector('frontmostApplication');
  const processIdentifier = selector('processIdentifier');
  const newPool = selector('new');
  const drainPool = selector('drain');

  return () => {
    const pool = send(poolClass, newPool);
    try {
      const workspace = send(workspaceClass, sharedWorkspace);
      const application = send(workspace, frontmostApplication);
      return application ? sendPid(application, processIdentifier) : null;
    } finally {
      drain(pool, drainPool);
    }
  };
}

function createMacAdapter() {
  const ffi = require('koffi');
  const framework = (name) => ffi.load(FRAMEWORKS + name + '.framework/' + name);
  const graphics = framework('CoreGraphics');
  const hasInputAccess = graphics.func('bool CGPreflightListenEventAccess()');
  const foundation = framework('CoreFoundation');
  const ioKit = framework('IOKit');
  framework('AppKit');
  const frontmostPid = frontmostPidReader(ffi);

  const system = ffi.load('/usr/lib/libSystem.B.dylib');
  const machHost = system.func('uint32_t mach_host_self()')();
  const machTask = ffi.decode(system.symbol('mach_task_self_', 'uint32_t'), 'uint32_t');
  const deallocatePort = system.func('int mach_port_deallocate(uint32_t task, uint32_t name)');
  const hostPageSize = system.func('int host_page_size(uint32_t host, void * size)');
  const hostStatistics = system.func('int host_statistics64(uint32_t host, int32_t flavor, void * stats, void * count)');
  const pageSizeBuffer = Buffer.alloc(8);
  const pageSize = hostPageSize(machHost, pageSizeBuffer) === 0 ? Number(pageSizeBuffer.readBigUInt64LE()) : 0;
  const memoryStats = Buffer.alloc(HOST_VM_INFO64_REV1_COUNT * 4);
  const wordCount = Buffer.alloc(4);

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
  const getBoolean = foundation.func('bool CFBooleanGetValue(void * value)');
  const getNumber = foundation.func('bool CFNumberGetValue(void * number, int32_t type, void * value)');
  const keys = Object.fromEntries([
    'kCGWindowOwnerPID', 'kCGWindowLayer', 'kCGWindowNumber', 'kCGWindowBounds', 'kCGWindowAlpha',
    'Current Capacity', 'Max Capacity', 'Power Source State', 'Battery Power', 'Type', 'InternalBattery', 'Is Present',
  ].map((name) => [name, makeKey(null, name, UTF8)]));

  const number = Buffer.alloc(8);
  const rectangle = Buffer.alloc(32); // CGRect stores four CGFloat values on 64-bit macOS.

  function valueOf(dictionary, name) { return get(dictionary, keys[name]); }

  function readNumber(dictionary, name) {
    const value = valueOf(dictionary, name);
    return value && getNumber(value, SINT32, number) ? number.readInt32LE() : null;
  }

  function frontWindow() {
    const pid = frontmostPid();
    if (!pid || pid === process.pid) return null;
    // Choose the frontmost visible normal window belonging to the active app.
    const list = windowList(ON_SCREEN_WINDOWS, 0);
    if (!list) return null;
    try {
      const count = Number(arraySize(list));
      for (let i = 0; i < count; i += 1) {
        const entry = arrayGet(list, i);
        if (readNumber(entry, 'kCGWindowLayer') !== 0
          || readNumber(entry, 'kCGWindowOwnerPID') !== pid) continue;

        const alpha = valueOf(entry, 'kCGWindowAlpha');
        if (alpha && getNumber(alpha, FLOAT64, number) && number.readDoubleLE() <= 0) continue;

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
        const present = valueOf(description, 'Is Present');
        if (!type || !equal(type, keys.InternalBattery) || (present && !getBoolean(present))) continue;
        const current = readNumber(description, 'Current Capacity');
        const maximum = readNumber(description, 'Max Capacity');
        if (current === null || current < 0 || !(maximum > 0)) continue;
        const state = valueOf(description, 'Power Source State');
        return {
          percent: Math.min(100, Math.round(current / maximum * 100)),
          onBattery: !!state && equal(state, keys['Battery Power']),
        };
      }
      return null;
    } finally {
      if (sources) release(sources);
      release(info);
    }
  }

  function availableMemory() {
    wordCount.writeUInt32LE(HOST_VM_INFO64_REV1_COUNT);
    if (!pageSize || hostStatistics(machHost, HOST_VM_INFO64, memoryStats, wordCount) !== 0) return null;
    // vm_statistics64 reports free, purgeable and file-backed pages at these offsets.
    const reclaimable = memoryStats.readUInt32LE(0) + memoryStats.readUInt32LE(88) + memoryStats.readUInt32LE(136);
    return reclaimable * pageSize;
  }

  function startKeyboardIdle() {
    const elapsed = graphics.func('double CGEventSourceSecondsSinceLastEventType(int32_t source, uint32_t type)');
    return {
      secondsSinceKey() {
        if (!hasInputAccess()) return Infinity;
        return Math.min(elapsed(HID_SYSTEM, KEY_DOWN), elapsed(HID_SYSTEM, MODIFIER_CHANGED));
      },
    };
  }

  function startInput(onPress, requestPermission) {
    const request = graphics.func('bool CGRequestListenEventAccess()');
    if (!hasInputAccess() && !(requestPermission && request())) {
      const error = new Error('Input Monitoring permission is required.');
      error.code = 'INPUT_MONITORING_REQUIRED';
      throw error;
    }
    const counter = graphics.func('uint32_t CGEventSourceCounterForEventType(int32_t source, uint32_t type)');
    const countKeys = () => counter(COMBINED_SESSION, KEY_DOWN);
    let previous = countKeys();
    const timer = setInterval(() => {
      const next = countKeys();
      const keys = next - previous;
      previous = next;
      if (keys > 0) onPress(keys);
    }, 40);
    return () => clearInterval(timer);
  }

  function dispose() {
    deallocatePort(machTask, machHost);
    for (const key of Object.values(keys)) if (key) release(key);
  }
  return { frontWindow, battery, availableMemory, startInput, startKeyboardIdle, dispose };
}

module.exports = { createMacAdapter };
