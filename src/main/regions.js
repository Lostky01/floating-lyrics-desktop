'use strict';

function validRect(r) {
  return !!r && [r.x, r.y, r.width, r.height].every(Number.isFinite) && r.width > 0 && r.height > 0;
}

function intersection(a, b) {
  if (!validRect(a) || !validRect(b)) return null;
  const left = Math.max(a.x, b.x), top = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  const width = right - left, height = bottom - top;
  return width > 0 && height > 0 ? { x: left, y: top, width, height, area: width * height } : null;
}

// Ignore tiny edge contacts and shadows. A meaningful overlap is at least 8% of the
// overlay element, or a 36x36 DIP-equivalent patch, whichever is smaller.
function overlapsMeaningfully(element, foreground, ratio = 0.08) {
  const hit = intersection(element, foreground);
  if (!hit) return false;
  const elementArea = element.width * element.height;
  const threshold = Math.min(elementArea * ratio, 36 * 36);
  return hit.area >= threshold;
}

function calculateOcclusion(regions, foreground, enabled = true) {
  const out = { cover: false, lyrics: false, visualizer: false };
  if (!enabled || !validRect(foreground)) return out;
  for (const key of Object.keys(out)) out[key] = overlapsMeaningfully(regions?.[key], foreground);
  return out;
}

module.exports = { validRect, intersection, overlapsMeaningfully, calculateOcclusion };
