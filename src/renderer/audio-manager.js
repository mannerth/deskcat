class AudioManager {
  constructor({ player, cooldownMs = 4000, now = () => Date.now(), muted = false } = {}) {
    this.player = player;
    this.cooldownMs = cooldownMs;
    this.now = now;
    this.muted = muted;
    this.quiet = false;
    this.lastPlayed = {}; // name -> timestamp
  }
  setMuted(m) { this.muted = m; }
  setQuiet(quiet) {
    if (this.quiet === quiet) return;
    this.quiet = quiet;
    if (quiet) this.player.stopAll?.();
  }
  cue(name, { priority = false } = {}) {
    if (!name || this.muted || this.quiet) return;
    const t = this.now();
    const last = this.lastPlayed[name];
    if (!priority && last !== undefined && t - last < this.cooldownMs) return;
    this.lastPlayed[name] = t;
    this.player.play(name);
  }
}

module.exports = { AudioManager };
