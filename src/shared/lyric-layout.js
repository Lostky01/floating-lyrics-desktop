'use strict';
(function (root) {
  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
  function intersects(a, b) {
    return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
  }
  function chooseLyricsRect({ viewport, size, preferred, obstacles = [], padding = 18, gap = 14 }) {
    const W = Math.max(1, Number(viewport?.width) || 1), H = Math.max(1, Number(viewport?.height) || 1);
    const w = Math.min(Math.max(1, Number(size?.width) || 1), Math.max(1, W - padding * 2));
    const h = Math.min(Math.max(1, Number(size?.height) || 1), Math.max(1, H - padding * 2));
    const maxX = Math.max(padding, W - w - padding), maxY = Math.max(padding, H - h - padding);
    const px = clamp(Number(preferred?.x) || 0, padding, maxX), py = clamp(Number(preferred?.y) || 0, padding, maxY);
    const valid = obstacles.filter(o => o && Number.isFinite(o.x) && Number.isFinite(o.y) && o.width > 0 && o.height > 0);

    // Candidate edges are derived from every obstacle, not just a handful of fixed
    // screen positions. This matters when a protected region leaves a narrow lane.
    const xs = new Set([padding, maxX, px, clamp((W - w) / 2, padding, maxX)]);
    const ys = new Set([padding, maxY, py, clamp((H - h) / 2, padding, maxY)]);
    for (const o of valid) {
      xs.add(clamp(o.x - w - gap, padding, maxX));
      xs.add(clamp(o.x + o.width + gap, padding, maxX));
      ys.add(clamp(o.y - h - gap, padding, maxY));
      ys.add(clamp(o.y + o.height + gap, padding, maxY));
    }
    // Add a coarse grid as a fallback for irregular combinations of protected zones.
    for (let i = 0; i <= 10; i++) xs.add(padding + (maxX - padding) * i / 10);
    for (let i = 0; i <= 8; i++) ys.add(padding + (maxY - padding) * i / 8);

    let best = null, bestScore = Infinity, bestOverlap = Infinity;
    for (const x of xs) for (const y of ys) {
      const rect = { x: clamp(x, padding, maxX), y: clamp(y, padding, maxY), width: w, height: h };
      let overlap = 0;
      for (const obstacle of valid) {
        if (!intersects(rect, obstacle)) continue;
        const iw = Math.max(0, Math.min(rect.x + w, obstacle.x + obstacle.width) - Math.max(rect.x, obstacle.x));
        const ih = Math.max(0, Math.min(rect.y + h, obstacle.y + obstacle.height) - Math.max(rect.y, obstacle.y));
        overlap += iw * ih;
      }
      const distance = Math.hypot(rect.x - px, rect.y - py);
      // Prefer a completely clear placement; among clear placements prefer the
      // user's saved position. If none exists, return the least-obstructed option.
      const score = overlap * 100000 + distance;
      if (score < bestScore) { bestScore = score; bestOverlap = overlap; best = rect; }
      if (bestOverlap === 0 && distance < 1) break;
    }
    return { rect: best, blocked: bestOverlap > 0, overlapArea: bestOverlap };
  }
  const api = { chooseLyricsRect, intersects };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FLLyricLayout = api;
})(typeof window !== 'undefined' ? window : globalThis);
