// Robust Google Fonts loader. Preserve the real face descriptors returned by Google Fonts
// instead of pretending every downloaded file is a variable 100-900 font.
'use strict';
const SYSTEM_FONTS = ['Segoe UI', 'Georgia', 'Impact', 'Consolas', 'Arial', 'Verdana', 'Tahoma', 'Trebuchet MS'];

function parseFaces(css) {
  const blocks = [...css.matchAll(/@font-face\s*\{([^}]+)\}/g)].map(m => m[1]);
  return blocks.filter(block => /url\(/i.test(block)).map(block => {
    const get = name => block.match(new RegExp(`${name}\\s*:\\s*([^;]+)`, 'i'))?.[1]?.trim();
    const url = block.match(/url\((?:['"])?([^)'\"]+)(?:['"])?\)/i)?.[1];
    return { url, weight: get('font-weight') || '400', style: get('font-style') || 'normal', range: get('unicode-range') || 'U+0-10FFFF' };
  }).filter(face => face.url);
}

async function loadFont(font = 'Poppins') {
  if (SYSTEM_FONTS.includes(font)) return null;
  const family = encodeURIComponent(font).replace(/%20/g, '+');
  const urls = [
    `https://fonts.googleapis.com/css2?family=${family}:wght@700&display=swap`,
    `https://fonts.googleapis.com/css2?family=${family}&display=swap`
  ];
  let faces = [];
  for (const url of urls) {
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36' } });
    if (!res.ok) continue;
    faces = parseFaces(await res.text());
    if (faces.length) break;
  }
  if (!faces.length) throw new Error(`Google Fonts returned no usable font faces for "${font}"`);
  const loaded = await Promise.all(faces.map(async face => {
    const res = await fetch(face.url);
    if (!res.ok) throw new Error(`Font file request failed (${res.status})`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (!bytes.length) throw new Error('Font file was empty');
    return { data: Buffer.from(bytes).toString('base64'), weight: face.weight, style: face.style, range: face.range };
  }));
  return { family: font, faces: loaded };
}

module.exports = { loadFont, SYSTEM_FONTS, parseFaces };
