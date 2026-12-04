const CPU_HIGH = 85;
const MEMORY_HIGH = 90;
const LOW_BATTERY = 20;
const REQUIRED_SAMPLES = 3;
const LATE_ACTIVITY_MS = 15 * 60_000;

function cpuTotals(cpus) {
  let idle = 0;
  let total = 0;
  for (const { times } of cpus) {
    idle += times.idle;
    total += times.user + times.nice + times.sys + times.idle + times.irq;
  }
  return { cores: cpus.length, idle, total };
}

function percentage(value) {
  return Math.round(Math.min(1, Math.max(0, value)) * 100);
}

function cpuUsage(previous, current) {
  if (!previous || !current.cores || previous.cores !== current.cores) return null;
  const elapsed = current.total - previous.total;
  const idle = current.idle - previous.idle;
  return elapsed > 0 && idle >= 0 ? percentage(1 - idle / elapsed) : null;
}

function memoryUsage(total, free) {
  return total > 0 ? percentage(1 - free / total) : null;
}

function nightKey(clock) {
  const hour = clock.getHours();
  if (hour >= 6 && hour < 23) return null;
  const evening = new Date(clock);
  if (hour < 6) evening.setDate(evening.getDate() - 1);
  return [evening.getFullYear(), evening.getMonth() + 1, evening.getDate()].join('-');
}

class SystemReactions {
  constructor(lastNight = '') {
    this.lastNight = lastNight;
    this.lowBattery = false;
    this.resetActivity();
  }

  resetActivity() {
    this.highSamples = 0;
    this.activeNight = null;
    this.nightSince = null;
  }

  sample({ cpu, memory, battery }, clock, present) {
    if (!present) {
      this.resetActivity();
      return { sweat: false, yawn: false, night: null };
    }

    const high = cpu >= CPU_HIGH || memory >= MEMORY_HIGH;
    this.highSamples = high ? Math.min(REQUIRED_SAMPLES, this.highSamples + 1) : 0;
    const low = battery?.onBattery === true && battery.percent <= LOW_BATTERY;
    const yawn = low && !this.lowBattery;
    this.lowBattery = low;

    const tonight = nightKey(clock);
    if (tonight !== this.activeNight) {
      this.activeNight = tonight;
      this.nightSince = tonight ? clock.getTime() : null;
    }
    let night = null;
    if (tonight && tonight !== this.lastNight && clock.getTime() - this.nightSince >= LATE_ACTIVITY_MS) {
      this.lastNight = tonight;
      night = tonight;
    }
    return { sweat: this.highSamples >= REQUIRED_SAMPLES, yawn, night };
  }
}

module.exports = { cpuTotals, cpuUsage, memoryUsage, SystemReactions };
