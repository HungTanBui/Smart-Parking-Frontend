import { bus } from '../core/EventBus.js';

/**
 * AutoTourSystem – Sequentially flies the camera to every architectural
 * hotspot so users can inspect the full building without manual interaction.
 *
 * Lifecycle:
 *   start()  → begins the tour from step 0 (or resumes if paused)
 *   pause()  → freezes on the current point (camera stays put)
 *   stop()   → ends tour and restores overview camera
 *
 * Events emitted:
 *   tour:started          – { total: N }
 *   tour:step             – { index, hotspot, total }
 *   tour:paused           – { index }
 *   tour:resumed          – { index }
 *   tour:stopped          – {}
 *   tour:completed        – {}
 */
export class AutoTourSystem {
  /**
   * @param {object[]} hotspots   – BUILDING_CONFIG.hotspots array
   * @param {object}   [options]
   * @param {number}   [options.dwellMs=4500]    – ms to stay at each point
   * @param {number}   [options.flyDuration=1.4] – camera flight duration (seconds)
   */
  constructor(hotspots, options = {}) {
    this.hotspots = hotspots;

    this.dwellMs     = options.dwellMs     ?? 4500;
    this.flyDuration = options.flyDuration ?? 1.4;

    this._isRunning  = false;
    this._isPaused   = false;
    this._stepIndex  = 0;
    this._dwellTimer = null;
  }

  // ─── Public API ─────────────────────────────────────────────────────────────

  get isRunning() { return this._isRunning; }
  get isPaused()  { return this._isPaused; }
  get stepIndex() { return this._stepIndex; }
  get total()     { return this.hotspots.length; }

  /** Start tour from the beginning, or resume if paused. */
  start() {
    if (this._isRunning && !this._isPaused) return;
    if (this._isPaused) {
      this._resume();
      return;
    }

    this._isRunning = true;
    this._isPaused  = false;
    this._stepIndex = 0;

    bus.emit('tour:started', { total: this.total });
    this._flyToStep(0);
  }

  /** Pause on the current hotspot. */
  pause() {
    if (!this._isRunning || this._isPaused) return;
    this._isPaused = true;
    this._clearDwell();
    bus.emit('tour:paused', { index: this._stepIndex });
  }

  /** Stop and return to overview. */
  stop() {
    this._clearDwell();
    this._isRunning = false;
    this._isPaused  = false;
    this._stepIndex = 0;
    bus.emit('tour:stopped', {});
    bus.emit('hotspot:selected', null);
    bus.emit('ui:isolate-floor', null);
    bus.emit('camera:preset', 'overview');
  }

  // ─── Internal ───────────────────────────────────────────────────────────────

  _resume() {
    this._isPaused = false;
    bus.emit('tour:resumed', { index: this._stepIndex });
    this._flyToStep(this._stepIndex);
  }

  _flyToStep(idx) {
    if (!this._isRunning || this._isPaused) return;

    const spot = this.hotspots[idx];
    if (!spot) return;

    // Emit step progress for UI
    bus.emit('tour:step', { index: idx, hotspot: spot, total: this.total });

    // Fly camera and activate hotspot label
    bus.emit('camera:fly-to-hotspot', spot);
    bus.emit('hotspot:selected', spot);

    // Schedule next step after fly + dwell
    const delay = this.flyDuration * 1000 + this.dwellMs;
    this._dwellTimer = setTimeout(() => {
      if (!this._isRunning || this._isPaused) return;
      const next = idx + 1;
      if (next >= this.hotspots.length) {
        this._complete();
      } else {
        this._stepIndex = next;
        this._flyToStep(next);
      }
    }, delay);
  }

  _complete() {
    this._clearDwell();
    this._isRunning = false;
    this._isPaused  = false;
    this._stepIndex = 0;

    // Hoàn tất xem toàn bộ spot: Quay lại toàn cảnh bãi xe và chuyển nút play sang tạm dừng
    bus.emit('tour:completed', {});
    bus.emit('hotspot:selected', null);
    bus.emit('ui:isolate-floor', null);
    bus.emit('camera:preset', 'overview');
  }

  _clearDwell() {
    clearTimeout(this._dwellTimer);
    this._dwellTimer = null;
  }

  dispose() {
    this._clearDwell();
    this._isRunning = false;
    this._isPaused  = false;
    this._stepIndex = 0;
  }
}

