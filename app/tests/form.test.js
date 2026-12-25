'use strict';
/* Generator "Form" (makeform.js) and its scenes (makescene25.js). Without WebGL the 2D fallback is drawn, the loop rules are the same. */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const M = require('../makers.js'), F = require('../makeform.js'), SC = require('../makescene.js'), S = require('../makescene25.js'), D = require('../data.js').DotData;

const shot = (t, p) => {
  const log = [], ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : (...a) => { log.push(k + ':' + a.map(v => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v))); return /Gradient$/.test(k) ? { addColorStop: (q, c) => log.push(q + c) } : undefined; }), set: (o, k, v) => { o[k] = v; return true; } });
  const d = M.get('form'), q = M.norm('form', p); d.draw(ctx, d.build(q, 3, 1600, 1000), q, 1600, 1000, t); return log.join('|');
};
test('form: registered, four controls, seamless loop', () => {
  const d = M.get('form'); assert.ok(d); assert.strictEqual(d.params.filter(q => !q.hidden).length, 4); assert.ok(M.isLive('form', {}));
  for (const p of [{}, { tempo: 'fast' }, { ink: 'candy', zoom: 2 }]) { assert.strictEqual(shot(0, p), shot(8, p)); assert.strictEqual(shot(0, p), shot(-8, p)); assert.notStrictEqual(shot(0, p), shot(2, p)); }
});
test('form: every body has its own branch in the shader', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'makeform.js'), 'utf8');
  F.FORMS.forEach((f, i) => assert.ok(src.includes(' if(F==' + i + ')'), f[0]));
  assert.strictEqual(new Set(F.FORMS.map(f => f[0])).size, F.FORMS.length);
});
test('form: scenes are valid', () => {
  assert.strictEqual(new Set(S.SCENES.map(s => s.id)).size, S.SCENES.length);
  S.SCENES.forEach(s => {
    assert.ok(SC.getAny(s.id), s.id); assert.match(s.id, /^[a-z0-9-]{1,40}$/); assert.ok(F.FORMS.some(f => f[0] === s.p.form), s.id); assert.deepStrictEqual(M.norm('form', s.p).form, s.p.form);
    const st = s.look.style; if (st.mode === 'ascii') assert.ok(D.CHARSETS.some(c => c[0] === st.ascii.set), s.id);
  });
});
