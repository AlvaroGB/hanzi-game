/**
 * GameLoop — manages the RAF game loop with a 60fps cap.
 *
 * Usage:
 *   const gl = new GameLoop();
 *   gl.start((deltaTime) => tick(deltaTime));
 *   gl.stop();
 */
export class GameLoop {
  constructor() {
    this._rafId = null;
    this._lastFrameTime = 0;
    this._aborted = false;
    this._paused = false;
    this._tickFn = null;
    // Proper 60fps cap: 1000/60 ≈ 16.667ms
    this.FRAME_MIN_MS = 1000 / 60;
  }

  start(tickFn) {
    this._tickFn = tickFn;
    this._aborted = false;
    this._paused = false;
    this._lastFrameTime = 0;
    this._scheduleNext();
  }

  stop() {
    this._aborted = true;
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  pause() {
    this._paused = true;
  }

  resume() {
    if (this._paused) {
      this._paused = false;
      // Reset last frame time so we don't get a giant delta after unpause
      this._lastFrameTime = 0;
      this._scheduleNext();
    }
  }

  _scheduleNext() {
    if (!this._aborted) {
      this._rafId = requestAnimationFrame((timestamp) => this._loop(timestamp));
    }
  }

  _loop(timestamp) {
    if (this._aborted) return;

    // Skip frame if called too soon (high-refresh monitor)
    if (timestamp - this._lastFrameTime < this.FRAME_MIN_MS) {
      this._scheduleNext();
      return;
    }

    const deltaTime = this._lastFrameTime === 0 ? this.FRAME_MIN_MS : timestamp - this._lastFrameTime;
    this._lastFrameTime = timestamp;

    if (!this._paused && this._tickFn) {
      this._tickFn(deltaTime);
    }

    this._scheduleNext();
  }
}
