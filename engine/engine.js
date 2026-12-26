// lyricut engine: 2.5D layers + camera + sub-frame motion blur, in three.js.
// World units are design pixels (frame is 1080 wide), origin centre, y up, z toward the viewer.
import * as THREE from 'three';
THREE.ColorManagement.enabled = false;

// ------------------------------------------------------------------ maths
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const prog = (t, t0, d) => clamp((t - t0) / d);
export const ease = {
  linear: k => k,
  in: k => k * k * k, out: k => 1 - (1 - k) ** 3,
  inOut: k => k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2,
  expoIn: k => k <= 0 ? 0 : 2 ** (10 * k - 10), expoOut: k => k >= 1 ? 1 : 1 - 2 ** (-10 * k),
  expoInOut: k => k <= 0 ? 0 : k >= 1 ? 1 : k < .5 ? 2 ** (20 * k - 10) / 2 : (2 - 2 ** (-20 * k + 10)) / 2,
  back: k => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2,
  sine: k => .5 - Math.cos(Math.PI * k) / 2,
};
/** Keyframes: kf(t, [[time, value, easeIntoThisKey], ...]); values are numbers or arrays. */
export function kf(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) {
    const [a, va] = keys[i - 1], [b, vb, e = ease.inOut] = keys[i], k = e((t - a) / (b - a));
    return Array.isArray(va) ? va.map((v, j) => lerp(v, vb[j], k)) : lerp(va, vb, k);
  }
  return keys[keys.length - 1][1];
}
/** Smooth hand-held noise, roughly -1..1. */
export const wiggle = (t, seed = 0, f = 1) =>
  (Math.sin(t * f * 2.1 + seed * 12.9) + Math.sin(t * f * 3.7 + seed * 4.1) * .6 + Math.sin(t * f * 6.3 + seed * 7.7) * .25) / 1.85;
/** Start of the frame nearest t, so a hit is never smeared across two frames. */
export const snap = t => (Math.round(t * FPS) - .34) / FPS;
export const rand = s => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const col = c => new THREE.Color(c);

// ------------------------------------------------------------------ setup
export let W = 1080, H = 810, FPS = 30;
let renderer, cam, quadCam, quadScene, quad, RT = {}, PX = 1;
const FOV = 38;
const camZ = () => H / 2 / Math.tan(FOV * Math.PI / 360);

const VS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const FSV = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

// ------------------------------------------------------------------ layers
const LAYER_FS = `
varying vec2 vUv; uniform sampler2D map, matte; uniform vec4 crop; uniform vec2 size, texel;
uniform float opacity, radius, useMatte, white, outline, sat, contrast, exposure, sharpen, feather, blurMix, useBlur, light;
uniform vec3 tint, lift, gain, outlineColor; uniform sampler2D blurMap;
float mt(vec2 u){ return smoothstep(.25,.75,texture2D(matte,u).r); }
void main(){
  vec2 u = crop.xy + vUv*crop.zw;
  vec4 c = texture2D(map,u);
  if(useBlur>.5) c = mix(c, texture2D(blurMap,u), blurMix);
  if(sharpen>0.){ vec3 b = (texture2D(map,u+vec2(texel.x,0.)).rgb+texture2D(map,u-vec2(texel.x,0.)).rgb+texture2D(map,u+vec2(0.,texel.y)).rgb+texture2D(map,u-vec2(0.,texel.y)).rgb)*.25;
    c.rgb += (c.rgb-b)*sharpen; }
  c.rgb = max(c.rgb,0.)*exposure;
  float l = dot(c.rgb, vec3(.299,.587,.114));
  c.rgb = mix(vec3(l), c.rgb, sat);
  c.rgb = (c.rgb-.5)*contrast+.5;
  l = clamp(dot(c.rgb, vec3(.299,.587,.114)),0.,1.);
  c.rgb += lift*(1.-l)*(1.-l) + gain*l*l;
  c.rgb = clamp(c.rgb*tint,0.,1.);
  float a = c.a;
  if(useMatte>.5){ a *= mt(u);
    if(outline>0.){ float o=0.; for(int i=0;i<20;i++){ float th=float(i)*.31416; vec2 d=vec2(cos(th),sin(th))*texel*outline; o=max(o,max(mt(u+d),mt(u+d*.55))); }
      c.rgb = mix(outlineColor, c.rgb, a); a = max(a,o); } }
  c.rgb = mix(c.rgb, vec3(1.), white);
  if(radius>0.){ vec2 p=abs(vUv-.5)*size-(size*.5-radius); float d=length(max(p,0.))-radius; a*=1.-smoothstep(-1.,1.,d); }
  if(feather>0.){ vec2 e=min(vUv,1.-vUv)*size; a*=smoothstep(0.,feather,min(e.x,e.y)); }
  c.rgb *= light;
  gl_FragColor = vec4(c.rgb, a*opacity);
}`;
const BLANK = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); BLANK.needsUpdate = true;

