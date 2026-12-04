const SAVE_INTERVAL_MS = 15_000;

function createMoodStore(store) {
  let snapshot = store.get('mood', null);
  let dirty = false;
  let lastSaveAttempt = 0;

  function flush() {
    if (!dirty) return;
    lastSaveAttempt = Date.now();
    try {
      store.set('mood', snapshot);
      dirty = false;
    } catch (error) {
      console.error('Could not save DeskCat mood', error);
    }
  }

  function update(values) {
    const { hunger, energy, happiness } = values ?? {};
    if (![hunger, energy, happiness].every((value) => Number.isFinite(value) && value >= 0 && value <= 100)) return;

    const now = Date.now();
    snapshot = { hunger, energy, happiness, savedAt: now };
    dirty = true;
    if (now - lastSaveAttempt >= SAVE_INTERVAL_MS) flush();
  }

  return { read: () => snapshot, update, flush };
}

module.exports = { createMoodStore };
