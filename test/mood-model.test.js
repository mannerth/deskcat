const { MoodModel } = require('../src/renderer/mood-model.js');

const noon = new Date('2026-06-07T12:00:00');
const night = new Date('2026-06-07T23:30:00');

test('defaults to content', () => {
  expect(new MoodModel().dominantMood(noon)).toBe('content');
});

test('hunger rises over time and triggers hungry', () => {
  const m = new MoodModel({ hunger: 0 });
  m.tick(1000, noon, 'active');
  expect(m.hunger).toBeGreaterThanOrEqual(80);
  expect(m.dominantMood(noon)).toBe('hungry');
});

test('feed() lowers hunger out of hungry range', () => {
  const m = new MoodModel({ hunger: 90 });
  m.feed();
  expect(m.hunger).toBeLessThan(80);
  expect(m.dominantMood(noon)).not.toBe('hungry');
});

test('draining energy (while not hungry) makes it sleepy', () => {
  const m = new MoodModel({ energy: 30, hunger: 0 });
  m.tick(60, noon, 'active');
  expect(m.energy).toBeLessThanOrEqual(20);
  expect(m.hunger).toBeLessThan(80);
  expect(m.dominantMood(noon)).toBe('sleepy');
});

test('sleeping recovers energy', () => {
  const m = new MoodModel({ energy: 5, hunger: 0 });
  m.tick(1000, noon, 'sleeping');
  expect(m.energy).toBeGreaterThanOrEqual(80);
});

test('night lowers the sleepy threshold', () => {
  const m = new MoodModel({ energy: 45, hunger: 0, happiness: 50 });
  expect(m.dominantMood(noon)).not.toBe('sleepy');
  expect(m.dominantMood(night)).toBe('sleepy');
});

test('pet() and play() raise happiness; play costs energy', () => {
  const m = new MoodModel({ happiness: 0, energy: 50 });
  m.pet();
  expect(m.happiness).toBeGreaterThan(0);
  const before = m.energy;
  m.play();
  expect(m.energy).toBeLessThan(before);
});

test('playful when happy and rested', () => {
  const m = new MoodModel({ hunger: 0, energy: 80, happiness: 90 });
  expect(m.dominantMood(noon)).toBe('playful');
});

test('restores saved meters and applies offline changes', () => {
  const m = new MoodModel({ hunger: 28, energy: 70, happiness: 60 });
  const restored = new MoodModel();
  const twoHours = 2 * 60 * 60 * 1000;
  const saved = { ...m.snapshot(), savedAt: noon.getTime() - twoHours };

  expect(restored.restore(saved, noon.getTime())).toBe(twoHours);
  expect(restored.snapshot()).toEqual({ hunger: 44, energy: 90, happiness: 52 });
});

test('caps offline changes and tolerates invalid saves or a clock that moved back', () => {
  const m = new MoodModel();
  const starting = m.snapshot();
  expect(m.restore({ hunger: '80', energy: 20, happiness: 0 }, noon.getTime())).toBe(0);
  expect(m.snapshot()).toEqual(starting);

  const saved = { hunger: 40, energy: 80, happiness: 70, savedAt: night.getTime() };
  expect(m.restore(saved, noon.getTime())).toBe(0);
  expect(m.snapshot()).toEqual({ hunger: 40, energy: 80, happiness: 70 });

  m.restore({ ...saved, savedAt: 0 }, noon.getTime());
  expect(m.snapshot()).toEqual({ hunger: 100, energy: 100, happiness: 22 });
});
