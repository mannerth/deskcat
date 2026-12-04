const { Mover } = require('../src/renderer/mover.js');

const bounds = { w: 1000, h: 800 };

test('walks toward target and faces right', () => {
  const m = new Mover({ x: 0, y: 0, speed: 100, bounds });
  m.setTarget(50, 0);
  m.update(0.1);            // 100px/s * 0.1s = 10px
  expect(m.x).toBeCloseTo(10);
  expect(m.facing).toBe(1); // right
});

test('faces left when target is left', () => {
  const m = new Mover({ x: 100, y: 0, speed: 100, bounds });
  m.setTarget(0, 0);
  m.update(0.1);
  expect(m.facing).toBe(-1);
});

test('stops at target and reports arrived', () => {
  const m = new Mover({ x: 0, y: 0, speed: 100, bounds });
  m.setTarget(5, 0);
  m.update(1.0);            // would overshoot -> clamp to target
  expect(m.x).toBeCloseTo(5);
  expect(m.arrived()).toBe(true);
});

test('clamps position within bounds', () => {
  const m = new Mover({ x: 990, y: 790, speed: 100, bounds, footprint: { w: 64, h: 64 } });
  m.setTarget(5000, 5000);
  m.update(1.0);
  expect(m.x).toBeLessThanOrEqual(bounds.w - 64);
  expect(m.y).toBeLessThanOrEqual(bounds.h - 64);
});

test('randomWanderPoint stays in bounds (uses injected rng)', () => {
  const m = new Mover({ x: 0, y: 0, speed: 100, bounds, footprint: { w: 64, h: 64 } });
  const p = m.randomWanderPoint(() => 1.0);
  expect(p.x).toBeLessThanOrEqual(bounds.w - 64);
  expect(p.y).toBeLessThanOrEqual(bounds.h - 64);
});

test('chases the pointer at a run and stops short of its hit area', () => {
  const m = new Mover({ x: 80, y: 80, speed: 70, bounds });
  const target = { x: 300, y: 112 };

  expect(m.chase(target, 0.1)).toBe(true);
  expect(m.x).toBeGreaterThan(87);
  expect(m.facing).toBe(1);

  m.chase(target, 2);
  expect(m.x + m.footprint.w).toBeLessThan(target.x);
  expect(m.chase(target, 0.1)).toBe(false);
});

test('falls after a drop, rebounds once, and settles at the work area bottom', () => {
  const m = new Mover({ x: 80, y: 100, bounds });
  m.startFall();
  m.updateFall(0.05);
  expect(m.y).toBeGreaterThan(100);

  let touchedFloor = false;
  let rebounded = false;
  for (let i = 0; i < 150 && m.falling; i += 1) {
    m.updateFall(0.02);
    expect(m.y).toBeLessThanOrEqual(m.floorY);
    if (m.y === m.floorY) touchedFloor = true;
    if (touchedFloor && m.y < m.floorY) rebounded = true;
  }

  expect(rebounded).toBe(true);
  expect(m.falling).toBe(false);
  expect(m.y).toBe(bounds.h - m.footprint.h);
  expect(m.x).toBe(80);
});
