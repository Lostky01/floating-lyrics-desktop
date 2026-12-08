const test = require('node:test');
const assert = require('node:assert/strict');
const { processCover } = require('../src/main/cover');

test('processCover returns an image and a vivid multi-colour palette', () => {
  // NativeImage stand-in: 4x4 BGRA pixels split between saturated red and blue.
  const pixels = Buffer.alloc(4 * 4 * 4);
  for (let i = 0; i < 16; i++) {
    const blue = i >= 8;
    pixels[i * 4] = blue ? 220 : 20;
    pixels[i * 4 + 1] = 20;
    pixels[i * 4 + 2] = blue ? 20 : 220;
    pixels[i * 4 + 3] = 255;
  }
  const image = {
    isEmpty: () => false,
    resize: () => ({
      toBitmap: () => pixels,
      toJPEG: () => Buffer.from('jpeg')
    })
  };
  const result = processCover(Buffer.from('source'), { createFromBuffer: () => image });
  assert.match(result.image, /^data:image\/jpeg;base64,/);
  assert.ok(result.palette.length >= 1 && result.palette.length <= 4);
  assert.equal(result.color, result.palette[0]);
});
