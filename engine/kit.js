// Ready-made lyricut moments built on engine.js. Each takes the shot `s`, adds its layers, and returns { update(t), ... }.
import * as X from 'lyricut';
const { THREE, W, H, clamp, lerp, prog, ease, kf, wiggle, plane, draw, tex, canvas, icon, image, type, shadow, solid, fontAt, rand } = X;

/** Average a function of time over a window: turns keyframed corners into one continuous curved move. */
export const smooth = (fn, t, win = .3, n = 14) => { let a = null; for (let i = 0; i < n; i++) { const v = fn(t + (i / (n - 1) - .5) * win); a = a ? a.map((x, j) => x + v[j]) : [...v]; } return a.map(x => x / n); };
/** Scale of something that hits: huge on the beat, settled within dur. */
export const hit = (t, at, from = 4, dur = .32) => (at = X.snap(at), t < at) ? 0 : lerp(from, 1, ease.expoOut(prog(t, at, dur)));
/** 1 for `len` seconds from each beat, else 0: white silhouette strobes. */
export const strobe = (t, beats, len = .034) => beats.map(X.snap).some(b => t >= b && t < b + len) ? 1 : 0;
/** Decaying 1 -> 0 kick after each beat: for zoom, shake, exposure. */
export const pulse = (t, beats, d = .35) => { let v = 0; for (const b of beats.map(X.snap)) if (t >= b && t < b + d) v = Math.max(v, (1 - (t - b) / d) ** 3); return v; };

const T = (g, s, x, y, size, color, font = 'ui', align = 'left') => { g.font = fontAt(font, size); g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(s, x, y); return g.measureText(s).width; };
const RR = (g, x, y, w, h, r, fill, stroke, lw = 2) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); } };
const icons = (names, color, sw) => Promise.all(names.map(n => icon(n, color, sw)));
const avatarOn = (g, img, x, y, r) => { g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip(); if (img) { const k = 2 * r / Math.min(img.width, img.height); g.drawImage(img, x - img.width * k / 2, y - img.height * k * .4 - r * .2, img.width * k, img.height * k); } else { g.fillStyle = '#31455f'; g.fillRect(x - r, y - r, 2 * r, 2 * r); } g.restore(); };

/**
 * Music-app lyric view. lines: [{ words:[[w,t,end]] }, ...]; the line being sung types on while the camera chases it.
 * behind: layers to sit between the blurred lines and the live one (props). Give a line before and after for the blurred neighbours.
 */
