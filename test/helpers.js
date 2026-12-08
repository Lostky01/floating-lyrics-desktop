// Fake timers so lifecycle tests run instantly and deterministically.
module.exports.fakeTimers = () => {
  let now = 0, id = 0; const q = new Map();
  return {
    set: (fn, ms) => { q.set(++id, { at: now + ms, fn }); return id; },
    clear: i => q.delete(i),
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const next = [...q.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        now = next[1].at; q.delete(next[0]); next[1].fn();
      }
      now = end;
    },
    pending: () => q.size
  };
};