export function material(tex, w, h) {
  return new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: LAYER_FS, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    uniforms: {
      map: { value: tex || BLANK }, matte: { value: BLANK }, blurMap: { value: BLANK }, crop: { value: new THREE.Vector4(0, 0, 1, 1) },
      size: { value: new THREE.Vector2(w, h) }, texel: { value: new THREE.Vector2(1 / 1000, 1 / 1000) },
      opacity: { value: 1 }, radius: { value: 0 }, useMatte: { value: 0 }, white: { value: 0 }, outline: { value: 0 }, sat: { value: 1 }, contrast: { value: 1 },
      exposure: { value: 1 }, sharpen: { value: 0 }, feather: { value: 0 }, blurMix: { value: 0 }, useBlur: { value: 0 }, light: { value: 1 },
      tint: { value: col('#fff') }, lift: { value: new THREE.Vector3() }, gain: { value: new THREE.Vector3() }, outlineColor: { value: col('#fff') },
    },
  });
}
/** A flat layer. set(name, value) writes a shader value: opacity, radius, exposure, sat, contrast, white, outline... */
export function plane(tex, w, h, opts = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, opts.seg || 1, opts.seg || 1), material(tex, w, h));
  m.scale.set(w, h, 1); 
  m.set = (k, v) => { const u = m.material.uniforms[k]; if (u.value?.isColor) u.value.set(v); else if (u.value?.isVector3) u.value.set(...v); else u.value = v; return m; };
  m.at = (x, y, z = 0) => { m.position.set(x, y, z); return m; };
  m.w = w; m.h = h; m.zoom = s => { m.scale.set(w * s, h * s, 1); return m; };
  for (const [k, v] of Object.entries(opts)) if (m.material.uniforms[k]) m.set(k, v);
  return m;
}
export const solid = (color, w = W * 3, h = H * 3) => plane(null, w, h, { tint: color });
/** Blurred drop shadow for a w x h card. Add it before the card and move both together. */
export function shadow(w, h, { blur = 40, opacity = .5, radius = 20 } = {}) {
  const p = blur * 2, k = .25, c = canvas((w + p * 2) * k, (h + p * 2) * k), g = c.getContext('2d');
  g.filter = `blur(${blur * k}px)`; g.fillStyle = '#000'; g.beginPath(); g.roundRect(p * k, p * k, w * k, h * k, radius * k); g.fill();
  return plane(tex(c), w + p * 2, h + p * 2, { opacity });
}
export const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(2, Math.ceil(w)), height: Math.max(2, Math.ceil(h)) });
export function tex(src) {
  const t = src.isTexture ? src : new THREE.CanvasTexture(src);
  t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; return t;
}
/** Draw with 2D canvas at 2x and get a layer back: draw(w, h, g => {...}) */
export function draw(w, h, fn, opts = {}) {
  const k = opts.res || 2, c = canvas(w * k, h * k), g = c.getContext('2d'); g.scale(k, k); fn(g, w, h); return plane(tex(c), w, h, opts);
}

// ------------------------------------------------------------------ images, icons, video
const loads = [];
const images = {};
export async function image(src) {
  if (!images[src]) images[src] = new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('cannot load ' + src)); i.src = src; });
  return images[src];
}
/** Lucide icon as an image (names: lucide.dev). */
export async function icon(name, color = '#fff', stroke = 2) {
  const key = `icon:${name}${color}${stroke}`;
  if (!images[key]) images[key] = (async () => {
    const r = await fetch(`/lib/lucide-static/icons/${name}.svg`); if (!r.ok) throw new Error('no icon ' + name);
    const s = (await r.text()).replace(/currentColor/g, color).replace(/stroke-width="2"/, `stroke-width="${stroke}"`).replace(/width="24"/, 'width="96"').replace(/height="24"/, 'height="96"');
    const i = new Image(); i.src = 'data:image/svg+xml;base64,' + btoa(s); await i.decode(); return i;
  })();
  return images[key];
}
export async function picture(src, w, h, opts = {}) {
  const i = await image(src), t = tex(new THREE.Texture(i)); t.needsUpdate = true;
  const hh = h || w * i.height / i.width, m = plane(t, w, hh, opts);
  setCrop(m, i.width, i.height, opts.focus, opts.fill || 1); return m;
}
function setCrop(m, iw, ih, focus = [.5, .5], fill = 1) {
  const s = Math.max(m.w / iw, m.h / ih) * fill, cw = m.w / s / iw, ch = m.h / s / ih;
  const x = clamp(focus[0] - cw / 2, 0, 1 - cw), y = clamp(1 - focus[1] - ch / 2, 0, 1 - ch);
  m.material.uniforms.crop.value.set(x, y, cw, ch); m.material.uniforms.texel.value.set(1.2 / iw, 1.2 / ih);
}
export const GRADES = {
  none: {},
  warm: { contrast: 1.2, sat: .95, exposure: 1.1, lift: [.03, -.01, -.02], gain: [.10, .035, -.03], sharpen: 1.0 },   // Curry
  mood: { contrast: 1.22, sat: .75, exposure: 1.08, lift: [.05, .02, .02], gain: [.09, .02, -.01], sharpen: .8 },      // Curry, hoop shot
  cool: { contrast: 1.18, sat: 1.05, exposure: 1.06, lift: [-.02, 0, .035], gain: [.03, .01, .0], sharpen: 1.0 },      // Shai
  bright: { contrast: 1.18, sat: 1.18, exposure: 1.22, lift: [.01, -.01, .05], gain: [.03, .02, .0], sharpen: 1.1 },   // Kyrie
  bw: { contrast: 1.35, sat: 0, exposure: 1.05, sharpen: 1.1 },
};
const clips = [];
/**
 * Footage. speed is a number or a function of local time; below real speed the clip is optical-flow slowed.
 * subject:true also lifts the player, giving .subject (add it after whatever should sit behind them).
 * Returns { bg, subject, show(frame) } - layers of w x h, already graded.
 */
