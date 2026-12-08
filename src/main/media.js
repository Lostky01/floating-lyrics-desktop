'use strict';
// Supervises the PowerShell helper that reads Windows' media session. Restarts it if it dies
// (backoff, gives up after repeated instant failures) and on wake-from-sleep.
const { spawn } = require('node:child_process');
const readline = require('node:readline');
const path = require('node:path');
const { EventEmitter } = require('node:events');

class Media extends EventEmitter {
  // `spec` lets tests substitute a fake helper: { cmd, args }.
  constructor(log, helperDir, spec) {
    super();
    this.log = log; this.script = path.join(helperDir, 'smtc.ps1');
    this.spec = spec || { cmd: 'powershell.exe', args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', this.script] };
    this.backoff = spec?.backoff ?? 500;
    this.proc = null; this.stopped = true; this.fails = []; this.lastMsg = 0; this.restartTimer = null;
    this.status = { running: false, lastError: '', restarts: 0 };
  }

  start() { this.stopped = false; this._spawn(); }
  stop() { this.stopped = true; clearTimeout(this.restartTimer); this._kill(); }
  // After sleep/resume the helper's view may be stale: start a fresh one.
  refresh() { if (!this.stopped) { this.log('media: restarting helper (resume)'); this._kill(); } }
  alive() { return Date.now() - this.lastMsg < 7000; }

  _kill() { try { this.proc?.kill(); } catch {} }

  _spawn() {
    if (this.proc) return;
    this.log(`media: starting helper ${this.script}`);
    const p = spawn(this.spec.cmd, this.spec.args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    this.proc = p; this.status.running = true;
    readline.createInterface({ input: p.stdout }).on('line', line => {
      this.lastMsg = Date.now();
      let m; try { m = JSON.parse(line); } catch { return this.log(`media: bad line: ${line.slice(0, 120)}`); }
      if (m.t === 'state') this.emit('state', Array.isArray(m.sessions) ? m.sessions : m.sessions ? [m.sessions] : [], m.now || Date.now());
    });
    readline.createInterface({ input: p.stderr }).on('line', l => { this.status.lastError = l; this.log(`media: ${l}`); });
    p.on('error', e => { this.status.lastError = String(e); this.log(`media: spawn error ${e}`); });
    p.on('exit', code => {
      this.proc = null; this.status.running = false; this.log(`media: helper exited (${code})`);
      if (this.stopped) return;
      // Watchdog: back off, and stop retrying if it keeps dying immediately (e.g. PowerShell blocked by policy).
      const now = Date.now(); this.fails = this.fails.filter(t => now - t < 60000); this.fails.push(now);
      if (this.fails.length > 5) { this.status.lastError ||= 'helper keeps crashing'; this.log('media: giving up after 5 failures in 60s'); this.emit('failed'); return; }
      this.status.restarts++;
      this.restartTimer = setTimeout(() => this._spawn(), Math.min(10000, this.backoff * 2 ** this.fails.length));
    });
  }
}

module.exports = { Media };
