'use strict';
/* Small helper: serves the repository, opens it in a headless Chrome or Edge of its own and runs code in the page. No packages.
   Browser path: environment variable BROWSER, otherwise the usual places. POST /out/<file> writes into the output folder. */
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const wait = ms => new Promise(r => setTimeout(r, ms));
const findBrowser = () => [process.env.BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && fs.existsSync(p));
module.exports = async function open(page, out) {
  const inside = (base, p) => { const f = path.resolve(base, '.' + path.posix.normalize('/' + p)); return f === base || f.startsWith(base + path.sep) ? f : null; };
  const srv = http.createServer((q, s) => {
    const u = decodeURIComponent(q.url.split('?')[0]), isOut = u.startsWith('/out/'), f = isOut ? inside(out, u.slice(4)) : inside(ROOT, u);
    if (!f) { s.writeHead(403); return s.end(); }
    if (q.method === 'POST' && isOut) { fs.mkdirSync(path.dirname(f), { recursive: true }); q.pipe(fs.createWriteStream(f)).on('finish', () => s.end('ok')); return; }
    fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); s.end(e ? '' : d); });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port, prof = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-demo-')), exe = findBrowser();
  if (!exe) throw new Error('No Chrome or Edge found. Set BROWSER to its path.');
  const child = cp.spawn(exe, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + prof, '--no-first-run', '--window-size=1280,800', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []), `http://127.0.0.1:${port}/${page}`], { stdio: 'ignore' });
  const close = async () => { if (process.platform === 'win32') cp.spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); else child.kill(); await wait(500); try { fs.rmSync(prof, { recursive: true, force: true }); } catch (e) { /* the browser may still hold a file */ } srv.close(); };
  try {
    let target = null;
    for (let i = 0; i < 80 && !target; i++) { await wait(250); try { const dbg = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0]; target = (await (await fetch(`http://127.0.0.1:${dbg}/json`)).json()).find(x => x.type === 'page' && x.url.includes(':' + port)); } catch (e) { /* not up yet */ } }
    if (!target) throw new Error('The browser did not start.');
    const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
    let id = 0; const open = new Map(); ws.onmessage = m => { const d = JSON.parse(m.data); if (open.has(d.id)) { open.get(d.id)(d); open.delete(d.id); } };
    const run = async expression => { const d = await new Promise(r => { open.set(++id, r); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); }); if (d.error || d.result.exceptionDetails) throw new Error(JSON.stringify(d.error || d.result.exceptionDetails).slice(0, 800)); return d.result.result.value; };
    return { run, close, wait };
  } catch (e) { await close(); throw e; }
};