export function footage(o) {
  const c = { w: W, h: H, in: 0, speed: 1, focus: [.5, .5], grade: 'none', fill: 1, bg: null, subject: null, ...o };
  const g = { ...GRADES[c.grade], ...(o.look || {}) };
  c.bg = plane(null, c.w, c.h, g);
  if (o.subject) c.subject = plane(null, c.w, c.h, { ...g, useMatte: 1 });
  c.cache = new Map(); clips.push(c); return c;
}
async function loadFrame(c, i) {
  i = clamp(i, 0, c.count - 1);
  if (!c.cache.has(i)) {
    if (c.cache.size > 5) { const [k, v] = c.cache.entries().next().value; v.forEach(t => t?.dispose()); c.cache.delete(k); }
    const get = async u => { const im = await image(u); delete images[u]; const t = new THREE.Texture(im); t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
    const n = String(c.map[i] + 1).padStart(5, '0');
    c.cache.set(i, [await get(`${c.url}/f/${n}.jpg`), c.subject ? await get(`${c.url}/m/${n}.png`) : null]);
  }
  const [f, m] = c.cache.get(i);
  for (const l of [c.bg, c.subject]) if (l) { l.material.uniforms.map.value = f; setCrop(l, f.image.width, f.image.height, c.focus, c.fill); if (m) l.material.uniforms.matte.value = m; }
}

// ------------------------------------------------------------------ text
const glyphs = {};
function glyph(ch, font, size, soft) {
  const key = ch + font + size + soft; if (glyphs[key]) return glyphs[key];
  const k = 2, pad = size * .55, c = canvas(1, 1), g0 = c.getContext('2d'); g0.font = font;
  const w = g0.measureText(ch).width; c.width = Math.ceil((w + pad * 2) * k); c.height = Math.ceil((size * 1.3 + pad * 2) * k);
  const g = c.getContext('2d'); g.scale(k, k); g.font = font; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff';
  if (soft) g.filter = `blur(${soft * k}px)`;
  g.fillText(ch, pad, pad + size);
  // keep RGB white where alpha is 0 so edges never darken
  const t = tex(c); t.premultiplyAlpha = false;
  return glyphs[key] = { t, w: c.width / k, h: c.height / k, adv: w, pad };
}
export const FONTS = {
  gotham: "800 1px 'Montserrat'", gothamMed: "600 1px 'Montserrat'", helv: "700 1px 'Helvetica Neue','Inter'", helvBlack: "900 1px 'Inter'", ui: "500 1px 'Inter'", uiBold: "700 1px 'Inter'",
  impact: "400 1px 'Anton'", bebas: "400 1px 'Bebas Neue'", marker: "400 1px 'Permanent Marker'", bubble: "400 1px 'Rubik Bubbles'", chunky: "400 1px 'Chango'", oblique: "italic 700 1px 'Helvetica Neue','Inter'",
  script: "400 1px 'Snell Roundhand'",
};
export const fontAt = (f, size) => (FONTS[f] || f).replace('1px', size + 'px');
const mctx = canvas(2, 2).getContext('2d');
/**
 * Animated type: one 3D layer per letter.
 *  words: [[word, start, end?], ...] (from the song timing) or a string with `at`. '\n' at a word's end breaks the line.
 *  anim: 'type' letters slide+focus in | 'kick' each word snaps down from tall | 'drop' letters fall in tilted | 'none'
 *  opts: font size color tracking align('center'|'left') shadow glow glowColor recenter lineHeight stagger rise
 * Returns a Group with .update(t), .width, and .cursor(t) (x of the typing head).
 */
export function type(words, o = {}) {
  o = { font: 'helv', size: 70, color: '#fff', tracking: -.02, align: 'center', shadow: .5, glow: 0, glowColor: null, anim: 'type', recenter: true, lineHeight: 1.0, at: 0, ...o };
  if (typeof words === 'string') { let tt = o.at; words = words.split(' ').map(w => { const r = [w, tt]; tt += o.wordGap || 0; return r; }); }
  const G = new THREE.Group(), font = fontAt(o.font, o.size), chars = []; mctx.font = font;
  let x = 0, line = 0; const lineW = [0];
  words = words.map(([w, a, b]) => [w, snap(a), b]);
  words.forEach(([w, t0, t1], wi) => {
    const br = w.endsWith('\n'), s = br ? w.slice(0, -1) : w, next = words[wi + 1]?.[1] ?? t0 + .5;
    const dur = Math.min(t1 ? (t1 - t0) : 9, next - t0, .06 * s.length + .06) * .8;
    if (x > 0) x += mctx.measureText(' ').width + o.tracking * o.size;
    [...s].forEach((ch, i) => {
      const adv = i + 1 < s.length ? mctx.measureText(ch + s[i + 1]).width - mctx.measureText(s[i + 1]).width : mctx.measureText(ch).width;
      const t = t0 + (o.stagger != null ? o.stagger * i : dur * i / Math.max(1, s.length));
      chars.push({ ch, x, line, t, word: wi, wt: t0, i, n: s.length, adv: adv + o.tracking * o.size }); x += adv + o.tracking * o.size;
    });
    lineW[line] = x; if (br) { line++; x = 0; lineW[line] = 0; }
  });
  const layerFor = (c, soft, color, op) => { const g = glyph(c.ch, font, o.size, soft), m = plane(g.t, g.w, g.h, { tint: color }); m.g = g; m.op = op; return m; };
  const sets = [];
  if (o.glow) sets.push(chars.map(c => layerFor(c, o.size * .16, o.glowColor || o.color, .75 * o.glow)));
  if (o.shadow) sets.push(chars.map(c => { const m = layerFor(c, o.size * .055, '#000', o.shadow); m.sh = 1; return m; }));
  sets.push(chars.map(c => { const m = layerFor(c, 0, o.color, 1); m.material.uniforms.blurMap.value = glyph(c.ch, font, o.size, o.size * .1).t; m.set('useBlur', 1); return m; }));
  sets.flat().forEach(m => G.add(m));
  G.chars = chars; G.width = Math.max(...lineW); G.lines = line + 1;
  const reveal = (t, l) => chars.reduce((s, c) => c.line === l ? s + c.adv * ease.out(prog(t, c.t - .03, .16)) : s, 0);
  G.cursor = t => { const l = chars.filter(c => c.t <= t).pop()?.line || 0; const w = reveal(t, l); return o.align === 'center' ? w / 2 : w; };
  G.update = t => {
    for (let l = 0; l <= line; l++) {
      const cx = o.align === 'center' ? -(o.recenter ? reveal(t, l) : lineW[l]) / 2 : 0;
      for (const set of sets) chars.forEach((c, j) => {
        if (c.line !== l) return; const m = set[j], g = m.g, a = t - c.t; m.visible = a > 0; if (!m.visible) return;
        const k = prog(t, c.t, .22), e = ease.out(k);
        let dx = 0, dy = 0, sy = 1, sx = 1, rz = 0, op = clamp(a / .07), bl = 1 - prog(t, c.t, .13);
        if (o.anim === 'type') dx = (1 - e) * o.size * .42;
        else if (o.anim === 'kick') { const q = ease.expoOut(prog(t, c.wt, .3)); sy = lerp(3.4, 1, q); sx = lerp(1.25, 1, q); op = clamp((t - c.wt) / .035); bl = 1 - prog(t, c.wt, .1); }
        else if (o.anim === 'drop') { const q = ease.back(prog(t, c.t, .34)); dy = (1 - q) * o.size * .9; rz = (1 - q) * (rand(j + 3) - .5) * 1.6; }
        else if (o.anim === 'none') { op = 1; bl = 0; }
        m.position.set(cx + c.x + dx + g.adv / 2 + (m.sh ? o.size * .035 : 0), -c.line * o.size * o.lineHeight + dy - (m.sh ? o.size * .06 : 0) - o.size * .02 + ((line) * o.size * o.lineHeight) / 2, m.sh ? -6 : 0);
        m.scale.set(g.w * sx, g.h * sy, 1); m.rotation.z = rz; m.set('opacity', op * m.op); if (!m.sh && set === sets[sets.length - 1]) m.set('blurMix', bl);
      });
    }
  };
  return G;
}
/** Outline-only animated word: strokes draw on, then hold with glow. */
export function strokeWord(str, { font = 'bubble', size = 200, color = '#fff', at = 0, dur = .35, width = 6 } = {}) {
  const f = fontAt(font, size); mctx.font = f; const w = mctx.measureText(str).width + size, h = size * 1.8, c = canvas(w * 2, h * 2), g = c.getContext('2d'), t = tex(c);
  const m = plane(t, w, h);
  m.update = tt => {
    const k = ease.out(prog(tt, at, dur)); if (m.k === k) return; m.k = k; g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, w, h);
    g.font = f; g.lineJoin = 'round'; g.lineCap = 'round'; g.setLineDash([size * 6 * k, size * 6]); g.strokeStyle = color;
    g.shadowColor = '#bcd6ff'; g.shadowBlur = 40; g.lineWidth = width; for (let i = 0; i < 2; i++) g.strokeText(str, size / 2, size * 1.25); g.shadowBlur = 0; g.strokeText(str, size / 2, size * 1.25); t.needsUpdate = true;
  };
  return m;
}
/** Hand-drawn line through points (design px). Draws on over dur, then boils. closed for frames. */
export function doodle(pts, { width = 6, color = '#fff', at = 0, dur = .4, boil = 3, glow = 14, closed = false, fps = 10 } = {}) {
  const c = canvas(W, H), g = c.getContext('2d'), t = tex(c), m = plane(t, W * 1.2, H * 1.2); let last = '';
  m.update = tt => {
    const k = ease.inOut(prog(tt, at, dur)), n = Math.floor(tt * fps), key = k + ':' + n; if (key === last) return; last = key;
    g.setTransform(c.width / (W * 1.2), 0, 0, -c.height / (H * 1.2), c.width / 2, c.height / 2); g.clearRect(-W, -H, W * 2, H * 2); if (k <= 0) { t.needsUpdate = true; return; }
    const p = pts.map(([x, y], i) => [x + (rand(i + n * 31) - .5) * boil * 2, y + (rand(i * 7 + n * 17) - .5) * boil * 2]); if (closed) p.push(p[0]);
    let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    g.beginPath(); g.moveTo(...p[0]); for (let i = 1; i < p.length - 1; i++) { const q = closed ? p[i] : [(p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2]; closed ? g.lineTo(...q) : g.quadraticCurveTo(...p[i], ...q); } g.lineTo(...p[p.length - 1]);
    g.setLineDash([L * 1.1 * k, L * 2]); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = color; g.lineWidth = width; g.shadowColor = color; g.shadowBlur = glow; g.stroke(); t.needsUpdate = true;
  };
  return m;
}
export const framePoints = (m = 34, w = W, h = H) => { const a = []; const P = [[-1, 1], [1, 1], [1, -1], [-1, -1]]; for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { const p = P[i], q = P[(i + 1) % 4]; a.push([lerp(p[0], q[0], k / 4) * (w / 2 - m), lerp(p[1], q[1], k / 4) * (h / 2 - m)]); } return a; };
/** Drifting glints. */
export function sparkles(n = 26, color = '#ffe9a8') {
  const c = canvas(64, 64), g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.2, 'rgba(255,255,255,.7)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = tex(c), G = new THREE.Group(), ps = [];
  for (let i = 0; i < n; i++) { const s = 4 + rand(i) * 12, m = plane(t, s, s, { tint: color }); m.s = i; ps.push(m); G.add(m); }
  G.update = tt => ps.forEach((m, i) => { const a = tt * (.3 + rand(i + 9) * .5) + rand(i + 5); const life = a % 1; m.position.set((rand(i + 20 + Math.floor(a)) - .5) * W + life * 60, (rand(i + 40 + Math.floor(a)) - .5) * H + life * 80, rand(i) * 120); m.set('opacity', Math.sin(life * Math.PI) * (.5 + .5 * Math.sin(tt * 20 + i))); });
  return G;
}
/** Bent, lit card for props (banknote, ticket, photo). bend in radians. */
export async function prop(src, w, { bend = .5, outline = 0 } = {}) {
  const i = await image(src), t = tex(new THREE.Texture(i)); t.needsUpdate = true; const h = w * i.height / i.width, m = plane(t, w, h, { seg: 24 }), p = m.geometry.attributes.position, G = new THREE.Group();
  for (let k = 0; k < p.count; k++) { const a = p.getX(k) * bend * 2; p.setZ(k, Math.cos(a) * w * .18 - w * .18); } m.scale.z = 1;
  const s = shadow(w * .9, h * .9, { blur: 30, opacity: .55, radius: 4 }); s.position.set(24, -30, -60); G.add(s, m); G.body = m; G.shadowLayer = s; return G;
}

// ------------------------------------------------------------------ transitions: added to a shot's fx near its edges
// Each returns fx for progress o (0..1 toward the end of the old shot) or i (0..1 into the new shot).
export const TRANSITIONS = {
  cut: { dOut: 0, dIn: 0, out: () => ({}), in: () => ({}) },
  whip: (dx = -1, dy = 0) => ({ dOut: .2, dIn: .45,
    out: o => { const e = ease.expoIn(o); return { x: dx * W * 1.1 * e, y: dy * H * 1.1 * e, zoom: 1 - .12 * ease.in(o), flash: .12 * e }; },
    in: i => { const e = 1 - ease.expoOut(i); return { x: -dx * W * 1.1 * e, y: -dy * H * 1.1 * e, zoom: 1 + .1 * e, lens: 12 * (1 - ease.out(prog(i, 0, .7))) }; } }),
  flash: (color = '#cfe4ff', dx = -1) => ({ dOut: .2, dIn: .5,
    out: o => { const e = ease.expoIn(o); return { x: dx * W * .8 * e, zoom: 1 + .5 * e, flash: ease.in(o) * 1.25, flashColor: color, streak: 1.6 * ease.in(o) }; },
    in: i => { const e = 1 - ease.expoOut(i); return { x: -dx * W * .5 * e, zoom: 1 + .35 * e, flash: 1.3 * (1 - ease.out(prog(i, 0, .45))), flashColor: color, streak: 1.5 * (1 - ease.out(prog(i, 0, .6))), lens: 20 * (1 - ease.out(prog(i, 0, .8))) }; } }),
  punch: () => ({ dOut: .16, dIn: .42,
    out: o => ({ zoom: 1 + 1.8 * ease.expoIn(o), lens: 6 * ease.in(o) }),
    in: i => { const e = 1 - ease.expoOut(i); return { zoom: 1 + 1.4 * e, rot: .05 * e, lens: 16 * (1 - ease.out(prog(i, 0, .8))) }; } }),
  pullout: () => ({ dOut: .16, dIn: .45,
    out: o => ({ zoom: 1 - .55 * ease.expoIn(o) }),
    in: i => { const e = 1 - ease.expoOut(i); return { zoom: 1 + 2.2 * e, lens: 14 * (1 - ease.out(prog(i, 0, .8))) }; } }),
  spin: (dir = 1) => ({ dOut: .2, dIn: .45,
    out: o => { const e = ease.expoIn(o); return { rot: dir * 1.5 * e, zoom: 1 + .5 * e }; },
    in: i => { const e = 1 - ease.expoOut(i); return { rot: -dir * 1.5 * e, zoom: 1 + .5 * e, lens: 10 * (1 - i) }; } }),
  drop: () => ({ dOut: 0, dIn: .42, out: () => ({}), in: i => ({ lens: 26 * (1 - ease.out(i)), y: H * .12 * (1 - ease.expoOut(i)) }) }),
  glitch: () => ({ dOut: .13, dIn: .1, out: o => ({ glitch: .3 + .7 * o }), in: i => ({ glitch: .8 * (1 - i), lens: 5 * (1 - i) }) }),
};
const FX0 = { x: 0, y: 0, zoom: 1, rot: 0, bulge: 0, lens: 0, flash: 0, flashColor: '#ffffff', streak: 0, glitch: 0, bloom: .35, ca: .0012, vignette: .25, grain: .035, edge: 0, mono: 0 };
function mix(a, b) { for (const [k, v] of Object.entries(b)) { if (k === 'zoom') a.zoom *= v; else if (typeof v === 'number' && !['bloom', 'ca', 'vignette', 'grain', 'edge', 'bulge'].includes(k)) a[k] += v; else a[k] = v; } return a; }

// ------------------------------------------------------------------ post shaders
const TILE_FS = `
varying vec2 vUv; uniform sampler2D map; uniform vec2 res, off; uniform float zoom, rot, bulge, weight, edge, glitch, seed;   // bulge never samples past the frame unless a TV edge hides it
float h(float n){ return fract(sin(n*91.7+seed*7.3)*43758.5); }
void main(){
  vec2 p=(vUv-.5)*res; float r2=dot(p,p)/(res.x*res.x*.25);
  p*= (1.+bulge*r2)/(1.+bulge*(edge>0.?.35:1.+res.y*res.y/(res.x*res.x)));
  float black=0.;
  if(edge>0.){ vec2 q=abs(p)-(res*.5-edge-22.); float d=length(max(q,0.))-22.; black=smoothstep(-1.5,1.5,d); }
  float c=cos(rot), s=sin(rot); p=mat2(c,-s,s,c)*(p-off)/zoom;
  vec2 u=p/res+.5;
  if(glitch>0.){ float band=floor(vUv.y*(8.+h(3.)*14.)); float on=step(1.-glitch*.75,h(band)); u.x+=on*(h(band+40.)-.5)*.55*glitch; u.y+=on*(h(band+80.)-.5)*.04; }
  u=1.-abs(mod(u,2.)-1.);
  gl_FragColor=vec4(texture2D(map,u).rgb*(1.-black),1.)*weight;
}`;
const LENS_FS = `
varying vec2 vUv; uniform sampler2D map; uniform vec2 res; uniform float rad;
void main(){ vec3 a=vec3(0.); float w=0.;
  for(int i=0;i<110;i++){ float f=float(i)+.5, r=sqrt(f/110.), t=f*2.399963;
    float hx=cos(3.14159/6.)/cos(mod(t,1.047198)-.523599);           // hexagonal iris
    vec3 c=texture2D(map,vUv+vec2(cos(t),sin(t))*r*hx*rad/res).rgb; float l=dot(c,vec3(.333)); float k=1.+pow(l,4.)*5.; a+=c*k; w+=k; }
  gl_FragColor=vec4(a/w,1.); }`;
const BLUR_FS = `
varying vec2 vUv; uniform sampler2D map; uniform vec2 dir; uniform float thr;
void main(){ vec3 a=vec3(0.); float w=0.; for(int i=-16;i<=16;i++){ float f=float(i), g=exp(-f*f/110.); vec3 c=texture2D(map,vUv+dir*f).rgb; if(thr>0.) c*=smoothstep(thr,1.,max(c.r,max(c.g,c.b))); a+=c*g; w+=g; } gl_FragColor=vec4(a/w,1.); }`;
const FINAL_FS = `
varying vec2 vUv; uniform sampler2D map, glow, streakMap; uniform vec2 res; uniform float bloom, streak, flash, ca, vignette, grain, glitch, seed, mono; uniform vec3 flashColor;
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+seed)*43758.5453); }
void main(){ vec2 d=vUv-.5; vec3 c;
  c.r=texture2D(map,vUv+d*(ca+glitch*.02)).r; c.g=texture2D(map,vUv).g; c.b=texture2D(map,vUv-d*(ca+glitch*.02)).b;
  vec3 g=texture2D(glow,vUv).rgb; c=1.-(1.-clamp(c,0.,1.))*(1.-clamp(g*bloom,0.,1.));
  c+=texture2D(streakMap,vUv).rgb*streak*mix(vec3(1.),flashColor*vec3(.75,.95,1.25),.8);
  float l=dot(c,vec3(.299,.587,.114));
  c=mix(c, vec3(smoothstep(.28,.42,l)), step(.5,glitch));             // hard black/white hit at full glitch
  c=mix(c, vec3(l), mono);
  float f=clamp(flash,0.,1.5); c=mix(c,vec3(dot(c,vec3(.299,.587,.114)))*flashColor*1.15,min(f*1.1,.85)); c=c*(1.+f*2.6)+flashColor*pow(f,2.2)*.85;   // overexposes, so picture survives in the flash
  c*=1.-vignette*smoothstep(.25,.85,length(d*vec2(1.,res.y/res.x*1.2)));
  c+=(h(floor(gl_FragCoord.xy/1.5))-.5)*grain*2.;
  gl_FragColor=vec4(clamp(c,0.,1.),1.); }`;
const passes = {};
function pass(name, fs, uniforms, target, additive = false) {
  if (!passes[name]) passes[name] = new THREE.ShaderMaterial({ vertexShader: FSV, fragmentShader: fs, uniforms: Object.fromEntries(Object.keys(uniforms).map(k => [k, { value: null }])), depthTest: false, depthWrite: false, blending: additive ? THREE.CustomBlending : THREE.NoBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
  const m = passes[name]; for (const k in uniforms) m.uniforms[k].value = uniforms[k]; quad.material = m; renderer.setRenderTarget(target); renderer.render(quadScene, quadCam);
}

// ------------------------------------------------------------------ edit
let E;
/**
 * defineEdit({ size, fps, audio, shots, hud })
 * shot: { start, end, enter: TRANSITIONS.x(), build: async s => update }
 *   build adds layers with s.add(...) and returns update(t, lt) -> optional fx for that instant.
 *   t is edit time, lt is time since the shot began. s.camera is a free perspective camera; s.dur the shot length.
 */
export function defineEdit(e) { E = e; }

export async function init(px = 1, editUrl) {
  await import(editUrl); if (!E) throw new Error('edit file must call defineEdit()');
  [W, H] = E.size || [1080, 810]; FPS = E.fps || 30; PX = px;
  await Promise.all(Object.values(FONTS).map(f => document.fonts.load(f.replace('1px', '60px'), 'Ag1')));
  renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.setPixelRatio(1); renderer.setSize(W * px, H * px); renderer.autoClear = false; document.body.append(renderer.domElement);
  const rt = (k, o = {}) => new THREE.WebGLRenderTarget(Math.ceil(W * px * k), Math.ceil(H * px * k), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
  RT = { scene: rt(1, { samples: 4 }), acc: rt(1, { type: THREE.FloatType }), lens: rt(1), b1: rt(.5), b2: rt(.5), c1: rt(.2), c2: rt(.2), s1: rt(.25), s2: rt(.25) };
  quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quadScene = new THREE.Scene(); quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; quadScene.add(quad);
  const mk = async (b, s) => {
    s.scene = new THREE.Scene(); s.camera = new THREE.PerspectiveCamera(FOV, W / H, 10, 12000); s.camera.position.z = camZ(); s.camZ = camZ();
    const n0 = clips.length; s.add = (...m) => { s.scene.add(...m); return m[0]; }; s.update = await b(s) || (() => ({})); s.clips = clips.slice(n0); let k = 0; s.scene.traverse(o => { o.frustumCulled = false; if (!o.isGroup) o.renderOrder = ++k; }); // paint order = order added; a Group's own renderOrder would sort before all
  };
  for (const s of E.shots) { s.dur = s.end - s.start; await mk(s.build, s); }
  E.hudS = { start: 0, end: E.shots.at(-1).end, dur: E.shots.at(-1).end }; if (E.hud) await mk(E.hud, E.hudS);
  // tell the renderer exactly which source moment each output frame needs
  await Promise.all([...E.shots, E.hudS].flatMap(s => (s.clips || []).map(async c => {
    const n = Math.round((s.end - s.start) * FPS) + 2, times = []; let st = c.in; c.from ??= 0;
    for (let i = 0; i < n; i++) { const lt = i / FPS - c.from; times.push(+st.toFixed(4)); if (lt >= 0) st += (typeof c.speed === 'function' ? c.speed(lt) : c.speed) / FPS; }
    const r = await fetch('/clip', { method: 'POST', body: JSON.stringify({ src: c.src, times, matte: !!c.subject, pick: c.pick, need: [c.w * c.fill * 1.25 * PX, c.h * c.fill * 1.25 * PX] }) }); const j = await r.json(); if (j.error) throw new Error(j.error); Object.assign(c, j); c.count = c.map.length;
  })));
  if (E.audio) E.env = await (await fetch('/env', { method: 'POST', body: JSON.stringify({ audio: E.audio, dur: E.hudS.end }) })).json();
  return { W, H, FPS, dur: E.hudS.end, audio: E.audio, sfx: E.sfx || [] };
}
/** Song loudness 0..1 at edit time t. */
export const level = t => E.env?.[Math.round(t * 200)] || 0;

export async function renderFrame(n, samples) {
  const t0 = n / FPS, si = Math.max(0, E.shots.findLastIndex(s => t0 >= s.start - 1e-4)), S = E.shots[si], next = E.shots[si + 1];
  const local = Math.round((t0 - S.start) * FPS); await Promise.all([...S.clips.map(c => loadFrame(c, local)), ...(E.hudS.clips || []).map(c => loadFrame(c, n))]);
  const fxAt = t => {
    const lt = t - S.start, f = { ...FX0, ...(E.look || {}) }; mix(f, S.update(t, lt, S) || {});
    const a = S.enter || TRANSITIONS.cut, b = next?.enter || TRANSITIONS.cut;
    if (si > 0 && a.dIn && lt < a.dIn) mix(f, a.in(clamp(lt / a.dIn)));
    if (b.dOut && next && next.start - t < b.dOut) mix(f, b.out(clamp(1 - (next.start - t) / b.dOut)));
    return f;
  };
  // sample density follows how fast the frame is moving
  const A = fxAt(t0), B = fxAt(Math.min(t0 + .5 / FPS, S.end - 1e-4)); const v = Math.hypot(B.x - A.x, B.y - A.y) + Math.abs(B.zoom - A.zoom) * W * .5 + Math.abs(B.rot - A.rot) * W * .5;
  const N = samples || Math.round(clamp(v / 5, 14, 64)), shutter = E.shutter || .65; let f;
  renderer.setRenderTarget(RT.acc); renderer.setClearColor(0, 1); renderer.clear();
  for (let i = 0; i < N; i++) {
    const t = Math.min(t0 + (i / N - .5) * shutter / FPS, S.end - 1e-4), tt = si || i > N / 2 ? Math.max(t, S.start) : Math.max(0, t); f = fxAt(tt);
    renderer.setRenderTarget(RT.scene); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(S.scene, S.camera);
    if (E.hud) { E.hudS.update(tt, tt, S); }
    pass('tile', TILE_FS, { map: RT.scene.texture, res: new THREE.Vector2(W, H), off: new THREE.Vector2(f.x, f.y), zoom: f.zoom, rot: f.rot, bulge: f.bulge, weight: 1 / N, edge: f.edge, glitch: f.glitch, seed: Math.floor(n / 2) }, RT.acc, true);
  }
  f = fxAt(clamp(t0, S.start, S.end - 1e-4)); let src = RT.acc; const P = PX;
  if (f.lens > .4) { pass('lens', LENS_FS, { map: src.texture, res: new THREE.Vector2(W, H), rad: f.lens }, RT.lens); src = RT.lens; }
  const bl = (name, a, b, dx, dy, thr) => pass('blur', BLUR_FS, { map: a.texture, dir: new THREE.Vector2(dx, dy), thr }, b);
  bl('b', src, RT.b1, 1.4 / W, 0, .62); bl('b', RT.b1, RT.b2, 0, 1.4 / H, 0); bl('b', RT.b2, RT.c1, 5 / W, 0, 0); bl('b', RT.c1, RT.c2, 0, 5 / H, 0);
  bl('s', src, RT.s1, 9 / W, 0, .55); bl('s', RT.s1, RT.s2, 22 / W, 0, 0);
  pass('final', FINAL_FS, { map: src.texture, glow: RT.c2.texture, streakMap: RT.s2.texture, res: new THREE.Vector2(W, H), bloom: f.bloom * 1.8, streak: f.streak, flash: f.flash, flashColor: col(f.flashColor), ca: f.ca, vignette: f.vignette, grain: f.grain, glitch: f.glitch, seed: n % 97, mono: f.mono }, null);
  if (E.hud) { E.hudS.update(t0, t0, S); renderer.setRenderTarget(null); renderer.render(E.hudS.scene, E.hudS.camera); }
}
export function pixels() {
  const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return b;
}
export { THREE };
