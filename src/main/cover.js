'use strict';
// Extract the same vivid dominant colour used by the original browser extension,
// plus a small set of distinct companion colours for gradients and glow.
function processCover(buffer, nativeImage) {
  const img = nativeImage.createFromBuffer(buffer);
  if (img.isEmpty()) return {};
  const small = img.resize({ width: 300, height: 300, quality: 'good' });
  const px = small.toBitmap(); // BGRA on Windows
  const buckets = new Map();
  // Match the extension's sampling density, 3-bit RGB buckets and saturation weighting.
  for (let i = 0; i < px.length; i += 64) {
    const r = px[i + 2], g = px[i + 1], b = px[i];
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const sat = max ? (max - min) / max : 0;
    const key = `${r >> 5},${g >> 5},${b >> 5}`;
    const item = buckets.get(key) || { score: 0, n: 0, r: 0, g: 0, b: 0 };
    item.score += sat * sat * (max / 255);
    item.n++; item.r += r; item.g += g; item.b += b;
    buckets.set(key, item);
  }
  const ranked = [...buckets.values()].sort((a, b) => b.score - a.score);
  const toColor = item => `rgb(${[item.r, item.g, item.b].map(v => Math.round(v / item.n)).join(',')})`;
  // Primary accent follows the extension's exact "most vivid" bucket.
  const color = ranked.length ? toColor(ranked[0]) : '#66ccff';
  // Keep up to four visually distinct colours for lyric gradients and visualizer accents.
  const palette = [];
  for (const item of ranked) {
    const candidate = toColor(item);
    const nums = candidate.match(/\d+/g).map(Number);
    if (palette.every(c => {
      const n = c.match(/\d+/g).map(Number);
      return Math.sqrt(nums.reduce((sum, v, i) => sum + (v - n[i]) ** 2, 0)) > 48;
    })) palette.push(candidate);
    if (palette.length === 4) break;
  }
  if (!palette.length) palette.push(color);
  return {
    color,
    palette,
    image: `data:image/jpeg;base64,${small.toJPEG(88).toString('base64')}`
  };
}
module.exports = { processCover };
