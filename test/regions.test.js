const test = require('node:test');
const assert = require('node:assert/strict');
const { intersection, overlapsMeaningfully, calculateOcclusion } = require('../src/main/regions');

test('region intersection returns only the overlapping rectangle', () => {
  assert.deepEqual(intersection({x:0,y:0,width:100,height:100},{x:50,y:25,width:100,height:100}), {x:50,y:25,width:50,height:75,area:3750});
});
test('partial foreground window hides only the overlay elements it intersects', () => {
  const regions = { cover:{x:20,y:20,width:120,height:120}, lyrics:{x:600,y:300,width:300,height:80}, visualizer:{x:0,y:700,width:900,height:120} };
  const state = calculateOcclusion(regions, {x:550,y:250,width:450,height:220}, true);
  assert.deepEqual(state, {cover:false,lyrics:true,visualizer:false});
});
test('no foreground or disabled dynamic mode restores every independent region', () => {
  const regions = { cover:{x:0,y:0,width:100,height:100}, lyrics:{x:100,y:100,width:100,height:100}, visualizer:{x:0,y:200,width:200,height:100} };
  assert.deepEqual(calculateOcclusion(regions, {x:0,y:0,width:500,height:500}, false), {cover:false,lyrics:false,visualizer:false});
  assert.deepEqual(calculateOcclusion(regions, null, true), {cover:false,lyrics:false,visualizer:false});
});
test('tiny edge contacts do not flicker an overlay region', () => {
  assert.equal(overlapsMeaningfully({x:0,y:0,width:100,height:100},{x:96,y:96,width:100,height:100}), false);
});
