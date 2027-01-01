// node scripts/prova_interpolacio_3d.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const env = { self: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../neu3d-tesseles.js'), 'utf8') +
  '\nself.groc = esNuvol; self.omple = interpola;', env);
const { groc, omple } = env.self;
assert(groc(250, 204, 21, 141));
assert(!groc(200, 170, 120, 141));
assert(!groc(250, 204, 21, 0));
function prova(x, y, w, h, vora, esperat) {
  const K = new Uint8Array(10000).fill(2);
  for (let j = y; j < y + h; j++) { K.fill(3, j * 100 + x, j * 100 + x + w); }
  if (x && y) { K[(y - 1) * 100 + x - 1] = vora; }
  const abans = K.slice();
  omple(K, 100, 100, 0, 100, 0, 100);
  for (let i = 0; i < K.length; i++) { assert.equal(K[i], abans[i] === 3 ? esperat : abans[i]); }
}
prova(20, 20, 30, 30, 2, 2);
prova(20, 20, 30, 30, 0, 0); // sense neu, només en diagonal
prova(20, 20, 30, 30, 1, 0); // clapes
prova(20, 20, 30, 30, 3, 0); // 901 píxels
prova(20, 20, 49, 1, 2, 0);
prova(0, 20, 5, 5, 2, 0);