export async function lyricScreen(s, { lines, bg = '#541f22', title = '', artist = '', art = null, size = 104, behind = [], tilt = [.10, -.13] }) {
  s.add(solid(bg).at(0, 0, -400));
  const vg = draw(W * 1.6, H * 1.6, (g, w, h) => { const r = g.createRadialGradient(w / 2, h / 2, h * .1, w / 2, h / 2, h * .75); r.addColorStop(0, 'rgba(255,255,255,.03)'); r.addColorStop(1, 'rgba(0,0,0,.42)'); g.fillStyle = r; g.fillRect(0, 0, w, h); }, { res: .5 }); s.add(vg.at(0, 0, -200));
  const G = new THREE.Group(), step = size * 1.72, F = fontAt('gotham', size), g0 = canvas(2, 2).getContext('2d'); g0.font = F; s.add(G);
  const near = lines.map((l, i) => { const str = l.words.map(w => w[0]).join(' '), w = g0.measureText(str).width + size * 1.6; const mk = b => { const m = draw(w, size * 2, g => { g.filter = `blur(${b}px)`; T(g, str, size * .8, size * 1.32, size, '#fff', 'gotham'); }, { res: 1.2 }); m.at(w / 2 - size * .8, -i * step, 0); G.add(m); return m; }; return mk(size * .085); });
  behind.forEach(b => G.add(b));
  const live = lines.map((l, i) => { const m = type(l.words, { font: 'gotham', size, align: 'left', shadow: .55 }); m.position.set(0, -i * step, 26); G.add(m); return m; });
  const [ph, pp, pn, ps, pr, mic, list, vol, max, home, srch, bell, box] = await icons(['shuffle', 'skip-back', 'skip-forward', 'repeat', 'heart', 'mic-vocal', 'list-music', 'volume-2', 'maximize-2', 'house', 'search', 'bell', 'archive'], '#c9c9c9', 2);
  const cover = art && await image(art), bar = 46, foot = 74;
  const hud = draw(W * 1.4, H * 1.4, (g, w, h) => {
    const ox = W * .2, oy = H * .2; g.fillStyle = '#060606'; g.fillRect(0, 0, w, oy + bar); g.fillRect(0, h - oy - foot, w, foot + oy); g.translate(ox, oy);
    g.drawImage(home, W * .285, 11, 24, 24); RR(g, W * .325, 6, W * .33, 34, 17, '#232323'); g.drawImage(srch, W * .335, 13, 20, 20); T(g, 'What do you want to play?', W * .365, 29, 16, '#a9a9a9'); g.drawImage(box, W * .625, 13, 20, 20);
    RR(g, W * .74, 9, 128, 28, 14, '#fff'); T(g, 'Explore more', W * .74 + 64, 28, 14, '#000', 'uiBold', 'center'); g.drawImage(bell, W * .9, 12, 22, 22); g.fillStyle = '#b4552d'; g.beginPath(); g.arc(W * .955, 23, 14, 0, 7); g.fill();
    const y = H - foot; if (cover) g.drawImage(cover, 14, y + 12, 50, 50); else RR(g, 14, y + 12, 50, 50, 4, '#7a3034'); T(g, title, 76, y + 34, 15, '#fff', 'uiBold'); T(g, artist, 76, y + 54, 13, '#a5a5a5');
    const cx = W / 2; g.beginPath(); g.fillStyle = '#fff'; g.arc(cx, y + 26, 17, 0, 7); g.fill(); g.fillStyle = '#000'; g.fillRect(cx - 6, y + 19, 4, 14); g.fillRect(cx + 2, y + 19, 4, 14);
    [[ph, -92], [pp, -52], [pn, 32], [ps, 72]].forEach(([i, x]) => g.drawImage(i, cx + x, y + 16, 20, 20)); RR(g, cx - 210, y + 55, 420, 4, 2, '#4a4a4a'); RR(g, cx - 210, y + 55, 150, 4, 2, '#fff'); T(g, '0:42', cx - 222, y + 61, 12, '#a5a5a5', 'ui', 'right'); T(g, '2:58', cx + 222, y + 61, 12, '#a5a5a5');
    [mic, list, vol].forEach((i, k) => g.drawImage(i, W - 236 + k * 36, y + 28, 20, 20)); RR(g, W - 128, y + 37, 76, 4, 2, '#fff'); g.drawImage(max, W - 40, y + 29, 18, 18);
  }); s.add(hud.at(0, 0, 0)); s.camera.position.z = s.camZ * 1.13;
  const start = lines.map(l => l.words[0][1]);
  const aim = t => { const i = Math.max(0, start.findLastIndex(x => t >= x - .06)); return [Math.max(live[i].cursor(t), size * 2.2), -i * step]; };
  return { group: G, live, hud, update(t) {
    const cur = Math.max(0, start.findLastIndex(x => t >= x)); live.forEach((m, i) => { m.visible = i === cur; m.update(t); }); near.forEach((m, i) => m.set('opacity', i === cur ? 0 : .62));
    const [x, y] = smooth(aim, t, .34), k = prog(t, s.start, s.dur), z = lerp(1.0, 1.16, k), r = lerp(tilt[0], tilt[1], ease.sine(k));
    G.scale.setScalar(z); G.rotation.set(wiggle(t, 2, .5) * .05, lerp(-.16, .2, k), r); const c = Math.cos(r), sn = Math.sin(r), px = x - W * .17, py = y; G.position.set(-(px * c - py * sn) * z, -(px * sn + py * c) * z, 0);
    return { bulge: .16, vignette: .2 };
  } };
}

