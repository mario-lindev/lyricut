# Engine reference

`edit.js` imports from `lyricut` (engine.js) and `lyricut/kit` (kit.js), then calls `defineEdit`. File paths are relative to `edit.js`. `examples/demo-edit.js` uses nearly everything here (its clip names are stand-ins).

```js
import { defineEdit, footage, type, TRANSITIONS as T } from 'lyricut';
import { hit, pulse, strobe } from 'lyricut/kit';

defineEdit({
  size: [1080, 810], fps: 30,                       // [1080,1080] for square
  audio: { file: 'song.mp3', start: 42, fade: .4 },
  sfx: [{ src: 'swish.wav', at: 5.2, gain: .6 }],
  look: { grain: .035 },                            // default fx for every shot
  async hud(s) { ... },                             // optional overlay above everything, untouched by effects
  shots: [{ start: 0, end: 1.4, enter: T.punch(), async build(s) {
    const f = footage({ src: 'a.mp4', in: 3.2, speed: .4, grade: 'warm', subject: true });
    s.add(f.bg);
    const w = s.add(type([['watch', .2], ['this', .5]], { font: 'impact', size: 260 }));
    s.add(f.subject);                               // player in front of the words
    return (t, lt) => { w.update(t); return { zoom: 1 + lt * .06, bulge: .14 }; };
  } }],
});
```

Units are pixels, origin at the centre, y up, z toward the viewer. **Paint order is the order layers are added.** `t` is edit time, `lt` time since the shot began. Update functions must depend only on `t` (they run many times per frame, out of order). Shots must touch: each `end` equals the next `start`.

## Footage
`footage({ src, in, speed, grade, look, w, h, focus:[x,y], fill, subject, pick:[x,y], from })` → `{ bg, subject }`
- `speed` is a number or `t => number` for ramps (t = seconds since shot start). Slow speeds are optical-flow interpolated; below about .15 it looks frozen.
- `focus` is the point of the source to keep centred (0-1 from top left); `fill` > 1 crops tighter.
- `subject: true` lifts the player. With several people, `pick` points at the right one.
- Grades: `warm` (Curry), `mood` (Curry hoop shot), `cool` (Shai), `bright` (Kyrie), `bw`, `none`. Override with `look: { contrast, sat, exposure, lift, gain, sharpen }`.

Any layer: `.at(x, y, z)`, `.zoom(s)`, `.set(name, value)` with `opacity radius exposure sat contrast white outline outlineColor tint feather light`. On a subject layer, `white: 1` is the silhouette flash and `outline: 7` the sticker line.
Others: `picture(src, w, h)`, `prop(src, w, { bend })` (curved card with shadow), `draw(w, h, g => ...)` (canvas), `solid(color)`, `shadow(w, h)`, `icon(name)` (lucide), `sparkles()`, `doodle(points, { closed, at, dur, boil, width })`, `framePoints()` (hand-drawn border), `strokeWord(text, { at })` (outline bubble letters). Call `.update(t)` on type, doodle, sparkles and strokeWord.

## Text
`type([[word, start, end?], ...], opts)`; add `\n` to a word to break the line after it.
- `anim`: `type` (letters slide and focus in), `kick` (each word snaps down from tall), `drop` (letters fall in), `none`.
- `font`: `gotham helv helvBlack impact bebas marker bubble chunky oblique ui uiBold script`; `size color tracking align shadow glow glowColor lineHeight`.
- The group is ordinary 3D: set `.position`, `.rotation`, `.scale`.

## Returned effects
`x y zoom rot` move the finished frame (edges mirror-tile, so nothing goes black). `bulge` .1-.2 lens bow. `edge` 8-10 black TV edge. `lens` hexagonal blur in px. `flash` 0-1.3 with `flashColor`. `streak`, `bloom`, `glitch` 0-1, `mono`, `vignette`, `grain`, `ca`. For real parallax move `s.camera.position` (start from `s.camZ`) or rotate groups.

## Transitions (`enter`)
`whip(dx, dy)`, `flash(color, dx)`, `punch()`, `pullout()`, `spin(dir)`, `drop()` (falls into focus), `glitch()`, `cut`. They play across both shots, so `start` is the beat itself.

## Kit
- `hit(t, at, from, dur)` scale for a slam; `pulse(t, beats)` decaying kick for zoom/shake; `strobe(t, beats)` for silhouette flashes; `smooth(fn, t, window)` rounds a keyframed path into one move.
- `lyricScreen(s, { lines, bg, title, artist, art, behind:[props] })` needs a line before and after the live one for the blurred neighbours.
- `postScreen(s, { media, words, name, handle, avatar, highlight })`: `media` is `footage({ w: W*.92, h: H*.92 })`. Continue the previous shot's clip with no `enter` so the picture turns out to be inside a post. Leave .3 s before the first word.
- `pinScreen(s, { tiles, search, into })`: five tiles sized by `pinScreen.slots`; the camera dives into tile `into` (1 is the frame's shape). Start the next shot on the same footage.
- `cardMove(s, layer)` tumbling card; add text to `.group`.
- `audioLine()`, `await nowPlaying({ title, artist, art })`, `handleTag(handle)` for `hud`; `signOff(s, [[text, at, until]])`.

Each kit call returns an object: return `t => x.update(t)` from `build`, or mix your own fx into it.

## Rendering
`--draft` half size, `--from/--to` a range, `--still t`, `--strip t [--n 12]`, `--jobs 3` parallel browsers, `--px 1.333` for 1440 wide. Extracted frames are cached in `.cache` beside `edit.js` (safe to delete).
