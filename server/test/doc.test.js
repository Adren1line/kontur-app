'use strict';
const { test, run, assert } = require('./helpers.js');
const { ProjectDoc, OpError, cleanDoc, emptyDoc } = require('../lib/doc.js');

const wall = (id, x = 0) => ({ id, type: 'wall', a: { x, y: 0 }, b: { x: x + 3000, y: 0 }, th: 200, h: 2700, layer: '0' });
const fresh = () => new ProjectDoc(emptyDoc());
const refused = (pd, ops, code) => assert.throws(() => pd.check(ops), e => e instanceof OpError && (!code || e.code === code), 'expected refusal ' + (code || ''));

test('add, set, delete an element; set a value in x', () => {
  const pd = fresh();
  pd.apply(pd.check([{ k: 'ent.add', ent: wall(1) }, { k: 'ent.add', ent: wall(2, 5000) }]));
  assert.equal(pd.doc.ents.length, 2);
  assert.equal(pd.doc.nextId, 3, 'nextId follows the ids');
  pd.apply(pd.check([{ k: 'ent.set', id: 1, set: { th: 250, a: { x: 10, y: 0 } }, unset: ['h'] }]));
  assert.equal(pd.get(1).th, 250);
  assert.equal(pd.get(1).a.x, 10);
  assert.equal('h' in pd.get(1), false);
  pd.apply(pd.check([{ k: 'set', path: ['x', 'title'], val: 'Квартира' }, { k: 'ent.del', id: 2 }]));
  assert.equal(pd.doc.x.title, 'Квартира');
  assert.equal(pd.get(2), null);
  assert.equal(pd.get(1).id, 1, 'the index is right after a delete');
  pd.apply(pd.check([{ k: 'del', path: ['x', 'title'] }]));
  assert.equal('title' in pd.doc.x, false);
});
test('a batch is atomic: one bad operation, nothing is applied', () => {
  const pd = fresh();
  assert.throws(() => pd.check([{ k: 'ent.add', ent: wall(1) }, { k: 'ent.set', id: 99, set: { t: 1 } }]), e => e.code === 'missing');
  assert.equal(pd.doc.ents.length, 0);
});
test('duplicate id, missing element, set after delete in the same batch', () => {
  const pd = fresh();
  pd.apply(pd.check([{ k: 'ent.add', ent: wall(1) }]));
  refused(pd, [{ k: 'ent.add', ent: wall(1) }], 'exists');
  refused(pd, [{ k: 'ent.add', ent: wall(5) }, { k: 'ent.add', ent: wall(5) }], 'exists');
  refused(pd, [{ k: 'ent.del', id: 1 }, { k: 'ent.set', id: 1, set: { th: 300 } }], 'missing');
  pd.check([{ k: 'ent.add', ent: wall(7) }, { k: 'ent.set', id: 7, set: { th: 300 } }]); // an element added in the batch can be changed in it
});
test('the sanitizer is the same as for a file: harmful values are refused, not repaired', () => {
  const pd = fresh();
  refused(pd, [{ k: 'ent.add', ent: { ...wall(1), col: '"><img src=x onerror=alert(1)>' } }], 'bad-ent'); // a colour with markup is "fixed" by the sanitizer: the element is not what was sent
  refused(pd, [{ k: 'ent.add', ent: { id: 'x"y', type: 'wall' } }], 'bad-ent');
  refused(pd, [{ k: 'ent.add', ent: { id: 2, type: '<b>' } }], 'bad-ent');
  pd.apply(pd.check([{ k: 'ent.add', ent: wall(1) }]));
  refused(pd, [{ k: 'ent.set', id: 1, set: { th: 'abc' } }], 'bad-field'); // a number field with text
  refused(pd, [{ k: 'ent.set', id: 1, set: { type: 'door' } }], 'bad-field'); // the type is not changed
  refused(pd, [{ k: 'ent.set', id: 1, set: { __proto__: { x: 1 }, ['__proto__']: 1 } }], 'bad-field');
  refused(pd, [{ k: 'set', path: ['x', 'pics', 'ab12'], val: { image: 'data:image/svg+xml;base64,PHN2Zz4=', w: 1, h: 1, n: '' } }]); // not a png / jpeg / webp
  refused(pd, [{ k: 'set', path: ['ents'], val: [] }], 'bad-path');
  refused(pd, [{ k: 'set', path: ['x', '__proto__', 'a'], val: 1 }], 'bad-path');
  refused(pd, [{ k: 'set', path: ['constructor'], val: 1 }], 'bad-path');
  refused(pd, [{ k: 'boom' }], 'bad-op');
  refused(pd, [], 'bad-op');
  refused(pd, Array.from({ length: 501 }, () => ({ k: 'ent.del', id: 1 })), 'too-many');
});
test('unset cannot strip what makes an element: layer, points; the element after set + unset must be clean', () => {
  const pd = fresh();
  pd.apply(pd.check([{ k: 'ent.add', ent: wall(1) }]));
  refused(pd, [{ k: 'ent.set', id: 1, unset: ['layer'] }], 'bad-field');
  refused(pd, [{ k: 'ent.set', id: 1, unset: ['a'] }], 'bad-field');
  refused(pd, [{ k: 'ent.set', id: 1, unset: ['b'] }], 'bad-field');
  refused(pd, [{ k: 'ent.set', id: 1, set: { a: { x: 1 } } }], 'bad-field');
  refused(pd, [{ k: 'ent.set', id: 1, set: { b: { x: 1, y: 'q' } } }], 'bad-field');
  refused(pd, [{ k: 'ent.add', ent: wall(2) }, { k: 'ent.set', id: 2, unset: ['layer'] }], 'bad-field'); // also an element added in the same batch
  pd.apply(pd.check([{ k: 'ent.set', id: 1, unset: ['h'] }])); // an optional field can go
  assert.equal('h' in pd.get(1), false);
});
test('a picture of the right kind goes through x.pics', () => {
  const pd = fresh();
  const png = 'data:image/png;base64,iVBORw0KGgo=';
  pd.apply(pd.check([{ k: 'set', path: ['x', 'pics', 'abcd1234'], val: { image: png, w: 4, h: 4, n: 'план' } }]));
  assert.equal(pd.doc.x.pics.abcd1234.image, png);
});
test('cleanDoc sanitizes a whole project and counts what it fixed', () => {
  const { doc, san } = cleanDoc({ ents: [wall(1), { type: 'wall' }, { id: 3, type: 'wall', a: { x: '12', y: 0 } }], layers: [] });
  assert.equal(doc.ents.length, 2);
  assert.equal(doc.ents[1].a.x, 12);
  assert.equal(san.dropped, 1);
  assert.throws(() => cleanDoc('not json'), e => e.code === 'bad-doc');
  assert.throws(() => cleanDoc('[]'), e => e.code === 'bad-doc');
});
test('touched() names elements and paths', () => {
  assert.deepEqual(ProjectDoc.touched([{ k: 'ent.add', ent: { id: 4 } }, { k: 'ent.set', id: 2 }, { k: 'set', path: ['x', 'pics', 'a'] }]), ['e4', 'e2', 'px.pics']);
});
run(__filename);
