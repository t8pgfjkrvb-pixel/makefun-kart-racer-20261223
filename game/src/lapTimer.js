// lapTimer.js — race clock formatting, lap/sector bookkeeping helpers and the
// best-lap ghost: while you drive, your line is recorded at 10 Hz; when a lap
// becomes your best, that recording replays as a translucent ghost kart (and a
// minimap dot) so you race your own pace.

export function fmtTime(t) {
  if (!isFinite(t) || t == null) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

export function fmtDelta(d) {
  if (!isFinite(d) || d == null) return '';
  return `${d <= 0 ? '-' : '+'}${Math.abs(d).toFixed(2)}`;
}

/** Which third of the lap arc position s is in: 0, 1 or 2. */
export function sectorIndex(s, trackLength) {
  const w = ((s % trackLength) + trackLength) % trackLength;
  return Math.min(2, Math.floor((w / trackLength) * 3));
}

export const POSITION_WORDS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

/** Ghost recorder: feed positions during a lap, keep the best lap's trace. */
export function createGhostRecorder() {
  return {
    current: [],        // trace of the lap being driven
    best: null,         // {trace, lapTime} of the best completed lap
    sampleTimer: 0,
    lapClock: 0,
    record(x, y, heading, dt) {
      this.lapClock += dt;
      this.sampleTimer -= dt;
      if (this.sampleTimer <= 0) {
        this.sampleTimer = 0.1;
        this.current.push({ t: this.lapClock, x, y, heading });
      }
    },
    /** Call at lap crossing with the lap time; returns true if it is a new best. */
    closeLap(lapTime) {
      const isBest = !this.best || lapTime < this.best.lapTime;
      if (isBest && this.current.length > 20) {
        this.best = { trace: this.current, lapTime };
      }
      this.current = [];
      this.lapClock = 0;
      this.sampleTimer = 0;
      return isBest;
    },
    /** Ghost position at lapClock seconds into the current lap, or null. */
    ghostAt() {
      if (!this.best) return null;
      const trace = this.best.trace;
      const t = this.lapClock;
      if (t > this.best.lapTime) return null;
      let lo = 0, hi = trace.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (trace[mid].t < t) lo = mid + 1; else hi = mid;
      }
      return trace[Math.max(0, lo - 1)] || null;
    },
  };
}
