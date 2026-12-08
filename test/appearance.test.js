'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseFaces } = require('../src/main/fonts');
const { processCover } = require('../src/main/cover');

test('font CSS parser keeps static weight/style and unicode range descriptors', () => {
  const css = `@font-face { font-family: 'Example'; font-style: normal; font-weight: 700; src: url(https://fonts.test/bold.woff2) format('woff2'); unicode-range: U+0000-00FF; }`;
  assert.deepEqual(parseFaces(css), [{ url: 'https://fonts.test/bold.woff2', weight: '700', style: 'normal', range: 'U+0000-00FF' }]);
});

test('cover processor returns an image and a multi-colour palette', () => {
  const pixels = Buffer.alloc(4 * 64);
  for (let i = 0; i < 64; i++) {
    const color = i < 24 ? [20, 30, 220] : i < 46 ? [220, 40, 25] : [30, 210, 70];
    pixels[i * 4] = color[2]; pixels[i * 4 + 1] = color[1]; pixels[i * 4 + 2] = color[0]; pixels[i * 4 + 3] = 255;
  }
  const image = { isEmpty: () => false, resize: () => ({ toBitmap: () => pixels, toJPEG: () => Buffer.from('jpeg') }) };
  const result = processCover(Buffer.from('cover'), { createFromBuffer: () => image });
  assert.match(result.image, /^data:image\/jpeg;base64,/);
  assert.ok(result.palette.length >= 2);
  assert.equal(result.color, result.palette[0]);
});
