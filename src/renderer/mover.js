const GRAVITY = 950;
const CHASE_SPEED = 250;

class Mover {
  constructor({ x = 0, y = 0, speed = 80, bounds, footprint = { w: 64, h: 64 } }) {
    this.x = x; this.y = y; this.speed = speed;
    this.bounds = bounds; this.footprint = footprint;
    this.tx = x; this.ty = y; this.facing = 1;
    this.fallVelocity = null;
    this.hasBounced = false;
  }
  setTarget(x, y) {
    this.tx = x; this.ty = y;
    if (x !== this.x) this.facing = x > this.x ? 1 : -1;
  }
  update(dt, speed = this.speed) {
    const dx = this.tx - this.x, dy = this.ty - this.y;
    const dist = Math.hypot(dx, dy);
    const step = speed * dt;
    if (dist <= step || dist === 0) { this.x = this.tx; this.y = this.ty; }
    else { this.x += (dx / dist) * step; this.y += (dy / dist) * step; }
    this._clamp();
  }
  get floorY() { return Math.max(0, this.bounds.h - this.footprint.h); }
  get maxX() { return Math.max(0, this.bounds.w - this.footprint.w); }
  get falling() { return this.fallVelocity !== null; }

  moveTo(x, y) {
    this.x = x;
    this.y = y;
    this._clamp();
  }

  chase(point, dt) {
    const dx = point.x - (this.x + this.footprint.w / 2);
    const dy = point.y - (this.y + this.footprint.h / 2);
    const distance = Math.hypot(dx, dy);
    // Stop outside the cat's hit area so the user can still click under the pointer.
    const stopDistance = Math.hypot(this.footprint.w, this.footprint.h) / 2 + 6;
    if (distance <= stopDistance) return false;

    const approach = (distance - stopDistance) / distance;
    const { x, y } = this;
    this.setTarget(x + dx * approach, y + dy * approach);
    this.update(dt, CHASE_SPEED);
    return this.x !== x || this.y !== y;
  }

  startFall(ground = this.floorY) {
    this._clamp();
    this.fallVelocity = this.y < ground ? 0 : null;
    this.hasBounced = false;
  }

  cancelFall() { this.fallVelocity = null; }

  updateFall(dt, ground = this.floorY) {
    if (!this.falling) return;

    const velocity = this.fallVelocity + GRAVITY * dt;
    this.y += (this.fallVelocity + velocity) * dt / 2;
    this.fallVelocity = velocity;

    if (this.y < ground) return;
    this.y = ground;
    if (velocity > 140 && !this.hasBounced) {
      this.fallVelocity = -Math.min(160, velocity * 0.25);
      this.hasBounced = true;
    } else {
      this.cancelFall();
    }
  }

  _clamp() {
    this.x = Math.max(0, Math.min(this.maxX, this.x));
    this.y = Math.max(0, Math.min(this.floorY, this.y));
  }
  arrived() { return Math.hypot(this.tx - this.x, this.ty - this.y) < 0.5; }
  randomWanderPoint(rng = Math.random) {
    return { x: rng() * this.maxX, y: rng() * this.floorY };
  }
}

module.exports = { Mover };
