'use strict';
// Overlay lifecycle (plan section 3):  Idle -> Playing -> Paused(grace -> pause behaviour -> idle timeout) -> Idle
// No Electron here: everything it needs is injected, so it is unit-tested with fake timers.

class Lifecycle {
  /**
   * @param {() => object} cfg      returns the current desktop settings (read live, so tray changes apply immediately)
   * @param {object} hooks          show() / teardown() / setPaused({opacity}|null) / onState(name)
   * @param {object} timers         { set, clear } (defaults to setTimeout/clearTimeout)
   */
  constructor(cfg, hooks, timers = { set: setTimeout, clear: clearTimeout }) {
    this.cfg = cfg; this.h = hooks; this.t = timers;
    this.state = 'idle'; this.enabled = true; this.present = false; this.playing = false;
    this.graceDone = false; this.timers = {};
  }

  _set(state) { if (state !== this.state) { this.state = state; this.h.onState?.(state); } }
  _clear(...names) { for (const n of names.length ? names : Object.keys(this.timers)) { if (this.timers[n]) this.t.clear(this.timers[n]); delete this.timers[n]; } }
  _after(name, ms, fn) { this._clear(name); this.timers[name] = this.t.set(() => { delete this.timers[name]; fn(); }, ms); }

  // Called on every media sample; only transitions do any work.
  update({ present, playing }) {
    this.present = !!present; const was = this.playing; this.playing = !!playing;
    if (!this.enabled) return;
    if (this.playing) {
      this._clear();
      this.graceDone = false;
      if (this.state === 'idle' || this.state === 'closing') this.h.show();   // only when it was actually torn down
      if (this.state !== 'playing') { this.h.setPaused(null); this._set('playing'); }
      return;
    }
    if (this.state === 'playing' && was) return this._paused();
    // Player closed while paused: don't wait for the idle timeout once the grace period is over.
    if (this.state === 'paused' && !this.present && this.graceDone) this._teardown();
  }

  _paused() {
    this._set('paused'); this.graceDone = false;
    this.h.setPaused({ opacity: 1 });                        // stay put during the grace period: no flicker between songs
    this._after('grace', this.cfg().graceMs, () => this._afterGrace());
  }

  _afterGrace() {
    this.graceDone = true;
    const c = this.cfg();
    if (!this.present) return this._teardown();
    if (c.pauseMode === 'hide') this.h.setPaused(null);
    else if (c.pauseMode === 'dim') this.h.setPaused({ opacity: c.pauseDim });
    else this._after('fade', Math.max(0, c.pauseFadeSec * 1000 - c.graceMs), () => this.h.setPaused(null));
    if (c.idleTimeoutSec >= 0) this._after('idle', Math.max(0, c.idleTimeoutSec * 1000 - c.graceMs), () => this._teardown());
  }

  _teardown() {
    this._clear();
    this._set('closing');
    this.h.teardown();
    this._set('idle');
  }

  // Tray toggle / hotkey.
  setEnabled(on) {
    this.enabled = !!on;
    if (!on) { this._clear(); if (this.state !== 'idle') { this.h.teardown(); this._set('idle'); } return; }
    this.update({ present: this.present, playing: this.playing });
  }

  // Settings changed while paused: re-evaluate from scratch so a new timeout/mode takes effect now.
  reconfigure() { if (this.state === 'paused' && this.graceDone) this._afterGrace(); }
}

module.exports = { Lifecycle };
