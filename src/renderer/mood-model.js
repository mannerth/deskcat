const MAX_STAT = 100;
const clamp = (v) => Math.max(0, Math.min(MAX_STAT, v));

const RATES = {
  hungerPerSec: 0.3,
  energyDrainPerSec: 0.25,
  energyRecoverPerSec: 0.5,
  energyRestPerSec: 0.05,
  happinessDecayPerSec: 0.05,
};

class MoodModel {
  constructor(init = {}) {
    this.hunger = init.hunger ?? 20;
    this.energy = init.energy ?? 80;
    this.happiness = init.happiness ?? 50;
  }

  get fullyRested() { return this.energy >= MAX_STAT; }

  snapshot() {
    return { hunger: this.hunger, energy: this.energy, happiness: this.happiness };
  }

  restore(snapshot, now = Date.now()) {
    if (!snapshot) return 0;
    const { hunger, energy, happiness, savedAt } = snapshot;
    if (![hunger, energy, happiness].every(Number.isFinite)) return 0;

    const awayMs = Number.isFinite(savedAt) ? Math.max(0, now - savedAt) : 0;
    const awayHours = Math.min(12, awayMs / 3_600_000);
    this.hunger = clamp(clamp(hunger) + awayHours * 8);
    this.energy = clamp(clamp(energy) + awayHours * 10);
    this.happiness = clamp(clamp(happiness) - awayHours * 4);
    return awayMs;
  }

  // state: 'active' | 'resting' | 'sleeping'
  tick(dtSeconds, now, state = 'resting') {
    this.hunger = clamp(this.hunger + RATES.hungerPerSec * dtSeconds);
    this.happiness = clamp(this.happiness - RATES.happinessDecayPerSec * dtSeconds);
    if (state === 'sleeping') {
      this.energy = clamp(this.energy + RATES.energyRecoverPerSec * dtSeconds);
    } else if (state === 'active') {
      this.energy = clamp(this.energy - RATES.energyDrainPerSec * dtSeconds);
    } else {
      this.energy = clamp(this.energy + RATES.energyRestPerSec * dtSeconds);
    }
  }

  feed() { this.hunger = clamp(this.hunger - 90); this.happiness = clamp(this.happiness + 10); }
  pet() { this.happiness = clamp(this.happiness + 15); }
  play() { this.happiness = clamp(this.happiness + 20); this.energy = clamp(this.energy - 10); }

  isNight(now) { const h = now.getHours(); return h >= 22 || h < 6; }

  dominantMood(now) {
    if (this.hunger >= 80) return 'hungry';
    if (this.energy <= 20) return 'sleepy';
    if (this.isNight(now) && this.energy < 50) return 'sleepy';
    if (this.energy <= 40) return 'tired';
    if (this.happiness >= 60 && this.energy >= 50) return 'playful';
    return 'content';
  }
}

module.exports = { MoodModel };