/**
 * The picture you're watching turns out to be inside a post; the caption types on and the camera sweeps into it.
 * media: footage()/picture layer sized w x h (use W*.92 x H*.92 so the opening frame matches the previous full-frame shot).
 */
export async function postScreen(s, { media, words, name = 'you', handle = 'you', avatar = null, highlight = null, highlightColor = '#d9a878', overlay = [] }) {
  const mw = media.w, mh = media.h, PW = 3000, PH = mh + 1500, X0 = -mw / 2, top = mh / 2, cap = top + 62, av = avatar && await image(avatar);
  const nav = await icons(['house', 'search', 'bell', 'mail', 'list', 'bookmark', 'users', 'user', 'circle-ellipsis'], '#e7e9ea', 2), tool = await icons(['image', 'clapperboard', 'list-checks', 'smile', 'calendar-clock', 'map-pin'], '#1d9bf0', 2), [globe] = await icons(['globe'], '#1d9bf0', 2.4), [mag] = await icons(['search'], '#71767b', 2.4);
  s.add(solid('#000', 9000, 9000).at(0, 0, -5));
  s.add(draw(PW, PH, g => {
    const Y = y => PH / 2 - y, L = PW / 2 + X0 - 118, R = PW / 2 - X0 + 50; g.strokeStyle = '#2f3336'; g.lineWidth = 2; g.beginPath(); g.moveTo(L, 0); g.lineTo(L, PH); g.moveTo(R, 0); g.lineTo(R, PH); g.moveTo(L, Y(cap + 100)); g.lineTo(R, Y(cap + 100)); g.moveTo(L, Y(-top - 160)); g.lineTo(R, Y(-top - 160)); g.stroke();
    T(g, 'For you', L + (R - L) * .25, Y(cap + 130), 32, '#e7e9ea', 'uiBold', 'center'); RR(g, L + (R - L) * .25 - 60, Y(cap + 106), 120, 7, 3, '#1d9bf0'); T(g, 'Following', L + (R - L) * .75, Y(cap + 130), 32, '#71767b', 'ui', 'center');
    avatarOn(g, av, PW / 2 + X0 - 58, Y(cap + 14), 40);
    T(g, name, PW / 2 + X0, Y(cap + 46), 25, '#e7e9ea', 'uiBold'); g.font = fontAt('uiBold', 25); T(g, '@' + handle, PW / 2 + X0 + g.measureText(name).width + 10, Y(cap + 46), 22, '#71767b');
    g.drawImage(globe, PW / 2 + X0, Y(-top - 24), 26, 26); T(g, 'Everyone can reply', PW / 2 + X0 + 36, Y(-top - 46), 24, '#1d9bf0', 'uiBold'); tool.forEach((i, k) => g.drawImage(i, PW / 2 + X0 + k * 58, Y(-top - 92), 34, 34)); RR(g, R - 170, Y(-top - 82), 130, 56, 28, '#787a7a'); T(g, 'Post', R - 105, Y(-top - 119), 26, '#0f1419', 'uiBold', 'center');
    ['Home', 'Explore', 'Notifications', 'Messages', 'Lists', 'Bookmarks', 'Communities', 'Profile', 'More'].forEach((n, k) => { g.drawImage(nav[k], L - 370, Y(cap + 60) + k * 88, 42, 42); T(g, n, L - 306, Y(cap + 60) + 33 + k * 88, 31, '#e7e9ea', k ? 'ui' : 'uiBold'); });
    RR(g, R + 40, Y(cap + 145), 520, 66, 33, '#202327'); g.drawImage(mag, R + 64, Y(cap + 128), 32, 32); T(g, 'Search', R + 112, Y(cap + 102), 26, '#71767b');
    RR(g, R + 40, Y(cap + 40), 520, 250, 26, null, '#2f3336'); T(g, 'Subscribe', R + 66, Y(cap - 10), 32, '#e7e9ea', 'uiBold'); T(g, 'Unlock new features and more', R + 66, Y(cap - 56), 24, '#e7e9ea'); RR(g, R + 66, Y(cap - 100), 170, 56, 28, '#1d9bf0'); T(g, 'Subscribe', R + 151, Y(cap - 136), 24, '#fff', 'uiBold', 'center');
    RR(g, R + 40, Y(cap - 236), 520, 760, 26, null, '#2f3336'); T(g, "What's happening", R + 66, Y(cap - 290), 32, '#e7e9ea', 'uiBold'); [['Sports · Trending', '#GameNight', '182K posts'], ['Trending', 'Tip-off', '41.2K posts'], ['Music · Trending', 'New edit', '96.8K posts'], ['Trending', '#Highlights', '12.4K posts'], ['Only on here', 'Buzzer beater', '7,310 posts']].forEach((q, k) => { const y = Y(cap - 350) + k * 118; T(g, q[0], R + 66, y, 20, '#71767b'); T(g, q[1], R + 66, y + 32, 27, '#e7e9ea', 'uiBold'); T(g, q[2], R + 66, y + 62, 20, '#71767b'); });
  }, { res: 1.35 }).at(0, 0, -1));
  const layers = [media.bg || media, media.subject].filter(Boolean); layers.forEach(l => { l.set('radius', 30); s.add(l); }); overlay.forEach(o => s.add(o));
  const hi = highlight ? words.findIndex(w => w[0] === highlight) : -1, F = fontAt('helv', 44), g0 = canvas(2, 2).getContext('2d'); g0.font = F; let box;
  if (hi >= 0) { const pre = words.slice(0, hi).map(w => w[0]).join(' ') + ' ', x = g0.measureText(pre).width - pre.length * .88, w = g0.measureText(highlight).width; box = s.add(plane(null, w + 18, 56, { tint: highlightColor, radius: 9 })); box.x0 = X0 + x - 9; }
  const text = type(words, { font: 'helv', size: 44, align: 'left', shadow: 0 }); text.position.set(X0, cap - 18, 0); s.add(text);
  const t0 = words[0][1], fz = s.camZ, full = Math.min(mw / W, mh / H);
  const path = t => { const hx = X0 + text.cursor(t); return kf(t, [[s.start, [0, 0, fz * full]], [Math.max(s.start + .34, t0 - .08), [0, 24, fz * 1.12], ease.inOut], [Math.max(s.start + .75, t0 + .4), [hx, cap - 60, fz * .66], ease.inOut], [s.end, [hx + 20, cap - 40, fz * .5], ease.linear]]); };
  return { text, update(t) {
    const [x, y, z] = smooth(path, t, .36), k = prog(t, s.start, .5), a = clamp(ease.inOut(k)); s.camera.position.set(x, y, z); s.camera.rotation.set(0, 0, 0);
    s.scene.rotation.set(wiggle(t, 1, .5) * .04 * a, (.1 + wiggle(t, 5, .5) * .05) * -a, lerp(0, .035, a) - .05 * prog(t, s.start + .5, s.dur)); text.update(t);
    if (box) { const q = ease.expoOut(prog(t, words[hi][1] - .03, .28)); box.visible = q > 0; box.scale.x = Math.max(.001, box.w * q); box.position.set(box.x0 + box.w * q / 2, cap - 16, 0); }
    return { bulge: .16 * a, edge: 0 };
  } };
}

