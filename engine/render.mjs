// node render.mjs edit.js -o out.mp4 [--draft] [--from 2 --to 4] [--still 1.5] [--strip 1.5 [--n 12]]
//   --strip writes consecutive full-rate frames from that time as one image, for judging motion.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { spawn, execFile, execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { once } from 'node:events';
import { chromium } from 'playwright-core';

const HERE = path.dirname(fileURLToPath(import.meta.url)), argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(k); return i < 0 ? d : argv[i + 1]; }, has = k => argv.includes(k);
const edit = path.resolve(argv[0] || 'edit.js'), BASE = path.dirname(edit), out = path.resolve(opt('-o', 'edit.mp4')), CACHE = path.join(BASE, '.cache');
if (!fs.existsSync(edit)) { console.error('no edit file: ' + edit); process.exit(1); }
fs.mkdirSync(CACHE, { recursive: true });
const ff = a => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'inherit'] });
const file = p => { const f = path.resolve(BASE, p); if (!fs.existsSync(f)) throw new Error('missing file: ' + f); return f; };

const run = promisify(execFile), doing = {}; let slots = 4; const queue = [];
const once_ = (key, fn) => doing[key] ??= (async () => { if (!slots) await new Promise(r => queue.push(r)); else slots--; try { return await fn(); } finally { queue.length ? queue.shift()() : slots++; } })();
async function prepareClip({ src, times, matte, pick, need }) {
  const f = file(src), pr = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=r_frame_rate,width,height:format=duration', '-of', 'json', f]));
  const [a, b] = pr.streams[0].r_frame_rate.split('/').map(Number), fps = Math.min(60, a / b), t0 = Math.max(0, Math.min(...times) - .02), t1 = Math.min(Math.max(...times) + .1, +pr.format.duration || 1e9);
  const steps = times.slice(1).map((t, i) => t - times[i]).filter(x => x > .0005), slow = steps.length ? Math.min(...steps) : 1 / 30;
  const rate = slow < .8 / fps ? Math.min(150, Math.max(60, Math.ceil(1 / slow / 30) * 30)) : fps;   // optical-flow slow motion
  const { width: sw, height: sh } = pr.streams[0], k = Math.min(2, Math.max(need[0] / sw, need[1] / sh)), W2 = Math.round(sw * k / 2) * 2, H2 = Math.round(sh * k / 2) * 2;   // only as big as it is shown
  const key = crypto.createHash('md5').update([f, fs.statSync(f).mtimeMs, t0.toFixed(3), t1.toFixed(3), rate, W2, H2].join()).digest('hex').slice(0, 12), dir = path.join(CACHE, key);
  await once_(dir, async () => {
    if (fs.existsSync(dir + '/ok')) return; fs.mkdirSync(dir + '/f', { recursive: true });
    const vf = (rate !== fps ? `minterpolate=fps=${rate}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1:scd=fdiff,` : '') + `scale=${W2}:${H2}:flags=lanczos`;
    await run('ffmpeg', ['-v', 'error', '-y', '-ss', t0, '-t', t1 - t0 + .05, '-i', f, '-an', '-vf', vf, '-fps_mode', rate !== fps ? 'vfr' : 'passthrough', '-q:v', '2', dir + '/f/%05d.jpg'].map(String)); fs.writeFileSync(dir + '/ok', '');
  });
  const n = fs.readdirSync(dir + '/f').length; if (!n) throw new Error(`no frames from ${src} at ${t0}s`);
  const map = times.map(t => Math.min(n - 1, Math.max(0, Math.round((t - t0) * rate)))); let mdir = dir;
  if (matte) {
    mdir = dir + '-m' + (pick ? pick.join('_') : ''); await once_(mdir, async () => {
      if (fs.existsSync(mdir + '/ok')) return;
      fs.mkdirSync(mdir + '/m', { recursive: true }); if (!fs.existsSync(mdir + '/f')) fs.symlinkSync(dir + '/f', mdir + '/f');
      console.error('  ' + src + ' ' + (await run(path.join(HERE, 'matte'), [dir + '/f', mdir + '/m', ...(pick || []).map(String)])).stdout.trim()); fs.writeFileSync(mdir + '/ok', '');
    });
  }
  return { url: '/cache/' + path.basename(mdir), map };
}
function envelope({ audio, dur }) {
  const b = ff(['-ss', String(audio.start || 0), '-t', String(dur), '-i', file(audio.file), '-ac', '1', '-ar', '8000', '-f', 's16le', '-']), s = new Int16Array(b.buffer, b.byteOffset, b.length >> 1), e = [];
  for (let i = 0; i < s.length; i += 40) { let m = 0; for (let j = i; j < i + 40 && j < s.length; j++) m = Math.max(m, Math.abs(s[j])); e.push(m / 32768); } const mx = Math.max(...e, .01); return e.map(x => +(x / mx).toFixed(3));
}
const MIME = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const FACES = [['Montserrat', 'montserrat', 600], ['Montserrat', 'montserrat', 800], ['Inter', 'inter', 500], ['Inter', 'inter', 700], ['Inter', 'inter', 900], ['Anton', 'anton', 400], ['Bebas Neue', 'bebas-neue', 400], ['Permanent Marker', 'permanent-marker', 400], ['Rubik Bubbles', 'rubik-bubbles', 400], ['Chango', 'chango', 400]];
const PAGE = `<!doctype html><meta charset=utf8><style>${FACES.map(([n, p, w]) => `@font-face{font-family:'${n}';font-weight:${w};src:url(/lib/@fontsource/${p}/files/${p}-latin-${w}-normal.woff2)}`).join('')}body{margin:0;background:#000}</style>
<script type=importmap>{"imports":{"three":"/lib/three/build/three.module.js","lyricut":"/engine/engine.js","lyricut/kit":"/engine/kit.js"}}</script><script type=module>window.E=await import('lyricut');window.ready=1</script>`;
const sinks = {};
const srv = http.createServer(async (q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  try {
    if (q.method === 'POST') {
      const parts = []; for await (const c of q) parts.push(c); const body = Buffer.concat(parts);
      if (u.startsWith('/frame/')) { await sinks[u.slice(7)](body); return r.end(); }
      let res; try { res = u === '/clip' ? await prepareClip(JSON.parse(body)) : envelope(JSON.parse(body)); } catch (e) { res = { error: e.message }; } return r.end(JSON.stringify(res));
    }
    if (u === '/') { r.setHeader('content-type', 'text/html'); return r.end(PAGE); }
    const root = u.startsWith('/lib/') ? [path.join(HERE, 'node_modules'), u.slice(5)] : u.startsWith('/engine/') ? [HERE, u.slice(8)] : u.startsWith('/cache/') ? [CACHE, u.slice(7)] : [BASE, u.replace(/^\/p\//, '')];
    const f = path.join(root[0], root[1]); if (path.relative(root[0], f).startsWith('..')) throw 0; r.setHeader('content-type', MIME[path.extname(f).toLowerCase()] || 'application/octet-stream'); r.end(fs.readFileSync(f));
  } catch { r.statusCode = 404; r.end(); }
}).listen(0, '127.0.0.1'); await once(srv, 'listening');

const launch = { headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] };
const px = has('--draft') ? .5 : +opt('--px', 1), browsers = [], tmp = [];
async function worker() {
  const br = await chromium.launch({ channel: 'chrome', ...launch }).catch(() => chromium.launch(launch)); browsers.push(br); const id = browsers.length;
  const pg = await br.newPage(); pg.on('console', m => ['error', 'warning', 'log'].includes(m.type()) && !/GPU stall|404|preserveDrawing/.test(m.text()) && console.error('  [page]', m.text())); pg.on('pageerror', e => console.error('  [page]', e.message));
  await pg.goto(`http://127.0.0.1:${srv.address().port}/`); await pg.waitForFunction('window.ready'); pg.setDefaultTimeout(0);
  const info = await pg.evaluate(([p, e]) => E.init(p, e), [px, '/p/' + path.basename(edit)]);
  return { info, frame: n => pg.evaluate(async ([n, s, id]) => { await E.renderFrame(n, s); await fetch('/frame/' + id, { method: 'POST', body: E.pixels() }); }, [n, has('--draft') ? 10 : 0, id]),
    pipe(args) { const p = spawn('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: ['pipe', 'inherit', 'inherit'] }); sinks[id] = async b => { if (!p.stdin.write(b)) await once(p.stdin, 'drain'); }; return async () => { p.stdin.end(); const [c] = await once(p, 'close'); if (c) throw new Error('ffmpeg failed'); }; } };
}
let code = 0;
try {
  const t = Date.now(), w0 = await worker(), info = w0.info, w = Math.floor(info.W * px), h = Math.floor(info.H * px);
  const total = Math.round(info.dur * info.FPS), raw = ['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-r', String(info.FPS), '-i', '-'];
  if (has('--still') || has('--strip')) {
    const a = Math.round(+opt('--still', opt('--strip')) * info.FPS), k = has('--strip') ? +opt('--n', 12) : 1, end = w0.pipe([...raw, '-vf', k > 1 ? `vflip,scale=480:-1,tile=4x${Math.ceil(k / 4)}:padding=4:color=red` : 'vflip', '-frames:v', '1', out]);
    for (let i = 0; i < k; i++) await w0.frame(Math.min(total - 1, a + i)); await end();
  } else {
    const a = Math.round(+opt('--from', 0) * info.FPS), b = Math.min(total, Math.round(+opt('--to', info.dur) * info.FPS)), d = (b - a) / info.FPS, jobs = Math.max(1, Math.min(+opt('--jobs', 3), Math.ceil((b - a) / 45)));
    const crew = [w0, ...await Promise.all(Array.from({ length: jobs - 1 }, worker))], cuts = Array.from({ length: jobs + 1 }, (_, i) => a + Math.round((b - a) * i / jobs));
    await Promise.all(crew.map(async (c, i) => { const f = path.join(CACHE, `part-${process.pid}-${i}.mp4`); tmp.push(f); c.file = f; const end = c.pipe([...raw, '-vf', 'vflip', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '15', '-pix_fmt', 'yuv420p', f]); for (let n = cuts[i]; n < cuts[i + 1]; n++) await c.frame(n); await end(); }));
    const list = path.join(CACHE, `list-${process.pid}.txt`); tmp.push(list); fs.writeFileSync(list, crew.map(c => `file '${path.basename(c.file)}'`).join('\n'));
    const A = info.audio, args = ['-f', 'concat', '-safe', '0', '-i', list], ch = [], lab = []; let i = 1;
    if (A) { args.push('-ss', (A.start || 0) + a / info.FPS, '-t', d, '-i', file(A.file)); ch.push(`[${i}:a]volume=${A.gain ?? 1},afade=t=out:st=${Math.max(0, d - (A.fade ?? .4))}:d=${A.fade ?? .4}[a${i}]`); lab.push(`[a${i++}]`); }
    for (const s of info.sfx) if (s.at * info.FPS >= a && s.at * info.FPS < b) { const ms = Math.round((s.at - a / info.FPS) * 1000); args.push('-ss', s.in || 0, '-t', s.dur || 2, '-i', file(s.src)); ch.push(`[${i}:a]volume=${s.gain ?? 1},adelay=${ms}|${ms}[a${i}]`); lab.push(`[a${i++}]`); }
    if (lab.length) ch.push(`${lab.join('')}amix=inputs=${lab.length}:duration=longest:normalize=0,alimiter=limit=.95[a]`);
    ff([...args, ...(lab.length ? ['-filter_complex', ch.join(';'), '-map', '0:v', '-map', '[a]', '-c:a', 'aac', '-b:a', '192k'] : []), '-c:v', 'copy', '-t', d, '-movflags', '+faststart', out].map(String));
  }
  console.log(`${out}  ${w}x${h}  rendered in ${((Date.now() - t) / 1000).toFixed(1)}s`);
} catch (e) { console.error(e.message); code = 1; } finally { await Promise.all(browsers.map(b => b.close())); tmp.forEach(f => fs.rmSync(f, { force: true })); srv.close(); }
process.exit(code);
