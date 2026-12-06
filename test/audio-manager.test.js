const { AudioManager } = require('../src/renderer/audio-manager.js');

function fake() {
  const played = [];
  return { play: (name) => played.push(name), played };
}

test('plays a cue', () => {
  const f = fake();
  const a = new AudioManager({ player: f, cooldownMs: 1000, now: () => 0 });
  a.cue('meow');
  expect(f.played).toEqual(['meow']);
});

test('respects per-sound cooldown', () => {
  const f = fake();
  let t = 0;
  const a = new AudioManager({ player: f, cooldownMs: 1000, now: () => t });
  a.cue('meow');        // t=0 plays
  t = 500; a.cue('meow'); // within cooldown -> ignored
  t = 1500; a.cue('meow'); // cooldown elapsed -> plays
  expect(f.played).toEqual(['meow', 'meow']);
});

test('different sounds have independent cooldowns', () => {
  const f = fake();
  const a = new AudioManager({ player: f, cooldownMs: 1000, now: () => 0 });
  a.cue('meow'); a.cue('purr');
  expect(f.played).toEqual(['meow', 'purr']);
});

test('null cue plays nothing', () => {
  const f = fake();
  const a = new AudioManager({ player: f, cooldownMs: 1000, now: () => 0 });
  a.cue(null);
  expect(f.played).toEqual([]);
});

test('muted plays nothing', () => {
  const f = fake();
  const a = new AudioManager({ player: f, cooldownMs: 1000, now: () => 0, muted: true });
  a.cue('meow');
  expect(f.played).toEqual([]);
});

test('a reminder can bypass the ambient cooldown while still respecting mute', () => {
  const f = fake();
  const a = new AudioManager({ player: f, now: () => 0 });
  a.cue('meow');
  a.cue('meow', { priority: true });
  a.setMuted(true);
  a.cue('meow', { priority: true });
  expect(f.played).toEqual(['meow', 'meow']);
});

test('quiet sleep stops audio, suppresses priority cues, and preserves manual mute', () => {
  const f = Object.assign(fake(), { stopAll: jest.fn() });
  const a = new AudioManager({ player: f, now: () => 0 });
  a.cue('meow');
  a.setQuiet(true);
  a.cue('snore', { priority: true });
  expect(f.stopAll).toHaveBeenCalledTimes(1);
  expect(f.played).toEqual(['meow']);
  a.setMuted(true);
  a.setQuiet(false);
  a.cue('purr');
  expect(f.played).toEqual(['meow']);
  a.setMuted(false);
  a.cue('purr');
  expect(f.played).toEqual(['meow', 'purr']);
});
