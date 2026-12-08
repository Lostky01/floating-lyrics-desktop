'use strict';
// Height limit for lyric lines: a long lyric must never run past the bottom (or top) of the screen.
// Pure helpers (unit-tested in test/lyric-fit.test.js); overlay.js supplies the DOM measurements.
(function (root) {
  const MIN_SCALE = 0.3;                       // never shrink text below 30% of its normal size
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // Tallest a lyric block may be: the user's "maximum height" share of the screen, but never more than the
  // screen minus a margin on both sides (so 100% means "just keep it on screen").
  function heightBudget({ viewportHeight, percent, padding = 18 }) {
    const pct = clamp(Number(percent) || 40, 15, 100);
    return Math.max(40, Math.min(viewportHeight * pct / 100, viewportHeight - padding * 2));
  }

  // Does a block at `top` with `height` respect the budget (and, when checkEdges, stay fully on screen)?
  function fitsOnScreen({ top, height, viewportHeight, maxHeight, padding = 18, checkEdges = false }) {
    if (height > maxHeight + 0.5) return false;
    if (checkEdges && (top < padding - 1 || top + height > viewportHeight - padding + 1)) return false;
    return true;
  }

  // Largest text scale in [min, 1] for which fits(scale) is true. Wrapping makes height only roughly proportional
  // to scale, so this searches instead of computing. `fitted: false` means even the minimum scale does not fit.
  function findFitScale(fits, { min = MIN_SCALE, steps = 8 } = {}) {
    if (fits(1)) return { scale: 1, fitted: true };
    if (!fits(min)) return { scale: min, fitted: false };
    let lo = min, hi = 1;
    for (let i = 0; i < steps; i++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
    return { scale: lo, fitted: true };
  }

  const api = { MIN_SCALE, heightBudget, fitsOnScreen, findFitScale };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FLLyricFit = api;
})(typeof window !== 'undefined' ? window : globalThis);
