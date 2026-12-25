'use strict';
/* Renders demo films. Needs Node 22+, Chrome or Edge, and ffmpeg.
     node demos/tools/render.js <film> [out folder] [workers]
   1. every clip through the real app (app/index.html), 2. the cut (stage.js), 3. ffmpeg. Clips that are already there are reused; delete <out>/clips after changing one. */
const fs = require('fs'), path = require('path'), cp = require('child_process');
const open = require('./browser.js'), F = require('../films.js'), ST = require('../stage.js'), LOOKS = require('../looks.js');
const name = process.argv[2], OUT = path.resolve(process.argv[3] || 'demos/out'), N = +process.argv[4] || 3, film = F.films[name];
if (!film) { console.error('Films: ' + Object.keys(F.films).join(', ')); process.exit(1); }
const total = ST.length(film);

/* runs inside the app */
async function shoot(name, clip, look) {
  const D = window.DotLab, ext = clip.png ? 'png' : 'jpg', at = (r, q) => (r ? r[0] + (r[1] - r[0]) * q : null), wait = ms => new Promise(r => setTimeout(r, ms));
  window.DotMakeScene.add([{ id: name, label: name, sub: name, kind: 'form', fmt: 'desk', ground: 'night', seed: clip.seed, p: { form: clip.form, ink: clip.ink }, look }]);
  window.DotMakeScene.apply(name); await wait(150);
  const S = D.S, st = S.style, mag = clip.mag || 1, cellOf = () => (st.mode === 'halftone' ? [st.ht, 'cell'] : st.mode === 'ascii' ? [st.ascii, 'cell'] : st.mode === 'mosaic' ? [st.mosaic, 'cell'] : st.mode === 'shapes' ? [st.shapes, 'cell'] : st.mode === 'contour' ? [st.contour, 'cell'] : [st, 'px']);
  S.anim.play = false; S.frame.aspect = '16:9'; S.frame.res = 1920; S.frame.zoom = mag; const [o, k] = cellOf(), base = o[k], posts = [];
  for (let i = 0; i < clip.n; i++) {
    const q = clip.n > 1 ? i / (clip.n - 1) : 0, c = clip.cell ? clip.cell[0] * Math.pow(clip.cell[1] / clip.cell[0], 1 - Math.pow(1 - q, 3)) : base;
    o[k] = (k === 'px' ? Math.max(1, Math.round(c)) : c) * mag; S.make.p.form.zoom = clip.zoom ? at(clip.zoom, q) : 1;
    D.animT = clip.t + i / 30 * clip.v; D.invalidate(); D.step(1);
    const r = D.renderOffscreen(1), cv = D.rtToCanvas(r.out, r.W, r.H), b = await new Promise(z => cv.toBlob(z, ext === 'png' ? 'image/png' : 'image/jpeg', 0.95));
    posts.push(fetch('/out/clips/' + name + '/' + String(i).padStart(4, '0') + '.' + ext, { method: 'POST', body: b }));
  }
  S.frame.zoom = 1; await Promise.all(posts); return clip.n;
}
/* runs inside stage.html */
async function cut(name, from, to) {
  const F = window.DemoFilms, ST = window.DemoStage, film = F.films[name], x = document.getElementById('c').getContext('2d'), cache = new Map();
  await document.fonts.load('40px "PM Display"'); await document.fonts.load('40px "PM Mono"');
  for (let n = from; n < to; n++) {
    const need = ST.needs(film, n, F.clips).map(([k, f]) => k + '/' + String(f).padStart(4, '0') + (F.clips[k].png ? '.png' : '.jpg'));
    for (const k of [...cache.keys()]) if (!need.includes(k)) { cache.get(k).close(); cache.delete(k); }
    await Promise.all(need.map(async k => { if (!cache.has(k)) cache.set(k, await createImageBitmap(await (await fetch('/out/clips/' + k)).blob())); }));
    ST.draw(x, film, n, (k, f) => cache.get(k + '/' + String(Math.min(F.clips[k].n - 1, f)).padStart(4, '0') + (F.clips[k].png ? '.png' : '.jpg')));
    const b = await new Promise(z => x.canvas.toBlob(z, 'image/jpeg', 0.97)); await fetch('/out/' + name + '/' + String(n).padStart(4, '0') + '.jpg', { method: 'POST', body: b });
  }
}
async function ready(b, test) { for (let i = 0; i < 120; i++) { if (await b.run('!!(' + test + ')')) return; await b.wait(250); } throw new Error('The page did not load: ' + test); }
(async () => {
  const T = Date.now(), have = n => { const d = path.join(OUT, 'clips', n); return fs.existsSync(d) && fs.readdirSync(d).length === F.clips[n].n; };
  const jobs = [...new Set(film.cuts.flatMap(c => c[2]))].filter(n => !have(n)); console.log(jobs.length + ' clips to render');
  await Promise.all(Array.from({ length: Math.min(N, jobs.length) }, async () => { const b = await open('app/index.html', OUT); try { await ready(b, 'window.DotLab && window.DotMakeScene && window.DotMakers && window.DotMakers.get("form")'); await b.wait(1500); for (let j; (j = jobs.shift());) await b.run(`(${shoot})(${JSON.stringify(j)},${JSON.stringify(F.clips[j])},${JSON.stringify(LOOKS[F.clips[j].look])})`); } finally { await b.close(); } }));
  console.log('clips done', Math.round((Date.now() - T) / 1000) + ' s');
  fs.rmSync(path.join(OUT, name), { recursive: true, force: true });
  await Promise.all(Array.from({ length: N }, async (_, i) => { const b = await open('demos/stage.html', OUT); try { await ready(b, 'window.DemoStage && window.DemoFilms'); await b.run(`(${cut})(${JSON.stringify(name)},${Math.floor(total * i / N)},${Math.floor(total * (i + 1) / N)})`); } finally { await b.close(); } }));
  const wav = path.join(OUT, name + '.wav'), a = fs.existsSync(wav) ? ['-i', wav, '-c:a', 'aac', '-b:a', '160k', '-shortest'] : [];
  const r = cp.spawnSync('ffmpeg', ['-y', '-v', 'error', '-framerate', '30', '-i', path.join(OUT, name, '%04d.jpg'), ...a, '-c:v', 'libx264', '-threads', '4', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', path.join(OUT, name + '.mp4')], { stdio: 'inherit' });
  console.log(name + '.mp4', total + ' frames', Math.round((Date.now() - T) / 1000) + ' s'); process.exit(r.status || 0);
})().catch(e => { console.error(e); process.exit(1); });