/** Image board: tiles spring in, a search types, the board swings in 3D, then the camera dives into tile `into`. */
export async function pinScreen(s, { tiles, search = '', into = 1, diveAt, avatar = null }) {
  // tile slots: [x, y, w, h] on a 1500 x 1300 board, y down. Make each tile layer that size.
  const B = pinScreen.slots, sx = x => x - 620, sy = y => 470 - y; s.add(solid('#fdfdfd', 9000, 9000).at(0, 0, -30));
  const ic = await icons(['house', 'compass', 'square-plus', 'bell', 'message-circle-more'], '#111', 2.2), [mg] = await icons(['search'], '#767676', 2.4), [st] = await icons(['settings'], '#111', 2.2), av = avatar && await image(avatar);
  const rail = draw(110, 1200, g => { g.fillStyle = '#d9203f'; g.beginPath(); g.arc(50, 44, 24, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.arc(50, 41, 9, 0, 7); g.moveTo(48, 40); g.lineTo(43, 62); g.stroke(); ic.forEach((i, k) => g.drawImage(i, 28, 118 + k * 92, 44, 44)); g.fillStyle = '#e60023'; g.beginPath(); g.arc(72, 394, 15, 0, 7); g.fill(); T(g, '45', 72, 400, 15, '#fff', 'uiBold', 'center'); g.drawImage(st, 28, 700, 44, 44); }); s.add(rail.at(sx(-50), sy(560), 0));
  s.add(draw(1500, 84, g => { RR(g, 0, 8, 1330, 66, 24, '#f1f1ef'); g.drawImage(mg, 24, 26, 30, 30); avatarOn(g, av, 1400, 41, 28); }).at(sx(750), sy(-52), 0));
  const q = type(search, { font: 'ui', size: 32, align: 'left', color: '#333', shadow: 0, at: s.start + .22, stagger: .035, wordGap: .16 }); q.position.set(sx(74), sy(-52), 1); s.add(q);
  const cards = tiles.map((m, i) => { const [x, y, w, h] = B[i], L = m.bg || m, sh = shadow(w, h, { blur: 26, opacity: .38, radius: 30 }); L.set('radius', 30); const G = new THREE.Group(); sh.position.set(0, -14, -14); G.add(sh, L); G.position.set(sx(x + w / 2), sy(y + h / 2), 0); G.c = [G.position.x, G.position.y, w, h]; s.add(G); return G; });
  const fz = s.camZ, dive = diveAt ?? s.end - .62, [tx, ty, tw, th] = cards[into].c, near = fz * Math.max(tw / W, th / H) ** 1 * Math.min(1, (tw / th) / (W / H) > 1 ? (W / H) / (tw / th) : (tw / th) / (W / H));
  const path = t => kf(t, [[s.start, [sx(500), sy(330), fz * 1.35]], [s.start + .5, [sx(500), sy(330), fz * 1.0], ease.expoOut], [dive, [sx(460), sy(330), fz * .88], ease.linear], [s.end - .06, [tx, ty, near], ease.inOut], [s.end + 1, [tx, ty, near * .995], ease.linear]]);
  return { cards, update(t) {
    const [x, y, z] = smooth(path, t, .22), flat = 1 - ease.inOut(prog(t, dive, s.end - .06 - dive)); s.camera.position.set(x, y, z);
    s.scene.rotation.set(.05 * flat, lerp(.2, -.16, prog(t, s.start, s.dur)) * flat, (.05 - .07 * prog(t, s.start, s.dur)) * flat);
    cards.forEach((c, i) => { const k = prog(t, s.start - .12 + i * .07, .42), e = ease.back(k); c.visible = k > 0; c.scale.setScalar(Math.max(.01, e)); c.position.z = (1 - ease.out(k)) * 500; c.rotation.z = (1 - e) * (i % 2 ? .3 : -.3); }); q.update(t);
    return { bulge: .10 * flat, grain: .012, vignette: .06, bloom: .08, ca: .0006 };
  } };
}
pinScreen.slots = [[0, 10, 560, 560], [590, 10, 520, 390], [590, 430, 520, 560], [0, 600, 560, 420], [1140, 10, 420, 620]];

/** Kyrie card: tumbles toward the lens onto a pale board, settles level, keeps growing. */
export function cardMove(s, layer, { from = [-.5, .9, -.55], grow = .1, dur = .7, radius = 30, board = '#ebeae6' } = {}) {
  s.add(solid(board, 9000, 9000).at(0, 0, -900)); const v = draw(W * 1.4, H * 1.4, (g, w, h) => { const r = g.createRadialGradient(w / 2, h / 2, h * .2, w / 2, h / 2, h * .8); r.addColorStop(0, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(60,60,60,.28)'); g.fillStyle = r; g.fillRect(0, 0, w, h); }, { res: .5 }); s.add(v.at(0, 0, -20));
  const L = layer.bg || layer, G = new THREE.Group(), sh = shadow(L.w, L.h, { blur: 46, opacity: .45, radius }); sh.position.set(14, -30, -40); L.set('radius', radius); G.add(sh, L); if (layer.subject) G.add(layer.subject); s.add(G);
  return { group: G, update(t) { const e = 1 - ease.expoOut(prog(t, s.start, dur)); G.rotation.set(from[0] * e + wiggle(t, 1, .6) * .03, from[1] * e + wiggle(t, 2, .6) * .05, from[2] * e + wiggle(t, 3, .5) * .012); G.position.set(0, -60 * e, -1500 * e); G.scale.setScalar(1 + grow * prog(t, s.start, s.dur)); return { bulge: .14, edge: 10, vignette: .12, bloom: .15 }; } };
}

/** Always-on overlay pieces. Use inside edit.hud. */
export function audioLine({ y = H / 2 - 44, width = W * .34, amp = 46 } = {}) {
  const c = canvas(width * 2, 240), g = c.getContext('2d'), tx = tex(c), m = plane(tx, width, 120).at(0, y); let last = -1;
  m.update = t => { const n = Math.floor(t * 30); if (n === last) return; last = n; g.clearRect(0, 0, c.width, 240); g.beginPath(); for (let i = 0; i <= 64; i++) { const a = X.level(t - i * .012) ** 1.5 * Math.exp(-(((i - 15) / 11) ** 2)); const yy = 190 - a * amp * 2.6 * (.35 + .65 * rand(i * 3 + n)); i ? g.lineTo(i / 64 * c.width, yy) : g.moveTo(0, yy); } g.strokeStyle = '#fff'; g.lineWidth = 4; g.lineJoin = 'round'; g.shadowColor = '#fff'; g.shadowBlur = 8; g.stroke(); tx.needsUpdate = true; };
  return m;
}
export async function nowPlaying({ title, artist, art }) {
  const im = art && await image(art);
  return draw(320, 76, g => { g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 8; if (im) g.drawImage(im, 4, 6, 62, 62); else RR(g, 4, 6, 62, 62, 4, '#1c34c9'); T(g, artist, 78, 34, 17, '#fff', 'uiBold'); T(g, title, 78, 57, 16, 'rgba(255,255,255,.85)'); }).at(-W / 2 + 184, -H / 2 + 62);
}
export const handleTag = h => draw(300, 40, g => { g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 6; T(g, '@' + h, 290, 28, 21, 'rgba(255,255,255,.9)', 'uiBold', 'right'); }).at(W / 2 - 176, -H / 2 + 34);
/** Quiet black sign-off. lines: [[text, at, until]] */
export function signOff(s, lines, size = 40) { const L = lines.map(([x, a, b]) => { const m = type(x, { font: 'helv', size, at: a, stagger: .018, wordGap: .07, shadow: 0, glow: .8, recenter: false }); m.r = [a, b ?? 1e9]; s.add(m); return m; }); return { update(t) { L.forEach(m => { m.visible = t >= m.r[0] && t < m.r[1]; m.update(t); }); return { bulge: 0, vignette: 0, grain: .02, bloom: .5 }; } }; }
