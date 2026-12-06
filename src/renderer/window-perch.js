const EDGE_OVERLAP = 6;
const APPROACH_SPEED = 250;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function perchRange(target, mover) {
  if (!target || target.right - target.left < mover.footprint.w) return null;
  return {
    id: target.id,
    left: target.left,
    right: target.right - mover.footprint.w,
    y: clamp(target.top - mover.footprint.h + EDGE_OVERLAP, 0, mover.floorY),
  };
}

function windowLanding(target, mover) {
  const range = perchRange(target, mover);
  if (!range || mover.x < range.left || mover.x > range.right || mover.y > range.y) return null;
  return range.y;
}

class WindowPerch {
  constructor() { this.reset(); }

  reset() {
    this.range = null;
    this.attached = false;
  }

  update(target, mover, dt) {
    const next = perchRange(target, mover);
    if (!next) {
      if (this.range) mover.startFall();
      this.reset();
      return false;
    }

    const previous = this.range;
    this.range = next;
    if (this.attached && previous.id === next.id) {
      const shift = next.left - previous.left;
      const destination = clamp(mover.tx + shift, next.left, next.right);
      mover.moveTo(clamp(mover.x + shift, next.left, next.right), next.y);
      mover.setTarget(destination, next.y);
      return false;
    }

    mover.setTarget(clamp(mover.x, next.left, next.right), next.y);
    mover.update(dt, APPROACH_SPEED);
    this.attached = mover.arrived();
    return !this.attached;
  }

  wanderPoint(rng = Math.random) {
    if (!this.attached) return null;
    const { left, right, y } = this.range;
    return { x: left + (right - left) * rng(), y };
  }
}

module.exports = { WindowPerch, windowLanding };
