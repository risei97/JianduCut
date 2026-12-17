// JianduCut · 李晟 (risei97) · Non-commercial research only. Cite the source. See LICENSE.
// Run with node --test test.cjs (Node 20+). No manuscripts or image files are required.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const J = require('./jiandu.js'), R = require('./records.js');

test('raw code points, unresolved positions and fractures retain distinct indices', () => {
  const r = J.parse('\ufeff𠮷 □〼乙\r\n甲|　〇');
  assert.equal(r.seq, '𠮷□乙甲〇');
  assert.deepEqual(r.slots.map(s => s.origin), [1, 3, 5, 7, 10]);
  assert.deepEqual(r.slots.map(s => s.segment), [1, 1, 1, 2, 3]);
  assert.deepEqual(r.breaks, [{ after: 2, origin: 4, segment: 1 }]);
  assert.equal(r.slots[2].offset, 4);
  assert.equal(r.slots[2].pos, 3);
});
test('ambiguous markup fails explicitly', () => {
  for (const raw of ['', '〼', '甲?乙', '甲||乙', '乙｜', '|甲', '\ue814', '甲'.repeat(385)]) {
    assert.throws(() => J.parse(raw));
  }
});
test('half-open boxes may touch but must stay inside the image', () => {
  assert.equal(J.validBox([0, 1, 10, 9], 10, 9), true);
  for (const q of [[-1, 1, 9, 9], [0, 1, 5, 10], [0, 0, 0, 2], [1.5, 0, 9, 9]]) {
    assert.equal(J.validBox(q, 10, 9), false);
  }
});
test('unresolved and repeated slots cannot reuse a crop', () => {
  const q = [0, 1, 5, 8];
  assert.throws(() => J.validate(J.parse('□'), [q], 10, 10));
  assert.throws(() => J.validate(J.parse('甲甲'), [q, q], 10, 10));
  assert.throws(() => J.validate(J.parse('甲甲'), [q], 10, 10));
});
test('only shared dark pixels cause a shared-ink warning', () => {
  const mask = { w: 16, h: 40, bits: new Uint8Array(640) };
  const a = [0, 1, 11, 15], b = [1, 8, 8, 20];
  assert.equal(J.shared(a, b, mask), false);
  mask.bits[10 * mask.w + 5] = 1;
  const notes = J.concerns(J.parse('甲乙〼乙'), [a, b, null], mask);
  for (const i of [0, 1]) assert.ok(notes[i].includes('shared'));
  for (const key of ['missing', 'repeat', 'fracture']) assert.ok(notes[2].includes(key));
});
test('flat background stays empty, including at the edges', () => {
  for (const v of [0, 102, 255]) {
    const m = J.inkMask({ width: 21, height: 73, data: new Uint8Array(21 * 73 * 4).fill(v) });
    assert.equal(J.darkCount(m, [0, 0, 21, 73]), 0);
    assert.deepEqual(J.propose(m, J.parse('甲乙□')), [null, null, null]);
    assert.throws(() => J.propose(m, J.parse('甲|乙')));
  }
});
test('independent dark bands keep their slot numbers and do not fill unknowns', () => {
  const mask = { w: 32, h: 128, bits: new Uint8Array(4096) };
  for (let k = 0; k < 4; k++) {
    for (let y = 8; y < 24; y++) mask.bits.fill(1, (k * 32 + y) * 32 + 9, (k * 32 + y) * 32 + 21);
  }
  const result = J.propose(mask, J.parse('甲□乙〼丙'));
  assert.deepEqual(result, [[7, 6, 23, 26], null, [7, 70, 23, 90], [7, 102, 23, 122]]);
});
function draft() {
  return { reading: J.parse('甲□乙'), boxes: [null, null, [1, 1, 9, 8]],
    methods: ['manual', 'manual', 'manual'], mask: { w: 10, h: 10, bits: new Uint8Array(100) },
    source: { hash: 'a'.repeat(64), name: 'a&b' }, attribution: { kind: 'other', item: '', text: '' } };
}
test('empty credits do not block export, software credit travels with each record', async () => {
  const files = await R.describe(draft());
  for (const value of Object.values(files)) assert.ok(value.includes(J.citation));
  const xml = files['review.xml'];
  assert.ok(xml.includes('a&amp;b'));
  assert.ok(xml.includes('crops/003.png'));
  assert.equal((xml.match(/<slot>/g) || []).length, 2);
  assert.equal((xml.match(/<auto_training>0/g) || []).length, 4);
  assert.equal((xml.match(/<handwriting_eligible>0/g) || []).length, 4);
  const blob = await R.zip(files);
  assert.equal(blob.type, 'application/zip');
  await assert.rejects(R.zip({ '../bad': 'not a valid entry' }));
});
test('source-specific credits remain separate and text fields are escaped', async () => {
  const d = draft();
  for (const [kind, url] of [['ihp', 'wcd-ihp.ascdc.sinica.edu.tw'], ['deep', '10.57760/sciencedb.08560']]) {
    d.attribution = { kind, item: 'A & B', text: '=1+1' };
    const files = await R.describe(d);
    assert.ok(files['review.xml'].includes('A &amp; B'));
    assert.ok(files['slots.tsv'].includes("'=1+1"));
    assert.ok(files['CITATION.txt'].includes(url));
    assert.ok(!files['CITATION.txt'].includes(kind === 'ihp' ? 'DeepJiandu' : '史語所'));
  }
});
test('a text area stays in source coordinates and excludes the plate ruler', () => {
  const mask = { w: 100, h: 160, bits: new Uint8Array(16000) };
  for (let y = 45; y < 70; y++) mask.bits.fill(1, 100 * y + 40, 100 * y + 60);
  mask.bits.fill(1, 14500, 15000);
  const [q] = J.propose(mask, J.parse('甲'), [20, 20, 80, 110]);
  assert.deepEqual(q, [37, 42, 63, 73]);
  assert.throws(() => J.propose(mask, J.parse('甲'), [0, 20, 101, 110]));
});
test('white margins above and below a prominent slip are detected', () => {
  const width = 96, height = 200, data = new Uint8Array(width * height * 4).fill(255);
  for (let y = 19; y < 147; y++) data.fill(126, 4 * (y * width + 31), 4 * (y * width + 65));
  data.fill(0, 4 * width * 180, 4 * width * 185);
  assert.deepEqual(J.inkMask({ width, height, data }).body, [31, 19, 65, 147]);
});
